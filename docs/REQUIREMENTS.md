# REQUIREMENTS

Derived from `public/assets/aistudio/College_Complaint_Website_PRD_MET_Nashik__1__db930a1e.pdf` (v1.0) and verified frontend behavior.

| ID | Description | Source | Priority | Backend Impact | Status |
|---|---|---|---|---|---|
| REQ-001 | Portal health & readiness endpoint verifying DB connectivity without leaking internal errors | PRD FR-AV-01, §10 | P0 | `GET /api/health`, centralized 503 handling | Implemented |
| REQ-002 | Serve bootstrap status (tenant identity, admin setup state, unclaimed sample accounts, portal config) | Frontend `AuthContext`, PRD FR-WEB-01/03, FR-SUP-01 | P0 | `GET /api/auth/bootstrap-status` | Implemented |
| REQ-003 | Authenticate users before accessing restricted functions; enforce role & active status server-side | PRD FR-AUTH-01, FR-AUTH-02, NFR-SEC-02 | P0 | `POST /api/auth/login`, `requireAuth`, `GET /api/auth/me` | Implemented |
| REQ-004 | Expire sessions after configured inactivity timeout (tighter 15m limit for `security_guard` shared terminals) and max lifetime; support explicit logout | PRD FR-AUTH-03, §21 Risk | P0 | `sessions` table, `loadSessionUser`, `POST /api/auth/logout` | Implemented |
| REQ-005 | Support first-run admin setup when `ADMIN_PASSCODE` is unset, and campus member self-registration/activation excluding `admin` role | Frontend `SignInPage`, PRD §15 | P0 | `POST /api/auth/setup-admin`, `POST /api/auth/register` | Implemented |
| REQ-006 | Provide account recovery flow that does not enumerate accounts and uses time-limited verification tokens | PRD FR-AUTH-04 | P1 | `POST /api/auth/recover`, `POST /api/auth/reset-password`, `recovery_tokens` | Implemented (Email delivery deferred) |
| REQ-007 | Allow authenticated eligible users to submit structured complaints with minimal approved fields (`category`, `location`, `summary`, `details`) | PRD FR-CMP-01, FR-CMP-02, §14.2 (ASSUMPTION A-01 approved by UI) | P0* | `POST /api/complaints`, `complaints` + `categories` tables | Implemented |
| REQ-008 | Validate required fields and input lengths; return field-level errors and sanitize control characters | PRD FR-CMP-03, NFR-SEC-04 | P0* | `complaintValidator`, `sanitizeText` | Implemented |
| REQ-009 | Prevent accidental duplicate complaint submissions via idempotent `submissionToken` scoped to tenant + creator | PRD FR-CMP-04, NFR-REL-01 | P0* | `UNIQUE(tenant_id, submission_token)` + creator check + transaction | Implemented |
| REQ-010 | Return confirmation reference (`CMP-YYYY-NNNN`) without promising resolution or unimplemented status | PRD FR-CMP-05, FR-NOT-01 | P0* | `POST /api/complaints` response | Implemented |
| REQ-011 | Allow authenticated users to view their own submitted complaints (`My Complaints`) including moderation status | PRD FR-CMP-06, FR-HIS-01 | P1 | `GET /api/complaints/mine` | Implemented |
| REQ-012 | Display only approved complaints permitted by `allow_public_board_read` policy; exclude hidden/pending records from counts, pagination, and list; hide submitter identity | PRD FR-DSP-01, FR-DSP-02, FR-DSP-03, §14.2 | P0 | `GET /api/complaints` | Implemented |
| REQ-013 | Support filtering by category, search keyword, and date range (`all`, `today`, `7d`, `30d`) with pagination | PRD FR-DSP-04, FR-DSP-05 | P1 | `GET /api/complaints` query filters + `LIMIT/OFFSET` | Implemented |
| REQ-014 | Restrict all administrative routes to authenticated `admin` role server-side and audit denied attempts | PRD FR-ADM-01, §18, NFR-SEC-02 | P0 | `requireAdmin`, `audit_events` | Implemented |
| REQ-015 | Allow admin to view overview metrics, provision accounts, enable/disable/change roles, update portal policy, and moderate complaints (`pending`/`approved`/`hidden`) | PRD FR-ADM-02, FR-ADM-03, FR-ADM-04, FR-SUP-01 | P1 | `/api/admin/overview`, `/moderate`, `/users`, `/settings` | Implemented |
| REQ-016 | Maintain append-only audit trail for login success/failure, role/status changes, moderation decisions, settings updates, and access denials with correlation IDs and IST timestamps | PRD §18, NFR-OBS-01, NFR-LOC-01 | P0 | `audit_events`, `recordAuditEvent`, `logger` | Implemented |
| REQ-017 | Rate-limit authentication, setup, and write endpoints; enforce security headers, safe error responses, and scrypt password hashing | PRD NFR-SEC-01, NFR-SEC-04, NFR-SEC-05 | P0 | `rateLimit` middleware, security headers, `AppError` handler | Implemented |
