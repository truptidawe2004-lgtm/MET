import { Router } from 'express';
import { db, formatIST, recordAuditEvent, TENANT_ID } from '../db/database.ts';
import { sanitizeText } from '../lib/security.ts';
import { attachOptionalAuth, requireAuth, type AuthedRequest } from '../middleware/auth.ts';

export const complaintsRouter = Router();

interface ComplaintRow {
  id: number;
  reference_code: string;
  category: string;
  location: string;
  summary: string;
  details: string;
  moderation_status: 'pending' | 'approved' | 'hidden';
  created_at: string;
  created_at_ms: number;
}

complaintsRouter.get('/', attachOptionalAuth, (req: AuthedRequest, res) => {
  const tenantId = req.tenantId || TENANT_ID;
  const settings = db.prepare(`
    SELECT allow_public_board_read
    FROM tenant_settings
    WHERE tenant_id = ?
  `).get(tenantId) as { allow_public_board_read: number } | undefined;

  const allowPublic = Boolean(settings?.allow_public_board_read ?? 1);
  if (!allowPublic && !req.authUser) {
    return res.status(401).json({
      error: 'Please sign in with your MET campus account to view permitted complaint records.',
      code: 'AUTH_REQUIRED',
    });
  }

  const category = sanitizeText(req.query.category);
  const search = sanitizeText(req.query.search).toLowerCase();
  const dateRange = sanitizeText(req.query.dateRange) || 'all';
  const page = Math.max(1, Number.parseInt(String(req.query.page || '1'), 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(String(req.query.limit || '20'), 10) || 20));

  const conditions: string[] = ['tenant_id = ?', "moderation_status = 'approved'"];
  const params: (string | number)[] = [tenantId];

  if (category && category !== 'all') {
    conditions.push('category = ?');
    params.push(category);
  }

  if (search) {
    conditions.push('(lower(summary) LIKE ? OR lower(details) LIKE ? OR lower(location) LIKE ? OR lower(reference_code) LIKE ?)');
    const pattern = `%${search}%`;
    params.push(pattern, pattern, pattern, pattern);
  }

  const now = Date.now();
  if (dateRange === 'today') {
    conditions.push('created_at_ms >= ?');
    params.push(now - 24 * 60 * 60 * 1000);
  } else if (dateRange === '7d') {
    conditions.push('created_at_ms >= ?');
    params.push(now - 7 * 24 * 60 * 60 * 1000);
  } else if (dateRange === '30d') {
    conditions.push('created_at_ms >= ?');
    params.push(now - 30 * 24 * 60 * 60 * 1000);
  }

  const whereClause = conditions.join(' AND ');

  const countRow = db.prepare(`SELECT COUNT(*) AS total FROM complaints WHERE ${whereClause}`).get(...params) as { total: number };
  const total = countRow?.total || 0;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const offset = (page - 1) * limit;

  // Never select creator_id or creator_role for public/community complaint board (data minimization)
  const rows = db.prepare(`
    SELECT id, reference_code, category, location, summary, details, moderation_status, created_at, created_at_ms
    FROM complaints
    WHERE ${whereClause}
    ORDER BY created_at_ms DESC, id DESC
    LIMIT ? OFFSET ?
  `).all(...params, limit, offset) as unknown as ComplaintRow[];

  const categories = db.prepare(`
    SELECT name FROM categories WHERE tenant_id = ? AND active = 1 ORDER BY id ASC
  `).all(tenantId) as { name: string }[];

  res.json({
    records: rows.map((r) => ({
      id: r.id,
      referenceCode: r.reference_code,
      category: r.category,
      location: r.location,
      summary: r.summary,
      details: r.details,
      createdAt: r.created_at,
      createdAtMs: r.created_at_ms,
    })),
    total,
    page,
    totalPages,
    categories: categories.map((c) => c.name),
    audienceScope: req.authUser ? `Campus Community (${req.authUser.role.replace('_', ' ')})` : 'Campus Community',
  });
});

complaintsRouter.get('/mine', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const rows = db.prepare(`
    SELECT id, reference_code, category, location, summary, details, moderation_status, created_at, created_at_ms
    FROM complaints
    WHERE tenant_id = ? AND creator_id = ?
    ORDER BY created_at_ms DESC, id DESC
  `).all(user.tenantId, user.id) as unknown as ComplaintRow[];

  res.json({
    records: rows.map((r) => ({
      id: r.id,
      referenceCode: r.reference_code,
      category: r.category,
      location: r.location,
      summary: r.summary,
      details: r.details,
      moderationStatus: r.moderation_status,
      createdAt: r.created_at,
      createdAtMs: r.created_at_ms,
    })),
  });
});

