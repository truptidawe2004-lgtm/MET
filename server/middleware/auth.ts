import type { NextFunction, Request, Response } from 'express';
import { db, recordAuditEvent, TENANT_ID, type UserRole, type UserStatus } from '../db/database.ts';
import { formatErrorResponse } from '../lib/errors.ts';
import { generateCorrelationId, sha256Hex } from '../lib/security.ts';

export interface AuthUser {
  id: number;
  tenantId: string;
  campusId: string;
  email: string | null;
  role: UserRole;
  status: UserStatus;
}

export interface AuthedRequest extends Request {
  tenantId?: string;
  correlationId?: string;
  authUser?: AuthUser;
  sessionTokenHash?: string;
}

export function resolveTenantContext(req: AuthedRequest, res: Response, next: NextFunction) {
  // Always derive tenant from trusted server-side configuration / session, never client headers
  req.tenantId = TENANT_ID;
  req.correlationId = generateCorrelationId();
  res.setHeader('X-Correlation-Id', req.correlationId);
  next();
}

function loadSessionUser(
  token: string,
  tenantId: string
): { user: AuthUser; tokenHash: string } | { expired: boolean; disabled?: boolean } | null {
  const tokenHash = sha256Hex(token);
  const row = db
    .prepare(
      `
    SELECT
      s.token_hash,
      s.last_activity_at,
      s.expires_at,
      u.id AS user_id,
      u.tenant_id,
      u.campus_id,
      u.email,
      u.role,
      u.status,
      ts.session_timeout_minutes
    FROM sessions s
    JOIN users u ON u.id = s.user_id AND u.tenant_id = s.tenant_id
    JOIN tenant_settings ts ON ts.tenant_id = s.tenant_id
    WHERE s.token_hash = ? AND s.tenant_id = ?
  `
    )
    .get(tokenHash, tenantId) as
    | {
        token_hash: string;
        last_activity_at: number;
        expires_at: number;
        user_id: number;
        tenant_id: string;
        campus_id: string;
        email: string | null;
        role: UserRole;
        status: UserStatus;
        session_timeout_minutes: number;
      }
    | undefined;

  if (!row) return null;

  const now = Date.now();
  const inactivityLimitMs = Math.max(5, row.session_timeout_minutes || 30) * 60 * 1000;
  // Shared security guard duty terminals use a tighter 15-minute inactivity timeout
  const effectiveInactivityMs =
    row.role === 'security_guard' ? Math.min(inactivityLimitMs, 15 * 60 * 1000) : inactivityLimitMs;

  if (now > row.expires_at || now - row.last_activity_at > effectiveInactivityMs) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    return { expired: true };
  }

  if (row.status !== 'active') {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    return { expired: false, disabled: true };
  }

  db.prepare('UPDATE sessions SET last_activity_at = ? WHERE token_hash = ?').run(now, tokenHash);

  return {
    tokenHash,
    user: {
      id: row.user_id,
      tenantId: row.tenant_id,
      campusId: row.campus_id,
      email: row.email,
      role: row.role,
      status: row.status,
    },
  };
}

export function attachOptionalAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next();
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) return next();

  const tenantId = req.tenantId || TENANT_ID;
  const result = loadSessionUser(token, tenantId);
  if (result && 'user' in result) {
    req.authUser = result.user;
    req.sessionTokenHash = result.tokenHash;
  } else if (result && result.expired) {
    res.setHeader('X-Session-Expired', 'true');
  }
  next();
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res
      .status(401)
      .json(formatErrorResponse('Authentication required. Please sign in to continue.', 'AUTH_REQUIRED'));
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return res
      .status(401)
      .json(formatErrorResponse('Authentication required. Please sign in to continue.', 'AUTH_REQUIRED'));
  }

  const tenantId = req.tenantId || TENANT_ID;
  const result = loadSessionUser(token, tenantId);

  if (!result) {
    return res
      .status(401)
      .json(formatErrorResponse('Your session is invalid or has ended. Please sign in again.', 'SESSION_INVALID'));
  }

  if ('expired' in result && result.expired) {
    return res
      .status(401)
      .json(formatErrorResponse('Your session expired due to inactivity. Please sign in again.', 'SESSION_EXPIRED'));
  }

  if ('disabled' in result && result.disabled) {
    return res
      .status(403)
      .json(formatErrorResponse('Your account access is currently disabled by an administrator.', 'ACCOUNT_DISABLED'));
  }

  if ('user' in result) {
    req.authUser = result.user;
    req.sessionTokenHash = result.tokenHash;
    return next();
  }

  return res.status(401).json(formatErrorResponse('Authentication required.', 'AUTH_REQUIRED'));
}

export function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  const user = req.authUser;
  const tenantId = req.tenantId || TENANT_ID;

  if (!user) {
    return res.status(401).json(formatErrorResponse('Authentication required.', 'AUTH_REQUIRED'));
  }

  if (user.role !== 'admin') {
    recordAuditEvent({
      tenantId,
      actorId: user.id,
      actorCampusId: user.campusId,
      actorRole: user.role,
      actionType: 'ACCESS_DENIED',
      targetType: 'admin_route',
      targetId: req.originalUrl,
      summary: 'Blocked non-admin access attempt',
      details: `Role ${user.role} attempted to access administrative endpoint`,
      correlationId: req.correlationId,
    });
    return res
      .status(403)
      .json(
        formatErrorResponse(
          'Your current campus role does not have permission to view this section.',
          'FORBIDDEN'
        )
      );
  }

  next();
}
