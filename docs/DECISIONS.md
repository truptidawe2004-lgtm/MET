# ARCHITECTURE DECISIONS

## DEC-001
- **Decision**: Retain SQLite (`node:sqlite`) with WAL mode and strict `tenant_id` scoping for MVP, structured behind repository interfaces.
- **Why**: Matches the existing AI Studio setup, requires zero external DB dependencies for local/pilot deployment, and keeps SQL queries isolated in repositories so migrating to PostgreSQL later requires changing only the DB/repository layer.
- **Alternatives considered**: Introducing PostgreSQL/Prisma immediately (unnecessary dependency bloat and breaks zero-config local startup).
- **Impact**: `server/db/database.ts` + `server/repositories/*`.
- **Date**: 2026-12-04

## DEC-002
- **Decision**: Keep opaque random bearer tokens stored as SHA-256 hashes in `sessions` (in-memory on client) rather than stateless JWTs.
- **Why**: Enables instant server-side session revocation on logout, inactivity expiry, and admin account disablement (`BR-005`), avoiding JWT revocation lists while remaining simple and secure on shared terminals.
- **Alternatives considered**: Stateless JWTs (cannot immediately revoke on admin disable without a blacklist store).
- **Impact**: `server/middleware/auth.ts`, `server/services/authService.ts`.
- **Date**: 2026-12-04

## DEC-003
- **Decision**: Adapt the existing `server/` modular monolith structure (`server/config`, `server/db`, `server/lib`, `server/middleware`, `server/validators`, `server/repositories`, `server/services`, `server/controllers`, `server/modules`) rather than creating a duplicate `backend/` directory.
- **Why**: Prompt §18 states not to unnecessarily restructure an existing backend; `package.json` (`dev`/`start` -> `tsx server.ts`) and Vite integration already wire `server/` cleanly.
- **Alternatives considered**: Creating a separate `backend/` folder and rewriting `package.json` scripts.
- **Impact**: Clean separation of concerns inside `server/` with zero broken scripts.
- **Date**: 2026-12-04

## DEC-004
- **Decision**: Preserve `/api/*` paths (without `/api/v1/` prefix) and include both `error` and `message` + `success: false` in error payloads.
- **Why**: Frontend `src/lib/api.ts` and all pages call `/api/auth/*`, `/api/complaints*`, `/api/admin/*` and read `data.error`, `data.code`, and `data.fieldErrors`.
- **Alternatives considered**: Moving endpoints to `/api/v1/` and changing frontend `apiFetch` (unnecessary churn and risk).
- **Impact**: `server/lib/errors.ts`, `docs/API_CONTRACT.md`.
- **Date**: 2026-12-04

## DEC-005
- **Decision**: Scope complaint `submissionToken` idempotency to `(tenant_id, creator_id, submission_token)` and use `BEGIN IMMEDIATE` transactions with sequence-safe reference code generation (`MAX` existing numeric suffix + 1, minimum 143).
- **Why**: Prevents horizontal information disclosure if another user replays a `submissionToken`, and prevents race-condition duplicate reference codes under concurrent submissions.
- **Alternatives considered**: Checking `COUNT(*) + 143` (breaks if rows are ever archived/removed or under concurrent writes).
- **Impact**: `server/repositories/complaintRepository.ts`, `server/services/complaintService.ts`.
- **Date**: 2026-12-04

## DEC-006
- **Decision**: Use Node.js built-in `node:test` and `node:assert/strict` via `tsx --test` for unit and integration testing.
- **Why**: Available natively on Node v24 with zero added dependencies, honoring the dependency minimalism rule.
- **Alternatives considered**: Installing Jest or Vitest + Supertest.
- **Impact**: `package.json`, `tests/`.
- **Date**: 2026-12-04
