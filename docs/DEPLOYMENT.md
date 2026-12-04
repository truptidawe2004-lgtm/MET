# DEPLOYMENT

## Environment Variables
See `.env.example`:
- `PORT` (default `3000`)
- `NODE_ENV` (`development` | `production`)
- `DB_PATH` (default `./data/met_campus_voice.db`)
- `ADMIN_PASSCODE` (optional; overrides DB admin password and disables first-run UI admin setup when set)
- `CORS_ORIGIN` (optional comma-separated allowed origins; empty = same-origin only)
- `TRUST_PROXY` (optional Express `trust proxy` setting, default `'loopback'`; set hop count or trusted subnet behind external proxies)
- `LOG_LEVEL` (`debug` | `info` | `warn` | `error`, default `info`)
- `GEMINI_API_KEY` (optional AI Studio template env)
- `APP_URL` (optional deployment base URL)

## Commands
- Install: `npm install`
- Type-check: `npm run lint`
- Test: `npm test`
- Build frontend: `npm run build`
- Run dev (Express + Vite HMR): `npm run dev`
- Run production (Express + static `dist/`): `NODE_ENV=production npm start`

## Production Architecture Notes
- Run behind TLS-terminating reverse proxy/load balancer (`TRUST_PROXY` defaults to `'loopback'` to prevent `X-Forwarded-For` spoofing; set `TRUST_PROXY=1` or proxy CIDR if behind an external load balancer).
- Ensure persistent storage volume for `DB_PATH` and scheduled daily SQLite backups (WAL checkpoint / `.backup`).
- Health check endpoint: `GET /api/health` (returns HTTP 200 when SQLite tenant query succeeds, 503 otherwise).
- Logs emit structured JSON lines with timestamp, level, correlationId, and safe context (no secrets/passwords/tokens).
