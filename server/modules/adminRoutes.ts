import { Router } from 'express';
import { db, formatIST, recordAuditEvent, type ModerationStatus, type UserRole, type UserStatus } from '../db/database.ts';
import { sanitizeText } from '../lib/security.ts';
import { requireAdmin, requireAuth, type AuthedRequest } from '../middleware/auth.ts';

export const adminRouter = Router();

adminRouter.use(requireAuth, requireAdmin);

adminRouter.get('/overview', (req: AuthedRequest, res) => {
  const tenantId = req.authUser!.tenantId;
  const dayAgoMs = Date.now() - 24 * 60 * 60 * 1000;

  const pendingRow = db.prepare(`
    SELECT COUNT(*) AS cnt FROM complaints WHERE tenant_id = ? AND moderation_status = 'pending'
  `).get(tenantId) as { cnt: number };

  const activeUsersRow = db.prepare(`
    SELECT COUNT(*) AS cnt FROM users WHERE tenant_id = ? AND status = 'active'
  `).get(tenantId) as { cnt: number };

  const audit24hRow = db.prepare(`
    SELECT COUNT(*) AS cnt FROM audit_events WHERE tenant_id = ? AND created_at_ms >= ?
  `).get(tenantId, dayAgoMs) as { cnt: number };

  const complaints = db.prepare(`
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
  `).all(tenantId) as unknown as {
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
  }[];

  const users = db.prepare(`
    SELECT id, campus_id, email, role, status, created_at,
           CASE WHEN password_hash IS NOT NULL THEN 1 ELSE 0 END AS is_activated
    FROM users
    WHERE tenant_id = ?
    ORDER BY id ASC
  `).all(tenantId) as unknown as {
    id: number;
    campus_id: string;
    email: string | null;
    role: UserRole;
    status: UserStatus;
    created_at: string;
    is_activated: number;
  }[];

  const auditEvents = db.prepare(`
    SELECT id, actor_campus_id, actor_role, action_type, target_type, target_id, summary, details, correlation_id, created_at
    FROM audit_events
    WHERE tenant_id = ?
    ORDER BY created_at_ms DESC, id DESC
    LIMIT 100
  `).all(tenantId) as unknown as {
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
  }[];

  const settings = db.prepare(`
    SELECT allow_public_board_read, require_moderation, support_contact_text, support_hours_text, session_timeout_minutes
    FROM tenant_settings
    WHERE tenant_id = ?
  `).get(tenantId) as {
    allow_public_board_read: number;
    require_moderation: number;
    support_contact_text: string;
    support_hours_text: string;
    session_timeout_minutes: number;
  };

  res.json({
    metrics: {
      pendingModeration: pendingRow?.cnt || 0,
      activeAccounts: activeUsersRow?.cnt || 0,
      auditEvents24h: audit24hRow?.cnt || 0,
    },
    complaints: complaints.map((c) => ({
      id: c.id,
      referenceCode: c.reference_code,
      category: c.category,
      location: c.location,
      summary: c.summary,
      details: c.details,
      moderationStatus: c.moderation_status,
      creatorRole: c.creator_role,
      creatorCampusId: c.creator_campus_id,
      createdAt: c.created_at,
      createdAtMs: c.created_at_ms,
    })),
    users: users.map((u) => ({
      id: u.id,
      campusId: u.campus_id,
      email: u.email,
      role: u.role,
      status: u.status,
      createdAt: u.created_at,
      isActivated: Boolean(u.is_activated),
    })),
    auditEvents: auditEvents.map((a) => ({
      id: a.id,
      actorCampusId: a.actor_campus_id,
      actorRole: a.actor_role,
      actionType: a.action_type,
      targetType: a.target_type,
      targetId: a.target_id,
      summary: a.summary,
      details: a.details,
      correlationId: a.correlation_id,
      createdAt: a.created_at,
    })),
    settings: {
      allowPublicBoardRead: Boolean(settings?.allow_public_board_read ?? 1),
      requireModeration: Boolean(settings?.require_moderation ?? 0),
      supportContactText: settings?.support_contact_text || '',
      supportHoursText: settings?.support_hours_text || '',
      sessionTimeoutMinutes: settings?.session_timeout_minutes || 30,
    },
  });
});

