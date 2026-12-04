import { db, type ModerationStatus, type UserRole } from '../db/database.ts';

export interface ComplaintRow {
  id: number;
  reference_code: string;
  creator_id: number;
  category: string;
  location: string;
  summary: string;
  details: string;
  moderation_status: ModerationStatus;
  created_at: string;
  created_at_ms: number;
}

export interface PublicComplaintRow {
  id: number;
  reference_code: string;
  category: string;
  location: string;
  summary: string;
  details: string;
  moderation_status: ModerationStatus;
  created_at: string;
  created_at_ms: number;
}

export interface AdminComplaintRow {
  id: number;
  reference_code: string;
  category: string;
  location: string;
  summary: string;
  details: string;
  moderation_status: ModerationStatus;
  creator_role: UserRole;
  created_at: string;
  created_at_ms: number;
  creator_campus_id: string;
}

export const complaintRepository = {
  findApprovedBoard(
    tenantId: string,
    filters: {
      category?: string;
      search?: string;
      minCreatedAtMs?: number;
      limit: number;
      offset: number;
    }
  ): { total: number; rows: PublicComplaintRow[] } {
    const conditions: string[] = ['tenant_id = ?', "moderation_status = 'approved'"];
    const params: (string | number)[] = [tenantId];

    if (filters.category && filters.category !== 'all') {
      conditions.push('category = ?');
      params.push(filters.category);
    }

    if (filters.search) {
      conditions.push(
        "(lower(summary) LIKE ? ESCAPE '\\' OR lower(details) LIKE ? ESCAPE '\\' OR lower(location) LIKE ? ESCAPE '\\' OR lower(reference_code) LIKE ? ESCAPE '\\')"
      );
      const escaped = filters.search.replace(/[\\%_]/g, (ch) => `\\${ch}`);
      const pattern = `%${escaped}%`;
      params.push(pattern, pattern, pattern, pattern);
    }

    if (typeof filters.minCreatedAtMs === 'number') {
      conditions.push('created_at_ms >= ?');
      params.push(filters.minCreatedAtMs);
    }

    const whereClause = conditions.join(' AND ');
    const countRow = db
      .prepare(`SELECT COUNT(*) AS total FROM complaints WHERE ${whereClause}`)
      .get(...params) as { total: number };
    const total = countRow?.total || 0;

    // Never select creator_id or creator_role for public/community complaint board (data minimization)
    const rows = db
      .prepare(
        `
      SELECT id, reference_code, category, location, summary, details, moderation_status, created_at, created_at_ms
      FROM complaints
      WHERE ${whereClause}
      ORDER BY created_at_ms DESC, id DESC
      LIMIT ? OFFSET ?
    `
      )
      .all(...params, filters.limit, filters.offset) as unknown as PublicComplaintRow[];

    return { total, rows };
  },

  findByCreator(tenantId: string, creatorId: number): PublicComplaintRow[] {
    return db
      .prepare(
        `
      SELECT id, reference_code, category, location, summary, details, moderation_status, created_at, created_at_ms
      FROM complaints
      WHERE tenant_id = ? AND creator_id = ?
      ORDER BY created_at_ms DESC, id DESC
    `
      )
      .all(tenantId, creatorId) as unknown as PublicComplaintRow[];
  },

  findBySubmissionToken(tenantId: string, submissionToken: string): ComplaintRow | undefined {
    return db
      .prepare(
        `
      SELECT id, reference_code, creator_id, category, location, summary, details, moderation_status, created_at, created_at_ms
      FROM complaints
      WHERE tenant_id = ? AND submission_token = ?
    `
      )
      .get(tenantId, submissionToken) as ComplaintRow | undefined;
  },

  getNextReferenceSequence(tenantId: string): number {
    const rows = db
      .prepare('SELECT reference_code FROM complaints WHERE tenant_id = ?')
      .all(tenantId) as Array<{ reference_code: string }>;

    let maxNum = 142;
    for (const row of rows) {
      const match = /^CMP-\d{4}-(\d+)$/.exec(row.reference_code);
      if (match) {
        const parsed = Number.parseInt(match[1], 10);
        if (Number.isFinite(parsed) && parsed > maxNum) {
          maxNum = parsed;
        }
      }
    }
    return maxNum + 1;
  },

  createComplaint(params: {
    tenantId: string;
    referenceCode: string;
    creatorId: number;
    creatorRole: UserRole;
    category: string;
    location: string;
    summary: string;
    details: string;
    moderationStatus: ModerationStatus;
    submissionToken: string;
    createdAt: string;
    createdAtMs: number;
  }): number {
    const insert = db
      .prepare(
        `
      INSERT INTO complaints (
        tenant_id, reference_code, creator_id, creator_role, category,
        location, summary, details, moderation_status, visibility_scope,
        submission_token, created_at, created_at_ms
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'campus_community', ?, ?, ?)
    `
      )
      .run(
        params.tenantId,
        params.referenceCode,
        params.creatorId,
        params.creatorRole,
        params.category,
        params.location,
        params.summary,
        params.details,
        params.moderationStatus,
        params.submissionToken,
        params.createdAt,
        params.createdAtMs
      );
    return Number(insert.lastInsertRowid);
  },

  countPending(tenantId: string): number {
    const row = db
      .prepare("SELECT COUNT(*) AS cnt FROM complaints WHERE tenant_id = ? AND moderation_status = 'pending'")
      .get(tenantId) as { cnt: number };
    return row?.cnt || 0;
  },

  listAllForAdmin(tenantId: string): AdminComplaintRow[] {
    return db
      .prepare(
        `
      SELECT c.id, c.reference_code, c.category, c.location, c.summary, c.details,
             c.moderation_status, c.creator_role, c.created_at, c.created_at_ms,
             u.campus_id AS creator_campus_id
      FROM complaints c
      JOIN users u ON u.id = c.creator_id
      WHERE c.tenant_id = ?
      ORDER BY
        CASE WHEN c.moderation_status = 'pending' THEN 0 WHEN c.moderation_status = 'approved' THEN 1 ELSE 2 END,
        c.created_at_ms DESC,
        c.id DESC
    `
      )
      .all(tenantId) as unknown as AdminComplaintRow[];
  },

  findById(
    tenantId: string,
    complaintId: number
  ): { id: number; reference_code: string; moderation_status: ModerationStatus } | undefined {
    return db
      .prepare('SELECT id, reference_code, moderation_status FROM complaints WHERE id = ? AND tenant_id = ?')
      .get(complaintId, tenantId) as
      | { id: number; reference_code: string; moderation_status: ModerationStatus }
      | undefined;
  },

  updateModerationStatus(tenantId: string, complaintId: number, decision: ModerationStatus): void {
    db.prepare('UPDATE complaints SET moderation_status = ? WHERE id = ? AND tenant_id = ?').run(
      decision,
      complaintId,
      tenantId
    );
  },

  insertModerationRecord(params: {
    tenantId: string;
    complaintId: number;
    reviewerId: number;
    decision: ModerationStatus;
    reason: string | null;
    createdAt: string;
  }): void {
    db.prepare(
      `
      INSERT INTO moderation_records (tenant_id, complaint_id, reviewer_id, decision, reason, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `
    ).run(params.tenantId, params.complaintId, params.reviewerId, params.decision, params.reason, params.createdAt);
  },
};
