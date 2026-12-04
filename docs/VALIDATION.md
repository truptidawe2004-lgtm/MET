# VALIDATION

All request bodies, query parameters, and route parameters are validated server-side before reaching service logic.

## Auth Validators
- `setup-admin`:
  - `campusId` (optional, defaults to `'admin.met01'`): string, 3–64 chars, matches `/^[a-z0-9._@-]+$/i` (normalized lowercase).
  - `password`: string, 8–128 chars.
- `register`:
  - `campusId`: required string, trimmed/lowercased, 3–64 chars, `/^[a-z0-9._@-]+$/`.
  - `password`: string, 8–128 chars.
  - `role`: enum `'student' | 'staff' | 'security_guard'` (`'admin'` strictly rejected).
- `login`:
  - `campusId`: non-empty string, <=128 chars.
  - `password`: non-empty string, <=128 chars (failure returns generic 401).
- `recover`:
  - `campusId`: optional string <=128 chars.
- `reset-password`:
  - `token`: non-empty hex string (16–128 chars).
  - `password`: string, 8–128 chars.

## Complaint Validators
- `POST /api/complaints`:
  - `submissionToken`: required string, 8–120 chars.
  - `category`: must match an active category in `categories` for the tenant.
  - `location`: sanitized string, 2–80 chars.
  - `summary`: sanitized string, 8–120 chars.
  - `details`: sanitized string, 10–600 chars.
- `GET /api/complaints` query:
  - `category`: string (optional, `'all'` or category name).
  - `search`: string (max 100 chars).
  - `dateRange`: enum `'all' | 'today' | '7d' | '30d'` (defaults to `'all'`).
  - `page`: integer >= 1 (defaults to `1`).
  - `limit`: integer 1–50 (defaults to `20`).

## Admin Validators
- `POST /api/admin/complaints/:id/moderate`:
  - `:id`: positive integer.
  - `decision`: enum `'pending' | 'approved' | 'hidden'`.
  - `reason`: optional string, <=200 chars.
- `POST /api/admin/users`:
  - `campusId`: 3–64 chars, `/^[a-z0-9._@-]+$/`.
  - `role`: enum `'student' | 'staff' | 'security_guard' | 'admin'`.
  - `email`: optional valid email <=128 chars (defaults to `${campusId}@met-nashik.edu.in`).
- `PATCH /api/admin/users/:id`:
  - `:id`: positive integer.
  - At least one of `status` (`'active' | 'disabled'`) or `role` (`'student' | 'staff' | 'security_guard' | 'admin'`).
- `PATCH /api/admin/settings`:
  - Optional `allowPublicBoardRead` (boolean), `requireModeration` (boolean), `supportContactText` (string <=200), `supportHoursText` (string <=120), `sessionTimeoutMinutes` (number 5–120).
