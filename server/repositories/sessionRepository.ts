import { db } from '../db/database.ts';

export const sessionRepository = {
  createSession(params: {
    tokenHash: string;
    userId: number;
    tenantId: string;
    createdAt: number;
    lastActivityAt: number;
    expiresAt: number;
  }): void {
    db.prepare(
      `
      INSERT INTO sessions (token_hash, user_id, tenant_id, created_at, last_activity_at, expires_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `
    ).run(
      params.tokenHash,
      params.userId,
      params.tenantId,
      params.createdAt,
      params.lastActivityAt,
      params.expiresAt
    );
  },

  deleteByTokenHash(tokenHash: string): void {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
  },

  deleteByUser(tenantId: string, userId: number): void {
    db.prepare('DELETE FROM sessions WHERE user_id = ? AND tenant_id = ?').run(userId, tenantId);
  },

  deleteExpired(nowMs: number): void {
    db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(nowMs);
  },
};
