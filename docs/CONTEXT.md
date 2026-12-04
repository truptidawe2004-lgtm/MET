# CONTEXT

## Project Name
**MET Campus Voice** (College Complaint Website — MET Institute of Management, Nashik)

## Project Purpose
A browser-based, institution-focused complaint portal where eligible campus members (students, teaching/non-teaching staff, and security guards) can view permitted campus-related complaint records and submit structured concerns, while designated administrators manage account access, moderation, visibility policy, and audit trails.

## Target Users
- **Visitors** (unauthenticated; landing page and public complaint board if enabled)
- **Students** (submit concerns, view permitted board, view own submission history)
- **Staff** (teaching and non-teaching; submit concerns, view permitted board, view own submission history)
- **Security Guards** (concise duty-friendly submission, permitted board, own submission history; tighter session timeout)
- **Administrators** (college-authorized portal admins; account provisioning/status/role control, complaint moderation, policy settings, read-only audit log)

## Core Modules
1. **Identity & Membership** (`auth`): Bootstrap status, first-run admin claim, campus member activation/registration, login, session management, recovery initiation, logout.
2. **Tenant & Configuration** (`tenant`): Single initial tenant (`MET_NASHIK`), portal visibility/moderation settings, categories, support guidance.
3. **Complaint Domain & Visibility** (`complaints`): Public/community board listing with search/category/date filters and pagination, personal submission history (`/mine`), idempotent complaint creation with data minimization.
4. **Admin & Moderation** (`admin`): Operational metrics, moderation queue (`pending` / `approved` / `hidden`), user provisioning/role/status updates, portal policy configuration.
5. **Audit & Operations** (`audit`, `health`): Append-only audit log for security and administrative actions, `/api/health` readiness probe, structured non-PII operational logging.

## Technology Stack
- **Runtime**: Node.js (v24+, ESM with `tsx`)
- **Backend Framework**: Express 4 (`server.ts` / `server/app.ts`)
- **Database**: SQLite via Node built-in `node:sqlite` (`DatabaseSync`) with WAL mode and foreign keys
- **Frontend**: React 19, Vite 8, Tailwind CSS v4 (served via Vite middleware in dev, static `dist/` in prod)
- **Testing**: Node built-in `node:test` + `node:assert/strict` executed via `tsx --test`

## Backend Architecture
Stateless **Modular Monolith** with strict tenant-scoped data isolation (`tenant_id` on every tenant-owned table):
`Route -> Middleware -> Controller -> Service -> Repository -> Database`

## Database
Shared relational schema in SQLite (`data/met_campus_voice.db` by default, configurable via `DB_PATH`) with `tenant_id` scoping on all tenant-owned tables (`tenants`, `tenant_settings`, `users`, `sessions`, `categories`, `complaints`, `moderation_records`, `audit_events`, `recovery_tokens`).

## Authentication Strategy
Opaque 32-byte random bearer tokens stored hashed (`SHA-256`) in `sessions` table, kept in client memory only (never `localStorage`/`sessionStorage`). Passwords hashed with per-user 16-byte salt via `crypto.scryptSync`. Optional `ADMIN_PASSCODE` env override for primary admin login; otherwise first-run `/api/auth/setup-admin` claim.

## Authorization Strategy
Server-side RBAC + tenant membership + record-level visibility policy (`requireAuth`, `requireAdmin`, `attachOptionalAuth`). Never trusts client-supplied `tenantId`, `userId`, or `role` for privileged decisions.

## Important Integrations
- **Optional**: `GEMINI_API_KEY` and `APP_URL` exist in `.env.example` from AI Studio template; no active third-party email/SSO/AI calls are required or enabled for MVP flows per PRD §4.3 & §16.

## Current Implementation Status
Initial AI Studio prototype exists in `server/` and `src/`. Moving into production-hardened modular backend implementation, validation, centralized error handling, security hardening, and automated test coverage.

## Current Development Phase
Phase 1–2 MVP + Operational Maturity (modular monolith backend hardening & verification).

## Important Constraints
- **MVP Out of Scope (PRD §4.3, §8.2)**: No complaint assignment, resolution status tracking, SLA/escalation, comments, attachments, voting, payments/billing, or native mobile apps.
- **Data Minimization (PRD §14.2)**: Never expose submitter identity (`creator_id`, `creator_campus_id`, `creator_role`) on the community complaint board.
- **Timezone (PRD NFR-LOC-01)**: Format human-readable timestamps in `Asia/Kolkata` (IST).
- **Frontend Compatibility**: Must preserve existing `/api/*` paths and response/error shapes consumed by `src/lib/api.ts`, `AuthContext.tsx`, and page components.
