import assert from 'node:assert/strict';
import test from 'node:test';
import { AppError } from '../../server/lib/errors.ts';
import {
  checkRateLimit,
  formatIST,
  hashPassword,
  resetRateLimits,
  sanitizeText,
  verifyPasscodeConstantTime,
  verifyPassword,
} from '../../server/lib/security.ts';
import {
  validateCreateUserInput,
  validateModerationInput,
  validatePositiveId,
  validateUpdateSettingsInput,
} from '../../server/validators/adminValidator.ts';
import {
  validateRegisterInput,
  validateSetupAdminInput,
} from '../../server/validators/authValidator.ts';
import {
  validateBoardQuery,
  validateComplaintFields,
  validateSubmissionToken,
} from '../../server/validators/complaintValidator.ts';

test('password hashing and verification roundtrip', () => {
  const { hash, salt } = hashPassword('CampusPass#2026');
  assert.equal(verifyPassword('CampusPass#2026', hash, salt), true);
  assert.equal(verifyPassword('WrongPass#2026', hash, salt), false);
  assert.equal(verifyPassword('CampusPass#2026', '', salt), false);
});

test('constant-time passcode verification handles matching and mismatched lengths', () => {
  assert.equal(verifyPasscodeConstantTime('secret123', 'secret123'), true);
  assert.equal(verifyPasscodeConstantTime('short', 'much-longer-secret'), false);
});

test('sanitizeText strips ASCII control characters and trims', () => {
  assert.equal(sanitizeText('  hello\u0000\u0007world \n '), 'hello\n'.replace('\n', '') ? 'helloworld' : '');
  assert.equal(sanitizeText('  Water\u0008 cooler  '), 'Water cooler');
  assert.equal(sanitizeText(12345), '');
});

test('formatIST formats timestamp in Asia/Kolkata IST', () => {
  const ms = Date.UTC(2026, 11, 3, 4, 15, 0); // 09:45 AM IST
  const formatted = formatIST(ms);
  assert.match(formatted, /03 Dec 2026/);
  assert.match(formatted, /09:45 AM IST/);
});

test('rate limiter enforces max requests within window and resets cleanly', () => {
  resetRateLimits();
  assert.equal(checkRateLimit('k1', 2, 10_000).allowed, true);
  assert.equal(checkRateLimit('k1', 2, 10_000).allowed, true);
  const blocked = checkRateLimit('k1', 2, 10_000);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSec >= 1);
  resetRateLimits();
  assert.equal(checkRateLimit('k1', 2, 10_000).allowed, true);
});

test('authValidator blocks admin self-registration and enforces password/campusId rules', () => {
  assert.throws(
    () => validateRegisterInput({ campusId: 'hacker1', password: 'Password123', role: 'admin' }),
    (err: unknown) => err instanceof AppError && err.status === 400
  );
  assert.throws(
    () => validateRegisterInput({ campusId: 'ab', password: 'Password123', role: 'student' }),
    (err: unknown) => err instanceof AppError && err.status === 400
  );
  assert.throws(
    () => validateSetupAdminInput({ password: 'short' }),
    (err: unknown) => err instanceof AppError && err.status === 400
  );
  const valid = validateRegisterInput({
    campusId: 'MBA2026.999',
    password: 'Password123',
    role: 'student',
  });
  assert.equal(valid.campusId, 'mba2026.999');
  assert.equal(valid.role, 'student');
});

test('complaintValidator validates query bounds, submission token, and fieldErrors', () => {
  const q = validateBoardQuery({ page: '-3', limit: '999', dateRange: 'invalid' });
  assert.equal(q.page, 1);
  assert.equal(q.limit, 50);
  assert.equal(q.dateRange, 'all');

  assert.throws(
    () => validateSubmissionToken({ submissionToken: 'short' }),
    (err: unknown) => err instanceof AppError && err.status === 400
  );

  assert.throws(
    () =>
      validateComplaintFields(
        { location: 'A', summary: 'Bad', details: 'Too short' },
        undefined
      ),
    (err: unknown) =>
      err instanceof AppError &&
      err.status === 400 &&
      Boolean(err.fieldErrors?.category) &&
      Boolean(err.fieldErrors?.location) &&
      Boolean(err.fieldErrors?.summary) &&
      Boolean(err.fieldErrors?.details)
  );
});

test('adminValidator validates positive IDs, moderation decisions, users, and settings', () => {
  assert.equal(validatePositiveId('42'), 42);
  assert.throws(() => validatePositiveId('abc'), (err: unknown) => err instanceof AppError && err.status === 400);
  assert.throws(() => validatePositiveId('0'), (err: unknown) => err instanceof AppError && err.status === 400);

  assert.throws(
    () => validateModerationInput({ decision: 'deleted' }),
    (err: unknown) => err instanceof AppError && err.status === 400
  );
  assert.throws(
    () => validateCreateUserInput({ campusId: 'user1', role: 'student', email: 'bad-email' }),
    (err: unknown) => err instanceof AppError && err.status === 400
  );
  assert.throws(
    () => validateUpdateSettingsInput({ allowPublicBoardRead: 'yes' }),
    (err: unknown) => err instanceof AppError && err.status === 400
  );
  const clamped = validateUpdateSettingsInput({ sessionTimeoutMinutes: 999 });
  assert.equal(clamped.sessionTimeoutMinutes, 120);

  const emailCampusUser = validateCreateUserInput({ campusId: 'faculty.01@met.edu', role: 'staff' });
  assert.equal(emailCampusUser.email, 'faculty.01@met.edu');
});
