import { Router } from 'express';
import { db, formatIST, recordAuditEvent, TENANT_ID, type UserRole, type UserStatus } from '../db/database.ts';
import {
  checkRateLimit,
  generateOpaqueToken,
  hashPassword,
  sanitizeText,
  sha256Hex,
  verifyPasscodeConstantTime,
  verifyPassword,
} from '../lib/security.ts';
import { requireAuth, type AuthedRequest } from '../middleware/auth.ts';

export const authRouter = Router();

interface UserRow {
  id: number;
  tenant_id: string;
  campus_id: string;
  email: string | null;
  role: UserRole;
  status: UserStatus;
  password_hash: string | null;
  password_salt: string | null;
}

function issueSession(userId: number, tenantId: string, role: UserRole): string {
  const rawToken = generateOpaqueToken();
  const tokenHash = sha256Hex(rawToken);
  const now = Date.now();
  // Security guards have shorter 4-hour max shift lifetime; standard 12-hour max lifetime
  const maxLifetimeMs = role === 'security_guard' ? 4 * 60 * 60 * 1000 : 12 * 60 * 60 * 1000;
  db.prepare(`
    INSERT INTO sessions (token_hash, user_id, tenant_id, created_at, last_activity_at, expires_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(tokenHash, userId, tenantId, now, now, now + maxLifetimeMs);
  return rawToken;
}

function getTenantSettings(tenantId: string) {
  return db.prepare(`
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
}

authRouter.get('/bootstrap-status', (req: AuthedRequest, res) => {
  const tenantId = req.tenantId || TENANT_ID;
  const envAdminPasscode = (process.env.ADMIN_PASSCODE || '').trim();
  const adminRow = db.prepare(`
    SELECT id, campus_id, password_hash
    FROM users
    WHERE tenant_id = ? AND role = 'admin'
    ORDER BY id ASC
    LIMIT 1
  `).get(tenantId) as { id: number; campus_id: string; password_hash: string | null } | undefined;

  const needsAdminSetup = !envAdminPasscode && (!adminRow || !adminRow.password_hash);
  const settings = getTenantSettings(tenantId);

  const unclaimedSamples = db.prepare(`
    SELECT campus_id, role
    FROM users
    WHERE tenant_id = ? AND status = 'active' AND role != 'admin' AND password_hash IS NULL
    ORDER BY id ASC
  `).all(tenantId) as { campus_id: string; role: UserRole }[];

  res.json({
    tenantId,
    tenantName: 'MET Institute of Management, Nashik',
    needsAdminSetup,
    adminCampusId: adminRow?.campus_id || 'admin.met01',
    unclaimedCampusAccounts: unclaimedSamples.map((u) => ({ campusId: u.campus_id, role: u.role })),
    portalConfig: {
      allowPublicBoardRead: Boolean(settings?.allow_public_board_read ?? 1),
      requireModeration: Boolean(settings?.require_moderation ?? 0),
      supportContactText: settings?.support_contact_text || '',
      supportHoursText: settings?.support_hours_text || '',
      sessionTimeoutMinutes: settings?.session_timeout_minutes || 30,
    },
  });
});

authRouter.post('/setup-admin', (req: AuthedRequest, res) => {
  const tenantId = req.tenantId || TENANT_ID;
  const envAdminPasscode = (process.env.ADMIN_PASSCODE || '').trim();
  if (envAdminPasscode) {
    return res.status(409).json({
      error: 'Administrator passcode is managed by environment configuration.',
    });
  }

  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const campusIdInput = sanitizeText(req.body?.campusId) || 'admin.met01';

  if (password.length < 8 || password.length > 128) {
    return res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
  }

  const existingAdmin = db.prepare(`
    SELECT id, campus_id, password_hash, email, role, status
    FROM users
    WHERE tenant_id = ? AND role = 'admin'
    ORDER BY id ASC
    LIMIT 1
  `).get(tenantId) as UserRow | undefined;

  if (existingAdmin && existingAdmin.password_hash) {
    return res.status(409).json({
      error: 'Initial administrator setup has already been completed.',
    });
  }

  const { hash, salt } = hashPassword(password);
  let adminId: number;
  let adminCampusId: string;

  if (existingAdmin) {
    db.prepare(`
      UPDATE users SET password_hash = ?, password_salt = ?, status = 'active'
      WHERE id = ? AND tenant_id = ? AND password_hash IS NULL
    `).run(hash, salt, existingAdmin.id, tenantId);
    adminId = existingAdmin.id;
    adminCampusId = existingAdmin.campus_id;
  } else {
    const result = db.prepare(`
      INSERT INTO users (tenant_id, campus_id, email, role, status, password_hash, password_salt, created_at)
      VALUES (?, ?, ?, 'admin', 'active', ?, ?, ?)
    `).run(tenantId, campusIdInput, `${campusIdInput}@met-nashik.edu.in`, hash, salt, new Date().toISOString());
    adminId = Number(result.lastInsertRowid);
    adminCampusId = campusIdInput;
  }

  const token = issueSession(adminId, tenantId, 'admin');
  recordAuditEvent({
    tenantId,
    actorId: adminId,
    actorCampusId: adminCampusId,
    actorRole: 'admin',
    actionType: 'ADMIN_CLAIMED',
    targetType: 'user',
    targetId: adminCampusId,
    summary: 'Completed initial administrator account setup',
    correlationId: req.correlationId,
  });

  res.status(201).json({
    token,
    user: {
      id: adminId,
      tenantId,
      campusId: adminCampusId,
      email: `${adminCampusId}@met-nashik.edu.in`,
      role: 'admin',
      status: 'active',
    },
  });
});

authRouter.post('/register', (req: AuthedRequest, res) => {
  const tenantId = req.tenantId || TENANT_ID;
  const ip = req.ip || 'unknown';
  const rate = checkRateLimit(`register:${ip}`, 15, 10 * 60 * 1000);
  if (!rate.allowed) {
    return res.status(429).json({ error: 'Too many requests. Please wait a few minutes and try again.' });
  }

  const campusId = sanitizeText(req.body?.campusId).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const requestedRole = sanitizeText(req.body?.role) as UserRole;

  if (!campusId || campusId.length < 3 || campusId.length > 64 || !/^[a-z0-9._@-]+$/.test(campusId)) {
    return res.status(400).json({ error: 'Enter a valid Campus ID (3–64 characters: letters, numbers, ., _, -, @).' });
  }

  if (password.length < 8 || password.length > 128) {
    return res.status(400).json({ error: 'Choose a password between 8 and 128 characters.' });
  }

  // Self-registration strictly prohibits granting admin role (PRD §15)
  const allowedSelfRoles: UserRole[] = ['student', 'staff', 'security_guard'];
  if (!allowedSelfRoles.includes(requestedRole)) {
    return res.status(400).json({ error: 'Select a valid campus role (Student, Staff, or Security Guard).' });
  }

  const existing = db.prepare(`
    SELECT id, campus_id, email, role, status, password_hash
    FROM users
    WHERE tenant_id = ? AND lower(campus_id) = ?
  `).get(tenantId, campusId) as UserRow | undefined;

  if (existing) {
    if (existing.role === 'admin' || existing.password_hash) {
      return res.status(409).json({
        error: 'This Campus ID is already registered. Please sign in with your password.',
      });
    }
    if (existing.status !== 'active') {
      return res.status(403).json({
        error: 'This Campus ID is currently disabled. Contact the portal administrator.',
      });
    }
    const { hash, salt } = hashPassword(password);
    db.prepare(`
      UPDATE users SET password_hash = ?, password_salt = ?
      WHERE id = ? AND tenant_id = ? AND password_hash IS NULL
    `).run(hash, salt, existing.id, tenantId);

    const token = issueSession(existing.id, tenantId, existing.role);
    recordAuditEvent({
      tenantId,
      actorId: existing.id,
      actorCampusId: existing.campus_id,
      actorRole: existing.role,
      actionType: 'ACCOUNT_ACTIVATED',
      targetType: 'user',
      targetId: existing.campus_id,
      summary: 'Activated campus member credentials',
      correlationId: req.correlationId,
    });

    return res.status(200).json({
      token,
      user: {
        id: existing.id,
        tenantId,
        campusId: existing.campus_id,
        email: existing.email,
        role: existing.role,
        status: existing.status,
      },
    });
  }

  const { hash, salt } = hashPassword(password);
  const email = campusId.includes('@') ? campusId : `${campusId}@met-nashik.edu.in`;
  const createdAt = formatIST(Date.now());
  const insert = db.prepare(`
    INSERT INTO users (tenant_id, campus_id, email, role, status, password_hash, password_salt, created_at)
    VALUES (?, ?, ?, ?, 'active', ?, ?, ?)
  `).run(tenantId, campusId, email, requestedRole, hash, salt, createdAt);

  const userId = Number(insert.lastInsertRowid);
  const token = issueSession(userId, tenantId, requestedRole);

  recordAuditEvent({
    tenantId,
    actorId: userId,
    actorCampusId: campusId,
    actorRole: requestedRole,
    actionType: 'ACCOUNT_REGISTERED',
    targetType: 'user',
    targetId: campusId,
    summary: `Registered ${requestedRole} campus account`,
    correlationId: req.correlationId,
  });

  return res.status(201).json({
    token,
    user: {
      id: userId,
      tenantId,
      campusId,
      email,
      role: requestedRole,
      status: 'active',
    },
  });
});

authRouter.post('/login', (req: AuthedRequest, res) => {
  const tenantId = req.tenantId || TENANT_ID;
  const identifier = sanitizeText(req.body?.campusId).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const ip = req.ip || 'unknown';

  const rate = checkRateLimit(`login:${ip}:${identifier || 'blank'}`, 10, 10 * 60 * 1000);
  if (!rate.allowed) {
    return res.status(429).json({
      error: 'Too many sign-in attempts. Please wait a few minutes before trying again.',
    });
  }

  const genericError = 'Unable to sign in with those credentials. Check your campus ID and password and try again.';

  if (!identifier || !password) {
    return res.status(401).json({ error: genericError });
  }

  const user = db.prepare(`
    SELECT id, tenant_id, campus_id, email, role, status, password_hash, password_salt
    FROM users
    WHERE tenant_id = ? AND (lower(campus_id) = ? OR lower(email) = ?)
    LIMIT 1
  `).get(tenantId, identifier, identifier) as UserRow | undefined;

  if (!user) {
    recordAuditEvent({
      tenantId,
      actorId: null,
      actorCampusId: 'unknown',
      actorRole: 'visitor',
      actionType: 'LOGIN_FAILURE',
      targetType: 'auth',
      targetId: identifier.slice(0, 48),
      summary: 'Failed sign-in attempt',
      correlationId: req.correlationId,
    });
    return res.status(401).json({ error: genericError });
  }

  if (user.status !== 'active') {
    recordAuditEvent({
      tenantId,
      actorId: user.id,
      actorCampusId: user.campus_id,
      actorRole: user.role,
      actionType: 'LOGIN_FAILURE',
      targetType: 'user',
      targetId: user.campus_id,
      summary: 'Sign-in rejected for disabled account',
      correlationId: req.correlationId,
    });
    return res.status(401).json({ error: genericError });
  }

  // Env ADMIN_PASSCODE overrides any stored hash for admin accounts (securecoder-persona)
  const envAdminPasscode = (process.env.ADMIN_PASSCODE || '').trim();
  let passwordValid = false;

  if (user.role === 'admin' && envAdminPasscode) {
    passwordValid = verifyPasscodeConstantTime(password, envAdminPasscode);
  } else if (user.password_hash && user.password_salt) {
    passwordValid = verifyPassword(password, user.password_hash, user.password_salt);
  }

  if (!passwordValid) {
    recordAuditEvent({
      tenantId,
      actorId: user.id,
      actorCampusId: user.campus_id,
      actorRole: user.role,
      actionType: 'LOGIN_FAILURE',
      targetType: 'user',
      targetId: user.campus_id,
      summary: 'Failed sign-in attempt (invalid credentials)',
      correlationId: req.correlationId,
    });
    return res.status(401).json({ error: genericError });
  }

  const token = issueSession(user.id, tenantId, user.role);

  recordAuditEvent({
    tenantId,
    actorId: user.id,
    actorCampusId: user.campus_id,
    actorRole: user.role,
    actionType: 'LOGIN_SUCCESS',
    targetType: 'user',
    targetId: user.campus_id,
    summary: 'Signed in to campus portal',
    correlationId: req.correlationId,
  });

  res.json({
    token,
    user: {
      id: user.id,
      tenantId: user.tenant_id,
      campusId: user.campus_id,
      email: user.email,
      role: user.role,
      status: user.status,
    },
  });
});

authRouter.post('/recover', (req: AuthedRequest, res) => {
  const tenantId = req.tenantId || TENANT_ID;
  const identifier = sanitizeText(req.body?.campusId).toLowerCase();
  const ip = req.ip || 'unknown';

  const rate = checkRateLimit(`recover:${ip}`, 5, 15 * 60 * 1000);
  if (!rate.allowed) {
    return res.status(429).json({
      error: 'Too many recovery requests. Please wait before trying again.',
    });
  }

  if (identifier) {
    const user = db.prepare(`
      SELECT id, campus_id, role
      FROM users
      WHERE tenant_id = ? AND (lower(campus_id) = ? OR lower(email) = ?) AND status = 'active'
    `).get(tenantId, identifier, identifier) as { id: number; campus_id: string; role: UserRole } | undefined;

    if (user) {
      const tokenHash = sha256Hex(generateOpaqueToken());
      const expiresAt = Date.now() + 15 * 60 * 1000;
      db.prepare(`
        INSERT INTO recovery_tokens (token_hash, tenant_id, user_id, expires_at, used)
        VALUES (?, ?, ?, ?, 0)
      `).run(tokenHash, tenantId, user.id, expiresAt);

      recordAuditEvent({
        tenantId,
        actorId: user.id,
        actorCampusId: user.campus_id,
        actorRole: user.role,
        actionType: 'RECOVERY_REQUESTED',
        targetType: 'user',
        targetId: user.campus_id,
        summary: 'Time-limited account recovery initiated',
        correlationId: req.correlationId,
      });
    }
  }

  // Always return identical neutral response regardless of whether account exists (FR-AUTH-04)
  res.json({
    message: 'If your campus ID is registered, a time-limited recovery link will be sent through your institutional account channel.',
  });
});

authRouter.get('/me', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const settings = getTenantSettings(user.tenantId);
  res.json({
    user,
    sessionTimeoutMinutes:
      user.role === 'security_guard'
        ? Math.min(settings?.session_timeout_minutes || 30, 15)
        : settings?.session_timeout_minutes || 30,
  });
});

authRouter.post('/logout', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  if (req.sessionTokenHash) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(req.sessionTokenHash);
  }
  recordAuditEvent({
    tenantId: user.tenantId,
    actorId: user.id,
    actorCampusId: user.campusId,
    actorRole: user.role,
    actionType: 'LOGOUT',
    targetType: 'user',
    targetId: user.campusId,
    summary: 'Signed out of campus portal',
    correlationId: req.correlationId,
  });
  res.json({ ok: true });
});
