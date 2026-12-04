import type { ModerationStatus, UserRole, UserStatus } from '../db/database.ts';
import { AppError } from '../lib/errors.ts';
import { sanitizeText } from '../lib/security.ts';

const CAMPUS_ID_REGEX = /^[a-z0-9._@-]+$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VALID_ROLES: ReadonlyArray<UserRole> = ['student', 'staff', 'security_guard', 'admin'];
const VALID_STATUSES: ReadonlyArray<UserStatus> = ['active', 'disabled'];
const VALID_DECISIONS: ReadonlyArray<ModerationStatus> = ['pending', 'approved', 'hidden'];

export function validatePositiveId(rawId: unknown, label = 'ID'): number {
  const str = String(rawId ?? '').trim();
  if (!/^\d+$/.test(str)) {
    throw new AppError(400, 'VALIDATION_ERROR', `Invalid ${label}.`);
  }
  const num = Number.parseInt(str, 10);
  if (!Number.isSafeInteger(num) || num <= 0) {
    throw new AppError(400, 'VALIDATION_ERROR', `Invalid ${label}.`);
  }
  return num;
}

export function validateModerationInput(body: unknown): {
  decision: ModerationStatus;
  reason: string;
} {
  const payload = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const decision = sanitizeText(payload.decision) as ModerationStatus;
  const reason = sanitizeText(payload.reason).slice(0, 200);

  if (!VALID_DECISIONS.includes(decision)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid moderation decision.');
  }

  return { decision, reason };
}

export function validateCreateUserInput(body: unknown): {
  campusId: string;
  role: UserRole;
  email: string;
} {
  const payload = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const campusId = sanitizeText(payload.campusId).toLowerCase();
  const role = sanitizeText(payload.role) as UserRole;
  const rawEmail = sanitizeText(payload.email);

  if (!campusId || campusId.length < 3 || campusId.length > 64 || !CAMPUS_ID_REGEX.test(campusId)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Enter a valid Campus ID (3–64 characters).');
  }
  if (!VALID_ROLES.includes(role)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid role selected.');
  }
  if (rawEmail && (rawEmail.length > 128 || !EMAIL_REGEX.test(rawEmail))) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Enter a valid email address.');
  }

  const email = rawEmail || (campusId.includes('@') ? campusId : `${campusId}@met-nashik.edu.in`);
  return { campusId, role, email };
}

export function validateUpdateUserInput(body: unknown): {
  status?: UserStatus;
  role?: UserRole;
} {
  const payload = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const status = payload.status !== undefined ? (sanitizeText(payload.status) as UserStatus) : undefined;
  const role = payload.role !== undefined ? (sanitizeText(payload.role) as UserRole) : undefined;

  if (status === undefined && role === undefined) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Provide at least one field to update (status or role).');
  }
  if (status !== undefined && !VALID_STATUSES.includes(status)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid account status.');
  }
  if (role !== undefined && !VALID_ROLES.includes(role)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid role.');
  }

  return { status, role };
}

export function validateUpdateSettingsInput(body: unknown): {
  allowPublicBoardRead?: boolean;
  requireModeration?: boolean;
  supportContactText?: string;
  supportHoursText?: string;
  sessionTimeoutMinutes?: number;
} {
  const payload = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;

  if (payload.allowPublicBoardRead !== undefined && typeof payload.allowPublicBoardRead !== 'boolean') {
    throw new AppError(400, 'VALIDATION_ERROR', 'allowPublicBoardRead must be a boolean.');
  }
  if (payload.requireModeration !== undefined && typeof payload.requireModeration !== 'boolean') {
    throw new AppError(400, 'VALIDATION_ERROR', 'requireModeration must be a boolean.');
  }
  if (payload.supportContactText !== undefined && typeof payload.supportContactText !== 'string') {
    throw new AppError(400, 'VALIDATION_ERROR', 'supportContactText must be a string.');
  }
  if (payload.supportHoursText !== undefined && typeof payload.supportHoursText !== 'string') {
    throw new AppError(400, 'VALIDATION_ERROR', 'supportHoursText must be a string.');
  }
  if (payload.sessionTimeoutMinutes !== undefined) {
    if (
      typeof payload.sessionTimeoutMinutes !== 'number' ||
      !Number.isFinite(payload.sessionTimeoutMinutes)
    ) {
      throw new AppError(400, 'VALIDATION_ERROR', 'sessionTimeoutMinutes must be a valid number.');
    }
  }

  return {
    allowPublicBoardRead: payload.allowPublicBoardRead as boolean | undefined,
    requireModeration: payload.requireModeration as boolean | undefined,
    supportContactText:
      payload.supportContactText !== undefined
        ? sanitizeText(payload.supportContactText).slice(0, 200)
        : undefined,
    supportHoursText:
      payload.supportHoursText !== undefined
        ? sanitizeText(payload.supportHoursText).slice(0, 120)
        : undefined,
    sessionTimeoutMinutes:
      payload.sessionTimeoutMinutes !== undefined
        ? Math.min(120, Math.max(5, Math.round(payload.sessionTimeoutMinutes as number)))
        : undefined,
  };
}
