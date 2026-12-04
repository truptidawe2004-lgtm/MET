# TESTING

## Strategy
Tests use Node.js built-in `node:test` and `node:assert/strict` executed via `tsx --test`, using isolated temporary SQLite databases (`DB_PATH`) per test suite so production/dev data in `data/met_campus_voice.db` is never touched.

## Priority Coverage
1. **Unit Tests (`tests/unit/`)**:
   - Password hashing & constant-time verification (`scryptSync`, `verifyPasscodeConstantTime`)
   - Text sanitization & IST timestamp formatting
   - Rate limiter window, blocking, and pruning
   - Input validators (auth, complaints, admin)
2. **Integration Tests (`tests/integration/`)**:
   - **Health & Error Handling**: `/api/health`, 400 on malformed JSON, 404 on unknown `/api/*` route, no stack trace leakage
   - **Authentication & Sessions**: `bootstrap-status`, `setup-admin`, `register` (new + unclaimed activation + privilege escalation blocked), `login` (success + generic failure), disabled account block, inactivity timeout, `logout`, `recover` neutrality + `reset-password`
   - **Complaints & Visibility**: public vs private board policy, approved-only filtering, submitter identity omission on board, `POST /api/complaints` validation `fieldErrors`, idempotent `submissionToken` replay vs cross-user conflict, `GET /api/complaints/mine` isolation, search/category/dateRange/pagination
   - **Admin & Audit**: non-admin blocked with `403` + `ACCESS_DENIED` audit log, complaint moderation (`pending` -> `approved` -> `hidden`), user provisioning, role/status updates + self-demotion guard + session invalidation on disable, settings validation & before/after audit log

## Running Tests
```bash
npm test
npm run lint
```
