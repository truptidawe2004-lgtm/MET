import type { UserRole } from '../db/database.ts';
import { AppError } from '../lib/errors.ts';
import { sanitizeText } from '../lib/security.ts';

const CAMPUS_ID_REGEX = /^[a-z0-9._@-]+$/;
const ALLOWED_SELF_ROLES: ReadonlyArray<Exclude<UserRole, 'admin'>> = [
  'student',
  'staff',
  'security_guard',
];

export function validateSetupAdminInput(body: unknown): { campusId: string; password: string } {
  const payload = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const rawCampusId = sanitizeText(payload.campusId).toLowerCase();
  const campusId = rawCampusId || 'admin.met01';
  const password = typeof payload.password === 'string' ? payload.password : '';

  if (campusId.length < 3 || campusId.length > 64 || !CAMPUS_ID_REGEX.test(campusId)) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Enter a valid Campus ID (3–64 characters: letters, numbers, ., _, -, @).'
    );
  }
  if (password.length < 8 || password.length > 128) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Password must be between 8 and 128 characters.');
  }

  return { campusId, password };
}

export function validateRegisterInput(body: unknown): {
  campusId: string;
  password: string;
  role: Exclude<UserRole, 'admin'>;
} {
  const payload = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const campusId = sanitizeText(payload.campusId).toLowerCase();
  const password = typeof payload.password === 'string' ? payload.password : '';
  const requestedRole = sanitizeText(payload.role) as Exclude<UserRole, 'admin'>;

  if (!campusId || campusId.length < 3 || campusId.length > 64 || !CAMPUS_ID_REGEX.test(campusId)) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Enter a valid Campus ID (3–64 characters: letters, numbers, ., _, -, @).'
    );
  }
  if (password.length < 8 || password.length > 128) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Choose a password between 8 and 128 characters.');
  }
  if (!ALLOWED_SELF_ROLES.includes(requestedRole)) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Select a valid campus role (Student, Staff, or Security Guard).'
    );
  }

  return { campusId, password, role: requestedRole };
}

export function validateLoginInput(body: unknown): { identifier: string; password: string } {
  const payload = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const identifier = sanitizeText(payload.campusId).toLowerCase().slice(0, 128);
  const password = typeof payload.password === 'string' ? payload.password : '';
  return { identifier, password };
}

export function validateRecoverInput(body: unknown): { identifier: string } {
  const payload = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const identifier = sanitizeText(payload.campusId).toLowerCase().slice(0, 128);
  return { identifier };
}

export function validateResetPasswordInput(body: unknown): { token: string; password: string } {
  const payload = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const token = sanitizeText(payload.token);
  const password = typeof payload.password === 'string' ? payload.password : '';

  if (!token || token.length < 16 || token.length > 128 || !/^[a-f0-9]+$/i.test(token)) {
    throw new AppError(400, 'INVALID_RECOVERY_TOKEN', 'Invalid or expired recovery token.');
  }
  if (password.length < 8 || password.length > 128) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Password must be between 8 and 128 characters.');
  }
  return { token, password };
}
