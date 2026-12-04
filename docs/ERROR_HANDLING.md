# ERROR HANDLING

## Standard API Error Payload
All error responses are emitted through the centralized `errorHandler` middleware (or explicit auth guards) using this consistent JSON shape:
```json
{
  "success": false,
  "error": "Human-readable safe error message",
  "message": "Human-readable safe error message",
  "code": "ERROR_CODE",
  "fieldErrors": { "field": "Field-level validation message" },
  "errors": [{ "field": "field", "message": "Field-level validation message" }]
}
```
- `error` and `fieldErrors` are preserved for `src/lib/api.ts` compatibility.
- `success: false`, `message`, `code`, and `errors` satisfy standardized API error contracts.

## Error Classes & HTTP Status Mapping
- `400 VALIDATION_ERROR` / `INVALID_JSON`: Input validation failures or malformed JSON bodies.
- `401 AUTH_REQUIRED` / `INVALID_CREDENTIALS` / `SESSION_INVALID` / `SESSION_EXPIRED`: Missing/invalid/expired auth or bad login.
- `403 FORBIDDEN` / `ACCOUNT_DISABLED`: Authenticated user lacks role permission or account is disabled.
- `404 NOT_FOUND`: Missing resource or unknown `/api/*` endpoint.
- `409 CONFLICT`: Duplicate campus ID, already-configured admin, or cross-user `submissionToken` collision.
- `429 RATE_LIMITED`: Rate limit exceeded (includes `Retry-After` header).
- `503 SERVICE_UNAVAILABLE`: Database connectivity or unexpected server failure; never exposes stack traces, file paths, or SQLite internals.

## Logging
- Errors are logged via `logger.error` with timestamp, `correlationId`, HTTP method, path, status code, and safe error message—never request credentials or secrets.
