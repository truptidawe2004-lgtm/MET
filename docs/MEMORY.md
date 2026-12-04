# PROJECT MEMORY

## Current State
- **Backend Status**: Production-hardened modular monolith complete; all unit, integration, lint, build, and live server checks passing.
- **Current Module**: Complete MVP + Operational Maturity backend (`auth`, `complaints`, `admin`, `health`).
- **Current Phase**: Ready for stakeholder pilot / optional external provider integration.

## Completed
- `/docs` AI Context System (`CONTEXT.md`, `REQUIREMENTS.md`, `ARCHITECTURE.md`, `API_CONTRACT.md`, `DATABASE.md`, `DECISIONS.md`, `BUSINESS_RULES.md`, `SECURITY.md`, `ERROR_HANDLING.md`, `VALIDATION.md`, `TESTING.md`, `DEPLOYMENT.md`, `CHANGELOG.md`, `TODO.md`, `MEMORY.md`).
- Layered backend in `server/`: `config/`, `db/`, `lib/`, `middleware/`, `validators/`, `repositories/`, `services/`, `controllers/`, `modules/`, `app.ts`.
- Automated test suite in `tests/unit/` and `tests/integration/` (12/12 passing).

## In Progress
- None (all known MVP backend tasks complete).

## Important Decisions
- `DEC-001`: SQLite (`node:sqlite`) WAL mode behind repositories for zero-config MVP with tenant isolation.
- `DEC-002`: Opaque SHA-256 hashed bearer tokens in `sessions` for instant revocation & shared-terminal timeouts.
- `DEC-003`: Modularized inside existing `server/` root to preserve Vite + `package.json` entrypoint (`server.ts`).
- `DEC-004`: Preserved `/api/*` routes and `{ error, code, fieldErrors }` alongside `{ success: false, message, errors }`.
- `DEC-005`: Scoped `submissionToken` idempotency to `(tenant_id, creator_id, submission_token)` inside `BEGIN IMMEDIATE`.
- `DEC-006`: `node:test` + `tsx --test` with `DB_PATH=:memory:` for isolated testing.

## Important Constraints
- Frontend `src/lib/api.ts` expects `data.error`, `data.code`, `data.fieldErrors`.
- Community board (`GET /api/complaints`) must never expose `creator_id`, `creator_role`, or `creator_campus_id`.
- Security guard sessions enforce `<= 15m` inactivity and `4h` max lifetime.

## Known Issues
- None active. External email/SMS delivery for `recovery_tokens` and optional college SSO remain `[!]` blocked on institutional provider selection/credentials.

## Next Actions
- If college selects an Email/SMTP or SSO provider, add adapter under `server/integrations/` and wire into `authService.requestRecovery` / `login`.

## Important Files
- `server.ts`: HTTP server entrypoint (Vite dev middleware or production static `dist/`).
- `server/app.ts`: Express API app factory (testable independently).
- `server/db/database.ts`: SQLite connection (`DB_PATH`), DDL, `runInTransaction`, initial seed.
- `server/middleware/auth.ts` & `errorHandler.ts`: Session auth, RBAC, centralized safe error responses.
- `tests/integration/api.test.ts`: End-to-end API tests against isolated in-memory SQLite.
