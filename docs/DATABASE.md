# DATABASE

Engine: SQLite (`node:sqlite` `DatabaseSync`), WAL mode enabled, `PRAGMA foreign_keys = ON`.
Default path: `data/met_campus_voice.db` (overrideable via `DB_PATH`, e.g. `:memory:` or temp file in tests).

## Tables

### 1. `tenants` (Platform Control Plane)
- `tenant_id` TEXT PRIMARY KEY (`'MET_NASHIK'`)
- `name` TEXT NOT NULL
- `location` TEXT NOT NULL
- `status` TEXT NOT NULL DEFAULT `'active'`
- `plan_reference` TEXT NOT NULL DEFAULT `'pilot_free'`
- `created_at` TEXT NOT NULL (IST string)

### 2. `tenant_settings`
- `tenant_id` TEXT PRIMARY KEY REFERENCES `tenants(tenant_id)`
- `allow_public_board_read` INTEGER NOT NULL DEFAULT 1 (boolean 0/1)
- `require_moderation` INTEGER NOT NULL DEFAULT 0 (boolean 0/1)
- `support_contact_text` TEXT NOT NULL DEFAULT `''`
- `support_hours_text` TEXT NOT NULL DEFAULT `''`
- `session_timeout_minutes` INTEGER NOT NULL DEFAULT 30
- `updated_at` TEXT NOT NULL

### 3. `users`
- `id` INTEGER PRIMARY KEY AUTOINCREMENT
- `tenant_id` TEXT NOT NULL REFERENCES `tenants(tenant_id)`
- `campus_id` TEXT NOT NULL
- `email` TEXT
- `role` TEXT NOT NULL CHECK (`'student' | 'staff' | 'security_guard' | 'admin'`)
- `status` TEXT NOT NULL DEFAULT `'active'` CHECK (`'active' | 'disabled'`)
- `password_hash` TEXT (NULL until activated/claimed)
- `password_salt` TEXT (NULL until activated/claimed)
- `created_at` TEXT NOT NULL
- **Constraints**: `UNIQUE(tenant_id, campus_id)`

### 4. `sessions`
- `token_hash` TEXT PRIMARY KEY (SHA-256 hex of opaque 32-byte bearer token)
- `user_id` INTEGER NOT NULL REFERENCES `users(id) ON DELETE CASCADE`
- `tenant_id` TEXT NOT NULL REFERENCES `tenants(tenant_id)`
- `created_at` INTEGER NOT NULL (epoch ms)
- `last_activity_at` INTEGER NOT NULL (epoch ms)
- `expires_at` INTEGER NOT NULL (epoch ms)
- **Indexes**: `idx_sessions_user ON sessions(tenant_id, user_id)`

### 5. `categories`
- `id` INTEGER PRIMARY KEY AUTOINCREMENT
- `tenant_id` TEXT NOT NULL REFERENCES `tenants(tenant_id)`
- `name` TEXT NOT NULL
- `active` INTEGER NOT NULL DEFAULT 1
- **Constraints**: `UNIQUE(tenant_id, name)`

### 6. `complaints`
- `id` INTEGER PRIMARY KEY AUTOINCREMENT
- `tenant_id` TEXT NOT NULL REFERENCES `tenants(tenant_id)`
- `reference_code` TEXT NOT NULL (`CMP-YYYY-NNNN`)
- `creator_id` INTEGER NOT NULL REFERENCES `users(id)`
- `creator_role` TEXT NOT NULL
- `category` TEXT NOT NULL
- `location` TEXT NOT NULL
- `summary` TEXT NOT NULL
- `details` TEXT NOT NULL
- `moderation_status` TEXT NOT NULL DEFAULT `'approved'` CHECK (`'pending' | 'approved' | 'hidden'`)
- `visibility_scope` TEXT NOT NULL DEFAULT `'campus_community'`
- `submission_token` TEXT NOT NULL
- `created_at` TEXT NOT NULL (IST string)
- `created_at_ms` INTEGER NOT NULL (epoch ms)
- **Constraints**: `UNIQUE(tenant_id, reference_code)`, `UNIQUE(tenant_id, submission_token)`
- **Indexes**:
  - `idx_complaints_tenant_status ON complaints(tenant_id, moderation_status, created_at_ms DESC)`
  - `idx_complaints_tenant_creator ON complaints(tenant_id, creator_id, created_at_ms DESC)`

### 7. `moderation_records`
- `id` INTEGER PRIMARY KEY AUTOINCREMENT
- `tenant_id` TEXT NOT NULL REFERENCES `tenants(tenant_id)`
- `complaint_id` INTEGER NOT NULL REFERENCES `complaints(id)`
- `reviewer_id` INTEGER NOT NULL REFERENCES `users(id)`
- `decision` TEXT NOT NULL CHECK (`'pending' | 'approved' | 'hidden'`)
- `reason` TEXT
- `created_at` TEXT NOT NULL

### 8. `audit_events` (Append-Only)
- `id` INTEGER PRIMARY KEY AUTOINCREMENT
- `tenant_id` TEXT NOT NULL REFERENCES `tenants(tenant_id)`
- `actor_id` INTEGER
- `actor_campus_id` TEXT NOT NULL
- `actor_role` TEXT NOT NULL
- `action_type` TEXT NOT NULL
- `target_type` TEXT NOT NULL
- `target_id` TEXT NOT NULL
- `summary` TEXT NOT NULL
- `details` TEXT
- `correlation_id` TEXT NOT NULL
- `created_at` TEXT NOT NULL
- `created_at_ms` INTEGER NOT NULL
- **Indexes**: `idx_audit_tenant_time ON audit_events(tenant_id, created_at_ms DESC)`

### 9. `recovery_tokens`
- `token_hash` TEXT PRIMARY KEY
- `tenant_id` TEXT NOT NULL REFERENCES `tenants(tenant_id)`
- `user_id` INTEGER NOT NULL REFERENCES `users(id)`
- `expires_at` INTEGER NOT NULL
- `used` INTEGER NOT NULL DEFAULT 0

## Deletion & Audit Strategy
- Complaints are **never hard-deleted** via user/admin APIs; policy violations are handled via `moderation_status = 'hidden'` with an entry in `moderation_records` and `audit_events`.
- `audit_events` is append-only (no update/delete endpoints).