adminRouter.post('/complaints/:id/moderate', (req: AuthedRequest, res) => {
  const admin = req.authUser!;
  const complaintId = Number.parseInt(String(req.params.id), 10);
  const decision = sanitizeText(req.body?.decision) as ModerationStatus;
  const reason = sanitizeText(req.body?.reason).slice(0, 200);

  if (!Number.isFinite(complaintId) || !['approved', 'hidden', 'pending'].includes(decision)) {
    return res.status(400).json({ error: 'Invalid moderation decision.' });
  }

  const target = db.prepare(`
    SELECT id, reference_code, moderation_status FROM complaints WHERE id = ? AND tenant_id = ?
  `).get(complaintId, admin.tenantId) as { id: number; reference_code: string; moderation_status: ModerationStatus } | undefined;

  if (!target) {
    return res.status(404).json({ error: 'Complaint record not found.' });
  }

  const nowStr = formatIST(Date.now());
  db.exec('BEGIN');
  try {
    db.prepare(`
      UPDATE complaints SET moderation_status = ? WHERE id = ? AND tenant_id = ?
    `).run(decision, complaintId, admin.tenantId);

    db.prepare(`
      INSERT INTO moderation_records (tenant_id, complaint_id, reviewer_id, decision, reason, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(admin.tenantId, complaintId, admin.id, decision, reason || null, nowStr);

    const actionSummary =
      decision === 'approved'
        ? 'Approved complaint visibility'
        : decision === 'hidden'
          ? 'Hidden complaint by policy'
          : 'Returned complaint to review';

    recordAuditEvent({
      tenantId: admin.tenantId,
      actorId: admin.id,
      actorCampusId: admin.campusId,
      actorRole: admin.role,
      actionType: decision === 'approved' ? 'COMPLAINT_APPROVED' : decision === 'hidden' ? 'COMPLAINT_HIDDEN' : 'COMPLAINT_PENDING',
      targetType: 'complaint',
      targetId: target.reference_code,
      summary: actionSummary,
      details: reason || `Changed from ${target.moderation_status} to ${decision}`,
      correlationId: req.correlationId,
    });

    db.exec('COMMIT');
    res.json({ ok: true, id: complaintId, moderationStatus: decision });
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
});

adminRouter.post('/users', (req: AuthedRequest, res) => {
  const admin = req.authUser!;
  const campusId = sanitizeText(req.body?.campusId).toLowerCase();
  const role = sanitizeText(req.body?.role) as UserRole;
  const email = sanitizeText(req.body?.email) || `${campusId}@met-nashik.edu.in`;

  if (!campusId || campusId.length < 3 || campusId.length > 64 || !/^[a-z0-9._@-]+$/.test(campusId)) {
    return res.status(400).json({ error: 'Enter a valid Campus ID (3–64 characters).' });
  }
  if (!['student', 'staff', 'security_guard', 'admin'].includes(role)) {
    return res.status(400).json({ error: 'Invalid role selected.' });
  }

  const existing = db.prepare(`
    SELECT id FROM users WHERE tenant_id = ? AND lower(campus_id) = ?
  `).get(admin.tenantId, campusId);

  if (existing) {
    return res.status(409).json({ error: 'A campus account with that ID already exists.' });
  }

  const createdAt = formatIST(Date.now());
  const insert = db.prepare(`
    INSERT INTO users (tenant_id, campus_id, email, role, status, password_hash, password_salt, created_at)
    VALUES (?, ?, ?, ?, 'active', NULL, NULL, ?)
  `).run(admin.tenantId, campusId, email, role, createdAt);

  recordAuditEvent({
    tenantId: admin.tenantId,
    actorId: admin.id,
    actorCampusId: admin.campusId,
    actorRole: admin.role,
    actionType: 'USER_CREATED',
    targetType: 'user',
    targetId: campusId,
    summary: `Provisioned ${role} campus account`,
    correlationId: req.correlationId,
  });

  res.status(201).json({
    user: {
      id: Number(insert.lastInsertRowid),
      campusId,
      email,
      role,
      status: 'active',
      createdAt,
      isActivated: false,
    },
  });
});

adminRouter.patch('/users/:id', (req: AuthedRequest, res) => {
  const admin = req.authUser!;
  const userId = Number.parseInt(String(req.params.id), 10);
  const newStatus = req.body?.status ? (sanitizeText(req.body.status) as UserStatus) : undefined;
  const newRole = req.body?.role ? (sanitizeText(req.body.role) as UserRole) : undefined;

  if (!Number.isFinite(userId)) {
    return res.status(400).json({ error: 'Invalid user ID.' });
  }

  const target = db.prepare(`
    SELECT id, campus_id, role, status FROM users WHERE id = ? AND tenant_id = ?
  `).get(userId, admin.tenantId) as { id: number; campus_id: string; role: UserRole; status: UserStatus } | undefined;

  if (!target) {
    return res.status(404).json({ error: 'User account not found.' });
  }

  if (target.id === admin.id && (newStatus === 'disabled' || (newRole && newRole !== 'admin'))) {
    return res.status(400).json({ error: 'You cannot disable or demote your own active administrator session.' });
  }

  if (newStatus && !['active', 'disabled'].includes(newStatus)) {
    return res.status(400).json({ error: 'Invalid account status.' });
  }
  if (newRole && !['student', 'staff', 'security_guard', 'admin'].includes(newRole)) {
    return res.status(400).json({ error: 'Invalid role.' });
  }

  const finalStatus = newStatus ?? target.status;
  const finalRole = newRole ?? target.role;

  db.exec('BEGIN');
  try {
    db.prepare(`
      UPDATE users SET status = ?, role = ? WHERE id = ? AND tenant_id = ?
    `).run(finalStatus, finalRole, userId, admin.tenantId);

    if (finalStatus === 'disabled') {
      db.prepare('DELETE FROM sessions WHERE user_id = ? AND tenant_id = ?').run(userId, admin.tenantId);
    }

    if (newStatus && newStatus !== target.status) {
      recordAuditEvent({
        tenantId: admin.tenantId,
        actorId: admin.id,
        actorCampusId: admin.campusId,
        actorRole: admin.role,
        actionType: newStatus === 'disabled' ? 'USER_DISABLED' : 'USER_ENABLED',
        targetType: 'user',
        targetId: target.campus_id,
        summary: newStatus === 'disabled' ? 'Disabled account access' : 'Enabled account access',
        details: `${target.status} -> ${finalStatus}`,
        correlationId: req.correlationId,
      });
    }

    if (newRole && newRole !== target.role) {
      recordAuditEvent({
        tenantId: admin.tenantId,
        actorId: admin.id,
        actorCampusId: admin.campusId,
        actorRole: admin.role,
        actionType: 'ROLE_UPDATED',
        targetType: 'user',
        targetId: target.campus_id,
        summary: 'Updated campus role assignment',
        details: `${target.role} -> ${finalRole}`,
        correlationId: req.correlationId,
      });
    }

    db.exec('COMMIT');
    res.json({ ok: true, id: userId, status: finalStatus, role: finalRole });
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
});

adminRouter.patch('/settings', (req: AuthedRequest, res) => {
  const admin = req.authUser!;
  const current = db.prepare(`
    SELECT allow_public_board_read, require_moderation, support_contact_text, support_hours_text, session_timeout_minutes
    FROM tenant_settings WHERE tenant_id = ?
  `).get(admin.tenantId) as {
    allow_public_board_read: number;
    require_moderation: number;
    support_contact_text: string;
    support_hours_text: string;
    session_timeout_minutes: number;
  };

  const allowPublic = typeof req.body?.allowPublicBoardRead === 'boolean'
    ? (req.body.allowPublicBoardRead ? 1 : 0)
    : current.allow_public_board_read;

  const requireMod = typeof req.body?.requireModeration === 'boolean'
    ? (req.body.requireModeration ? 1 : 0)
    : current.require_moderation;

  const supportContact = typeof req.body?.supportContactText === 'string'
    ? sanitizeText(req.body.supportContactText).slice(0, 200)
    : current.support_contact_text;

  const supportHours = typeof req.body?.supportHoursText === 'string'
    ? sanitizeText(req.body.supportHoursText).slice(0, 120)
    : current.support_hours_text;

  const timeoutMin = typeof req.body?.sessionTimeoutMinutes === 'number'
    ? Math.min(120, Math.max(5, Math.round(req.body.sessionTimeoutMinutes)))
    : current.session_timeout_minutes;

  const updatedAt = formatIST(Date.now());
  db.prepare(`
    UPDATE tenant_settings
    SET allow_public_board_read = ?, require_moderation = ?, support_contact_text = ?, support_hours_text = ?, session_timeout_minutes = ?, updated_at = ?
    WHERE tenant_id = ?
  `).run(allowPublic, requireMod, supportContact, supportHours, timeoutMin, updatedAt, admin.tenantId);

  recordAuditEvent({
    tenantId: admin.tenantId,
    actorId: admin.id,
    actorCampusId: admin.campusId,
    actorRole: admin.role,
    actionType: 'SETTINGS_UPDATED',
    targetType: 'tenant_settings',
    targetId: admin.tenantId,
    summary: 'Updated campus visibility and portal policy',
    details: `publicBoard=${Boolean(allowPublic)}, requireModeration=${Boolean(requireMod)}, timeout=${timeoutMin}m`,
    correlationId: req.correlationId,
  });

  res.json({
    settings: {
      allowPublicBoardRead: Boolean(allowPublic),
      requireModeration: Boolean(requireMod),
      supportContactText: supportContact,
      supportHoursText: supportHours,
      sessionTimeoutMinutes: timeoutMin,
    },
  });
});
