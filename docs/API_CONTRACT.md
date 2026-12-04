# API CONTRACT

Base prefix: `/api` (preserved for compatibility with existing frontend `src/lib/api.ts`).

## Common Error Format
All error responses include `error` (consumed by `src/lib/api.ts`), `success: false`, `message`, `code`, and optionally `fieldErrors` / `errors`:
```json
{
  "success": false,
  "error": "Please correct the highlighted fields.",
  "message": "Please correct the highlighted fields.",
  "code": "VALIDATION_ERROR",
  "fieldErrors": { "summary": "Enter a short summary (8–120 characters)." }
}
```

---

## Health
### `GET /api/health`
- **Auth**: Public
- **200 OK**: `{ "ok": true, "tenant": "MET_NASHIK" }`
- **503 Service Unavailable**: `{ "success": false, "error": "...", "code": "SERVICE_UNAVAILABLE" }`

---

## Authentication (`/api/auth`)

### `GET /api/auth/bootstrap-status`
- **Auth**: Public
- **200 OK**:
```json
{
  "tenantId": "MET_NASHIK",
  "tenantName": "MET Institute of Management, Nashik",
  "needsAdminSetup": true,
  "adminCampusId": "admin.met01",
  "unclaimedCampusAccounts": [{ "campusId": "mba2026.104", "role": "student" }],
  "portalConfig": {
    "allowPublicBoardRead": true,
    "requireModeration": false,
    "supportContactText": "...",
    "supportHoursText": "...",
    "sessionTimeoutMinutes": 30
  }
}
```

### `POST /api/auth/setup-admin`
- **Auth**: Public (only when `ADMIN_PASSCODE` env is unset and admin has no password hash)
- **Rate Limit**: 10 req / 15 min per IP
- **Request**: `{ "campusId"?: string, "password": string (8-128) }`
- **201 Created**: `{ "token": string, "user": AuthUser }`
- **Errors**: `400 VALIDATION_ERROR`, `409 CONFLICT` (already configured or `ADMIN_PASSCODE` set), `429 RATE_LIMITED`

### `POST /api/auth/register`
- **Auth**: Public (self-registration/activation for `student`, `staff`, `security_guard` only)
- **Rate Limit**: 15 req / 10 min per IP
- **Request**: `{ "campusId": string (3-64, [a-z0-9._@-]), "password": string (8-128), "role": "student"|"staff"|"security_guard" }`
- **200 OK** (activated unclaimed account) / **201 Created** (new account): `{ "token": string, "user": AuthUser }`
- **Errors**: `400 VALIDATION_ERROR`, `403 ACCOUNT_DISABLED`, `409 CONFLICT` (already registered / admin), `429 RATE_LIMITED`

### `POST /api/auth/login`
- **Auth**: Public
- **Rate Limit**: 10 req / 10 min per IP+identifier and 30 req / 10 min per IP
- **Request**: `{ "campusId": string, "password": string }` (matches `campus_id` or `email` case-insensitively)
- **200 OK**: `{ "token": string, "user": AuthUser }`
- **Errors**: `401 INVALID_CREDENTIALS` (generic message; never reveals existence/status), `429 RATE_LIMITED`

### `POST /api/auth/recover`
- **Auth**: Public
- **Rate Limit**: 5 req / 15 min per IP
- **Request**: `{ "campusId": string }`
- **200 OK**: `{ "message": "If your campus ID is registered, a time-limited recovery link will be sent through your institutional account channel." }` (always identical neutral response)

### `POST /api/auth/reset-password`
- **Auth**: Public (token-based)
- **Rate Limit**: 10 req / 15 min per IP
- **Request**: `{ "token": string, "password": string (8-128) }`
- **200 OK**: `{ "ok": true, "message": "Password updated. Please sign in with your new credentials." }`
- **Errors**: `400 VALIDATION_ERROR` / `INVALID_RECOVERY_TOKEN`

