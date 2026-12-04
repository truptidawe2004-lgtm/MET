import { db } from '../db/database.ts';

export interface TenantRow {
  tenant_id: string;
  name: string;
  location: string;
  status: string;
}

export interface TenantSettingsRow {
  allow_public_board_read: number;
  require_moderation: number;
  support_contact_text: string;
  support_hours_text: string;
  session_timeout_minutes: number;
}

export const tenantRepository = {
  checkHealth(tenantId: string): boolean {
    const row = db.prepare('SELECT 1 AS ok FROM tenants WHERE tenant_id = ?').get(tenantId) as
      | { ok: number }
      | undefined;
    return Boolean(row?.ok);
  },

  getTenant(tenantId: string): TenantRow | undefined {
    return db
      .prepare('SELECT tenant_id, name, location, status FROM tenants WHERE tenant_id = ?')
      .get(tenantId) as TenantRow | undefined;
  },

  getSettings(tenantId: string): TenantSettingsRow | undefined {
    return db
      .prepare(
        `
      SELECT allow_public_board_read, require_moderation, support_contact_text, support_hours_text, session_timeout_minutes
      FROM tenant_settings
      WHERE tenant_id = ?
    `
      )
      .get(tenantId) as TenantSettingsRow | undefined;
  },

  updateSettings(
    tenantId: string,
    params: {
      allowPublicBoardRead: number;
      requireModeration: number;
      supportContactText: string;
      supportHoursText: string;
      sessionTimeoutMinutes: number;
      updatedAt: string;
    }
  ): void {
    db.prepare(
      `
      UPDATE tenant_settings
      SET allow_public_board_read = ?,
          require_moderation = ?,
          support_contact_text = ?,
          support_hours_text = ?,
          session_timeout_minutes = ?,
          updated_at = ?
      WHERE tenant_id = ?
    `
    ).run(
      params.allowPublicBoardRead,
      params.requireModeration,
      params.supportContactText,
      params.supportHoursText,
      params.sessionTimeoutMinutes,
      params.updatedAt,
      tenantId
    );
  },

  listActiveCategories(tenantId: string): string[] {
    const rows = db
      .prepare('SELECT name FROM categories WHERE tenant_id = ? AND active = 1 ORDER BY id ASC')
      .all(tenantId) as { name: string }[];
    return rows.map((r) => r.name);
  },

  findActiveCategory(tenantId: string, name: string): { name: string } | undefined {
    return db
      .prepare('SELECT name FROM categories WHERE tenant_id = ? AND name = ? AND active = 1')
      .get(tenantId, name) as { name: string } | undefined;
  },
};
