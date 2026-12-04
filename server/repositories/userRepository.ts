import { db, type UserRole, type UserStatus } from '../db/database.ts';

export interface UserRow {
  id: number;
  tenant_id: string;
  campus_id: string;
  email: string | null;
  role: UserRole;
  status: UserStatus;
  password_hash: string | null;
  password_salt: string | null;
  created_at: string;
}

export interface AdminUserRow {
  id: number;
  campus_id: string;
  email: string | null;
  role: UserRole;
  status: UserStatus;
  created_at: string;
  is_activated: number;
}

export const userRepository = {
  findFirstAdmin(tenantId: string): UserRow | undefined {
    return db
      .prepare(
        `
      SELECT id, tenant_id, campus_id, email, role, status, password_hash, password_salt, created_at
      FROM users
      WHERE tenant_id = ? AND role = 'admin'
      ORDER BY id ASC
      LIMIT 1
    `
      )
      .get(tenantId) as UserRow | undefined;
  },

  findUnclaimedCampusAccounts(tenantId: string): Array<{ campus_id: string; role: UserRole }> {
    return db
      .prepare(
        `
      SELECT campus_id, role
      FROM users
      WHERE tenant_id = ? AND status = 'active' AND role != 'admin' AND password_hash IS NULL
      ORDER BY id ASC
    `
      )
      .all(tenantId) as Array<{ campus_id: string; role: UserRole }>;
  },

  findByIdentifier(tenantId: string, identifier: string): UserRow | undefined {
    return db
      .prepare(
        `
      SELECT id, tenant_id, campus_id, email, role, status, password_hash, password_salt, created_at
      FROM users
      WHERE tenant_id = ? AND (lower(campus_id) = ? OR lower(email) = ?)
      LIMIT 1
    `
      )
      .get(tenantId, identifier, identifier) as UserRow | undefined;
  },

  findByCampusId(tenantId: string, campusId: string): UserRow | undefined {
    return db
      .prepare(
        `
      SELECT id, tenant_id, campus_id, email, role, status, password_hash, password_salt, created_at
      FROM users
      WHERE tenant_id = ? AND lower(campus_id) = ?
      LIMIT 1
    `
      )
      .get(tenantId, campusId) as UserRow | undefined;
  },

  findById(tenantId: string, userId: number): UserRow | undefined {
    return db
      .prepare(
        `
      SELECT id, tenant_id, campus_id, email, role, status, password_hash, password_salt, created_at
      FROM users
      WHERE id = ? AND tenant_id = ?
    `
      )
      .get(userId, tenantId) as UserRow | undefined;
  },

  countActive(tenantId: string): number {
    const row = db
      .prepare("SELECT COUNT(*) AS cnt FROM users WHERE tenant_id = ? AND status = 'active'")
      .get(tenantId) as { cnt: number };
    return row?.cnt || 0;
  },

  countActiveAdmins(tenantId: string): number {
    const row = db
      .prepare("SELECT COUNT(*) AS cnt FROM users WHERE tenant_id = ? AND role = 'admin' AND status = 'active'")
      .get(tenantId) as { cnt: number };
    return row?.cnt || 0;
  },

  listAllForAdmin(tenantId: string): AdminUserRow[] {
    return db
      .prepare(
        `
      SELECT id, campus_id, email, role, status, created_at,
             CASE WHEN password_hash IS NOT NULL THEN 1 ELSE 0 END AS is_activated
      FROM users
      WHERE tenant_id = ?
      ORDER BY id ASC
    `
      )
      .all(tenantId) as unknown as AdminUserRow[];
  },

  claimAdminPassword(tenantId: string, userId: number, hash: string, salt: string): boolean {
    const result = db
      .prepare(
        `
      UPDATE users
      SET password_hash = ?, password_salt = ?, status = 'active'
      WHERE id = ? AND tenant_id = ? AND password_hash IS NULL
    `
      )
      .run(hash, salt, userId, tenantId);
    return Number(result.changes) > 0;
  },

  activatePassword(tenantId: string, userId: number, hash: string, salt: string): boolean {
    const result = db
      .prepare(
        `
      UPDATE users
      SET password_hash = ?, password_salt = ?
      WHERE id = ? AND tenant_id = ? AND password_hash IS NULL
    `
      )
      .run(hash, salt, userId, tenantId);
    return Number(result.changes) > 0;
  },

  updatePassword(tenantId: string, userId: number, hash: string, salt: string): void {
    db.prepare(
      `
      UPDATE users
      SET password_hash = ?, password_salt = ?
      WHERE id = ? AND tenant_id = ?
    `
    ).run(hash, salt, userId, tenantId);
  },

  createUser(params: {
    tenantId: string;
    campusId: string;
    email: string;
    role: UserRole;
    status?: UserStatus;
    passwordHash?: string | null;
    passwordSalt?: string | null;
    createdAt: string;
  }): number {
    const result = db
      .prepare(
        `
      INSERT INTO users (tenant_id, campus_id, email, role, status, password_hash, password_salt, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `
      )
      .run(
        params.tenantId,
        params.campusId,
        params.email,
        params.role,
        params.status ?? 'active',
        params.passwordHash ?? null,
        params.passwordSalt ?? null,
        params.createdAt
      );
    return Number(result.lastInsertRowid);
  },

  updateStatusAndRole(tenantId: string, userId: number, status: UserStatus, role: UserRole): void {
    db.prepare(
      `
      UPDATE users
      SET status = ?, role = ?
      WHERE id = ? AND tenant_id = ?
    `
    ).run(status, role, userId, tenantId);
  },
};
