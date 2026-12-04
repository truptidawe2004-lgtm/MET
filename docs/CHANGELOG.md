# CHANGELOG

## [2026-12-04]
### Added
- Created `/docs` AI Context System (`CONTEXT.md`, `REQUIREMENTS.md`, `ARCHITECTURE.md`, `API_CONTRACT.md`, `DATABASE.md`, `DECISIONS.md`, `BUSINESS_RULES.md`, `SECURITY.md`, `ERROR_HANDLING.md`, `VALIDATION.md`, `TESTING.md`, `DEPLOYMENT.md`, `TODO.md`, `MEMORY.md`).
- Modular backend architecture under `server/` (`config/`, `lib/errors.ts`, `validators/`, `repositories/`, `services/`, `controllers/`, `middleware/rateLimit.ts`, `middleware/errorHandler.ts`, `app.ts`).
- `POST /api/auth/reset-password` endpoint completing `recovery_tokens` flow.
- Unit and integration test suite under `tests/`.

### Changed
- Scoped complaint `submissionToken` idempotency to `(tenant_id, creator_id, submission_token)` and switched complaint reference generation to `BEGIN IMMEDIATE` + sequence-safe max suffix.
- Replaced catch-all 503 error handler with centralized status-aware `AppError` / JSON parse / DB error handler.
- Added bounded rate-limiter cleanup, strict admin settings validation with before/after audit details, IST timestamp consistency in `setup-admin`, and security headers (`X-Frame-Options`, `Cache-Control: no-store` + `Content-Security-Policy` on `/api/*`, optional `CORS_ORIGIN`, configurable `TRUST_PROXY`).
- Hardened login against oversized passwords before `scryptSync`, escaped SQL `LIKE` wildcards in complaint board search, derived complaint reference year dynamically in IST, and avoided duplicate `@` domain suffix in admin user provisioning.