### `GET /api/auth/me`
- **Auth**: Bearer token (`requireAuth`)
- **200 OK**: `{ "user": AuthUser, "sessionTimeoutMinutes": number }`
- **Errors**: `401 AUTH_REQUIRED` / `SESSION_INVALID` / `SESSION_EXPIRED`, `403 ACCOUNT_DISABLED`

### `POST /api/auth/logout`
- **Auth**: Bearer token (`requireAuth`)
- **200 OK**: `{ "ok": true }`

---

## Complaints (`/api/complaints`)

### `GET /api/complaints`
- **Auth**: Optional (`attachOptionalAuth`). Returns `401 AUTH_REQUIRED` if `allowPublicBoardRead === false` and unauthenticated.
- **Query**: `category` (`all` or category name), `search` (string), `dateRange` (`all` | `today` | `7d` | `30d`), `page` (>=1), `limit` (1..50, default 20)
- **200 OK**:
```json
{
  "records": [{ "id": 1, "referenceCode": "CMP-2026-0142", "category": "...", "location": "...", "summary": "...", "details": "...", "createdAt": "...", "createdAtMs": 1796271000000 }],
  "total": 5,
  "page": 1,
  "totalPages": 1,
  "categories": ["Campus Facilities", "..."],
  "audienceScope": "Campus Community"
}
```
- **Note**: Strictly returns `moderation_status = 'approved'` and omits `creatorId`/`creatorRole`/`creatorCampusId`.

### `GET /api/complaints/mine`
- **Auth**: Required (`requireAuth`)
- **200 OK**: `{ "records": ComplaintRecord[] }` (includes `moderationStatus`, scoped strictly to `creator_id = req.authUser.id` within `tenant_id`).

### `POST /api/complaints`
- **Auth**: Required (`requireAuth`)
- **Rate Limit**: 20 req / 10 min per user
- **Request**: `{ "category": string, "location": string (2-80), "summary": string (8-120), "details": string (10-600), "submissionToken": string (8-120) }`
- **201 Created** (new) / **200 OK** (idempotent replay by same user): `{ "duplicatePrevented": boolean, "record": ComplaintRecord }`
- **Errors**: `400 VALIDATION_ERROR` (with `fieldErrors`), `409 CONFLICT` (token belongs to another user), `429 RATE_LIMITED`

---

## Administration (`/api/admin`)
All routes require `requireAuth` + `requireAdmin` (`role === 'admin'`). Non-admin attempts return `403 FORBIDDEN` and record `ACCESS_DENIED` audit event.

### `GET /api/admin/overview`
- **200 OK**: `{ "metrics": { pendingModeration, activeAccounts, auditEvents24h }, "complaints": ComplaintRecord[], "users": AdminUserRecord[], "auditEvents": AuditEventRecord[], "settings": PortalConfig }`

### `POST /api/admin/complaints/:id/moderate`
- **Request**: `{ "decision": "pending" | "approved" | "hidden", "reason"?: string (<=200) }`
- **200 OK**: `{ "ok": true, "id": number, "moderationStatus": string }`
- **Errors**: `400 VALIDATION_ERROR`, `404 NOT_FOUND`

### `POST /api/admin/users`
- **Request**: `{ "campusId": string (3-64), "role": UserRole, "email"?: string }`
- **201 Created**: `{ "user": AdminUserRecord }`
- **Errors**: `400 VALIDATION_ERROR`, `409 CONFLICT`

### `PATCH /api/admin/users/:id`
- **Request**: `{ "status"?: "active" | "disabled", "role"?: UserRole }`
- **200 OK**: `{ "ok": true, "id": number, "status": string, "role": string }`
- **Errors**: `400 VALIDATION_ERROR` (including self-disable/self-demote guard), `404 NOT_FOUND`

### `PATCH /api/admin/settings`
- **Request**: Partial `{ "allowPublicBoardRead"?: boolean, "requireModeration"?: boolean, "supportContactText"?: string (<=200), "supportHoursText"?: string (<=120), "sessionTimeoutMinutes"?: number (5-120) }`
- **200 OK**: `{ "settings": PortalConfig }`
- **Errors**: `400 VALIDATION_ERROR`
