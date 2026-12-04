import { db, recordAuditEvent } from '../db/database.ts';

export interface AuditEventRow {
  id: number;
  actor_campus_id: string;
  actor_role: string;
  action_type: string;
  target_type: string;
  target_id: string;
  summary: string;
  details: string | null;
  correlation_id: string;
  created_at: string;
}

export const auditRepository = {
  append: recordAuditEvent,

  countSince(tenantId: string, sinceMs: number): number {
    const row = db
      .prepare('SELECT COUNT(*) AS cnt FROM audit_events WHERE tenant_id = ? AND created_at_ms >= ?')
      .get(tenantId, sinceMs) as { cnt: number };
    return row?.cnt || 0;
  },

  listRecent(tenantId: string, limit = 100): AuditEventRow[] {
    return db
      .prepare(
        `
      SELECT id, actor_campus_id, actor_role, action_type, target_type, target_id, summary, details, correlation_id, created_at
      FROM audit_events
      WHERE tenant_id = ?
      ORDER BY created_at_ms DESC, id DESC
      LIMIT ?
    `
      )
      .all(tenantId, limit) as unknown as AuditEventRow[];
  },
};
