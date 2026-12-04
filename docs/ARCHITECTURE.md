# ARCHITECTURE

Derived from `public/assets/aistudio/College_Complaint_Website_SaaS_Architecture_13d11f6a.pdf` and existing codebase.

## High-Level Topology
- **Deployment Shape**: Stateless Modular Monolith (Express + Node.js) + Shared Relational Database (SQLite WAL for MVP; schema designed with `tenant_id` isolation for multi-tenant relational portability).
- **No Premature Infrastructure**: No microservices, Kubernetes, message broker, search cluster, object storage, or billing service in MVP.
- **Synchronous Core Flows**: All complaint reads, submissions, moderation decisions, and admin updates commit synchronously to SQLite before returning confirmation to the web client.

## Request Context & Guard Pipeline
```text
Client (React SPA)
   ↓
Express Security Headers + CORS + JSON Body Limit (64kb)
   ↓
Request Context Middleware (trusted tenantId = 'MET_NASHIK', correlationId, X-Correlation-Id)
   ↓
Route Matching (/api/health, /api/auth/*, /api/complaints/*, /api/admin/*)
   ↓
Middleware (Rate Limiter, attachOptionalAuth / requireAuth / requireAdmin)
   ↓
Controller (HTTP input extraction, status codes, response shaping)
   ↓
Validator (Schema, length, enum, and format checks -> 400 fieldErrors)
   ↓
Service (Business rules, transactions, idempotency, audit orchestration)
   ↓
Repository (Tenant-scoped parameterized SQLite queries)
   ↓
Database (SQLite WAL with composite tenant indexes & foreign keys)
   ↓
Centralized Error Handler (AppError / SyntaxError / DB error -> safe JSON, no stack traces)
```

## Domain Boundaries (`server/`)
- `server/config/`: `env.ts` (validated configuration), `logger.ts` (structured non-PII JSON logging).
- `server/db/`: `database.ts` (SQLite connection, schema DDL, indexes, idempotent initial seed).
- `server/lib/`: `security.ts` (scrypt hashing, constant-time passcode verify, SHA-256 tokens, IST formatting, sanitization, rate buckets), `errors.ts` (`AppError` hierarchy).
- `server/middleware/`: `auth.ts` (tenant context, session validation, RBAC guards), `rateLimit.ts`, `errorHandler.ts`.
- `server/validators/`: `authValidator.ts`, `complaintValidator.ts`, `adminValidator.ts`.
- `server/repositories/`: `tenantRepository.ts`, `userRepository.ts`, `sessionRepository.ts`, `complaintRepository.ts`, `auditRepository.ts`.
- `server/services/`: `authService.ts`, `complaintService.ts`, `adminService.ts`.
- `server/controllers/`: `authController.ts`, `complaintController.ts`, `adminController.ts`.
- `server/modules/`: `authRoutes.ts`, `complaintRoutes.ts`, `adminRoutes.ts` (thin Express routers).
- `server/app.ts` & `server.ts`: Express app factory (testable without port binding) and server bootstrap (Vite dev middleware or static `dist/`).

## Multi-Tenant Isolation Invariant
Every tenant-owned table includes `tenant_id`. Every repository query explicitly filters by `tenant_id` derived from trusted server context (`req.tenantId`) or verified session (`req.authUser.tenantId`)—never from client request bodies or headers.