complaintsRouter.post('/', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const tenantId = user.tenantId;

  const category = sanitizeText(req.body?.category);
  const location = sanitizeText(req.body?.location);
  const summary = sanitizeText(req.body?.summary);
  const details = sanitizeText(req.body?.details);
  const submissionToken = sanitizeText(req.body?.submissionToken);

  if (!submissionToken || submissionToken.length < 8 || submissionToken.length > 120) {
    return res.status(400).json({ error: 'Invalid submission token. Please reload the form and try again.' });
  }

  // Idempotency guard: prevent duplicate submissions on repeated clicks or network retries (FR-CMP-04)
  const existingByToken = db.prepare(`
    SELECT id, reference_code, category, location, summary, details, moderation_status, created_at, created_at_ms
    FROM complaints
    WHERE tenant_id = ? AND submission_token = ?
  `).get(tenantId, submissionToken) as ComplaintRow | undefined;

  if (existingByToken) {
    return res.status(200).json({
      duplicatePrevented: true,
      record: {
        id: existingByToken.id,
        referenceCode: existingByToken.reference_code,
        category: existingByToken.category,
        location: existingByToken.location,
        summary: existingByToken.summary,
        details: existingByToken.details,
        moderationStatus: existingByToken.moderation_status,
        createdAt: existingByToken.created_at,
        createdAtMs: existingByToken.created_at_ms,
      },
    });
  }

  const validCategory = db.prepare(`
    SELECT name FROM categories WHERE tenant_id = ? AND name = ? AND active = 1
  `).get(tenantId, category) as { name: string } | undefined;

  const fieldErrors: Record<string, string> = {};
  if (!validCategory) fieldErrors.category = 'Select a complaint category.';
  if (location.length < 2 || location.length > 80) fieldErrors.location = 'Specify the campus building or zone (2–80 characters).';
  if (summary.length < 8 || summary.length > 120) fieldErrors.summary = 'Enter a short summary (8–120 characters).';
  if (details.length < 10 || details.length > 600) fieldErrors.details = 'Provide a brief description of the concern (10–600 characters).';

  if (Object.keys(fieldErrors).length > 0) {
    return res.status(400).json({ error: 'Please correct the highlighted fields.', fieldErrors });
  }

  const settings = db.prepare(`
    SELECT require_moderation FROM tenant_settings WHERE tenant_id = ?
  `).get(tenantId) as { require_moderation: number } | undefined;

  const initialStatus = settings?.require_moderation ? 'pending' : 'approved';
  const nowMs = Date.now();
  const createdAt = formatIST(nowMs);

  db.exec('BEGIN');
  try {
    const countRow = db.prepare('SELECT COUNT(*) AS cnt FROM complaints WHERE tenant_id = ?').get(tenantId) as { cnt: number };
    const nextNum = 143 + (countRow?.cnt || 0);
    const referenceCode = `CMP-2026-${String(nextNum).padStart(4, '0')}`;

    const insert = db.prepare(`
      INSERT INTO complaints (
        tenant_id, reference_code, creator_id, creator_role, category,
        location, summary, details, moderation_status, visibility_scope,
        submission_token, created_at, created_at_ms
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'campus_community', ?, ?, ?)
    `).run(
      tenantId,
      referenceCode,
      user.id,
      user.role,
      validCategory!.name,
      location,
      summary,
      details,
      initialStatus,
      submissionToken,
      createdAt,
      nowMs
    );

    const newId = Number(insert.lastInsertRowid);

    recordAuditEvent({
      tenantId,
      actorId: user.id,
      actorCampusId: user.campusId,
      actorRole: user.role,
      actionType: 'COMPLAINT_SUBMITTED',
      targetType: 'complaint',
      targetId: referenceCode,
      summary: `Submitted complaint under ${validCategory!.name}`,
      details: initialStatus === 'pending' ? 'Queued for moderation review' : 'Published per campus visibility policy',
      correlationId: req.correlationId,
    });

    db.exec('COMMIT');

    return res.status(201).json({
      duplicatePrevented: false,
      record: {
        id: newId,
        referenceCode,
        category: validCategory!.name,
        location,
        summary,
        details,
        moderationStatus: initialStatus,
        createdAt,
        createdAtMs: nowMs,
      },
    });
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
});
