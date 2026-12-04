import { db } from '../db/database.ts';

export interface RecoveryTokenRow {
  token_hash: string;
  tenant_id: string;
  user_id: number;
  expires_at: number;
  used: number;
}

export const recoveryRepository = {
  createToken(params: {
    tokenHash: string;
    tenantId: string;
    userId: number;
    expiresAt: number;
  }): void {
    db.prepare(
      `
      INSERT INTO recovery_tokens (token_hash, tenant_id, user_id, expires_at, used)
      VALUES (?, ?, ?, ?, 0)
    `
    ).run(params.tokenHash, params.tenantId, params.userId, params.expiresAt);
  },

  findValidToken(tenantId: string, tokenHash: string, nowMs: number): RecoveryTokenRow | undefined {
    return db
      .prepare(
        `
      SELECT token_hash, tenant_id, user_id, expires_at, used
      FROM recovery_tokens
      WHERE tenant_id = ? AND token_hash = ? AND used = 0 AND expires_at >= ?
    `
      )
      .get(tenantId, tokenHash, nowMs) as RecoveryTokenRow | undefined;
  },

  markUsed(tenantId: string, tokenHash: string): void {
    db.prepare('UPDATE recovery_tokens SET used = 1 WHERE tenant_id = ? AND token_hash = ?').run(
      tenantId,
      tokenHash
    );
  },

  deleteExpired(nowMs: number): void {
    db.prepare('DELETE FROM recovery_tokens WHERE expires_at < ? OR used = 1').run(nowMs);
  },
};
