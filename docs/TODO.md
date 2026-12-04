# TODO

## Backend Implementation
- [x] Refactor `server/config/` (`env.ts`, `logger.ts`) and `server/lib/errors.ts`
- [x] Harden `server/lib/security.ts` and `server/db/database.ts` (configurable `DB_PATH`, rate-bucket pruning, `runInTransaction`)
- [x] Implement `server/repositories/` (`tenantRepository`, `userRepository`, `sessionRepository`, `recoveryRepository`, `complaintRepository`, `auditRepository`)
- [x] Implement `server/validators/` (`authValidator`, `complaintValidator`, `adminValidator`)
- [x] Implement `server/services/` (`authService`, `complaintService`, `adminService`)
- [x] Implement `server/controllers/`, `server/middleware/` (`auth`, `rateLimit`, `errorHandler`), and `server/app.ts`
- [x] Wire `server/modules/*Routes.ts` and `server.ts`
- [x] Implement unit and integration tests in `tests/` and add `"test"` script in `package.json`
- [x] Update `.env.example` and `README.md`
- [x] Run `npm run lint`, `npm test`, `npm run build`, and verify live endpoints

## Deferred / Policy-Gated (PRD Out-of-Scope for MVP)
- [!] Email / SMS delivery provider for `recovery_tokens` — optional in PRD §16, awaiting institutional provider credentials
- [!] College SSO / external IdP — optional in PRD §16, awaiting IT Lead selection
