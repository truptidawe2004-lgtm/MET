# MET Campus Voice — College Complaint Portal

Browser-based campus complaint portal for **MET Institute of Management, Nashik** built with a modular Express + SQLite backend (`server/`) and a React + Vite + Tailwind frontend (`src/`).

## Tech Stack
- **Backend**: Node.js 24+, Express 4, TypeScript (`tsx`), SQLite (`node:sqlite` WAL mode)
- **Frontend**: React 19, Vite 8, Tailwind CSS v4
- **Tests**: `node:test` + `node:assert/strict` via `tsx --test`

## Requirements
- Node.js >= 22.14 (tested on Node 24.18)
- npm

## Setup & Running Locally
```bash
npm install
cp .env.example .env
npm run dev
```
The server starts on `http://localhost:3000` (configurable via `PORT`).

## Production Build & Start
```bash
npm run build
NODE_ENV=production npm start
```

## Verification Commands
```bash
npm run lint
npm test
```

## Project Structure
- `server.ts` — HTTP server bootstrap (Vite middleware in dev, static `dist/` in production)
- `server/` — Modular monolith backend:
  - `config/` — Environment config and non-PII structured JSON logger
  - `db/` — SQLite schema, indexes, transaction helper, and initial seed
  - `lib/` — Security primitives (`scrypt`, opaque token hashing, IST formatting, rate limits) and `AppError`
  - `middleware/` — Tenant context, session auth, RBAC guards, rate limiting, centralized error handler
  - `validators/` — Request input validation
  - `repositories/` — Tenant-scoped SQLite data access
  - `services/` — Business rules, transactions, idempotency, audit orchestration
  - `controllers/` & `modules/` — Thin HTTP controllers and Express routers
- `src/` — React SPA frontend
- `tests/` — Unit (`tests/unit/`) and HTTP integration (`tests/integration/`) tests
- `docs/` — AI context, requirements, architecture, API contract, database, business rules, and security docs
