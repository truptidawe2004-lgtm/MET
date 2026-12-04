import assert from 'node:assert/strict';
import type http from 'node:http';
import type { AddressInfo } from 'node:net';
import test, { after, before, beforeEach } from 'node:test';

// Configure isolated in-memory database BEFORE importing app/database modules
process.env.NODE_ENV = 'test';
process.env.DB_PATH = ':memory:';
process.env.LOG_LEVEL = 'silent';
delete process.env.ADMIN_PASSCODE;

let server: http.Server;
let baseUrl: string;
let dbModule: typeof import('../../server/db/database.ts');
let securityModule: typeof import('../../server/lib/security.ts');

async function request(
  path: string,
  options: { method?: string; token?: string; body?: unknown; rawBody?: string } = {}
) {
  const headers: Record<string, string> = {};
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }
  let body: string | undefined;
  if (options.rawBody !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = options.rawBody;
  } else if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.body);
  }

  const res = await fetch(`${baseUrl}${path}`, {
    method: options.method || 'GET',
    headers,
    body,
  });

  const data = (await res.json()) as Record<string, any>;
  return { status: res.status, headers: res.headers, data };
}

before(async () => {
  const { createApiApp } = await import('../../server/app.ts');
  dbModule = await import('../../server/db/database.ts');
  securityModule = await import('../../server/lib/security.ts');

  const app = createApiApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address() as AddressInfo;
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

beforeEach(() => {
  securityModule.resetRateLimits();
});

after(async () => {
  if (server) {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
});

test('health, 404 API fallback, and malformed JSON 400 handling', async () => {
  const health = await request('/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.ok, true);
  assert.equal(health.data.tenant, 'MET_NASHIK');
  assert.ok(health.headers.get('x-correlation-id'));
  assert.equal(health.headers.get('cache-control'), 'no-store');
  assert.equal(health.headers.get('x-frame-options'), 'DENY');

  const notFound = await request('/api/does-not-exist');
  assert.equal(notFound.status, 404);
  assert.equal(notFound.data.success, false);
  assert.equal(notFound.data.code, 'NOT_FOUND');

  const badJson = await request('/api/auth/login', {
    method: 'POST',
    rawBody: '{invalid-json',
  });
  assert.equal(badJson.status, 400);
  assert.equal(badJson.data.success, false);
  assert.equal(badJson.data.code, 'INVALID_JSON');
});

test('admin setup, login, non-enumerating errors, and recovery reset flow', async () => {
  const beforeBootstrap = await request('/api/auth/bootstrap-status');
  assert.equal(beforeBootstrap.status, 200);
  assert.equal(beforeBootstrap.data.needsAdminSetup, true);
  assert.equal(beforeBootstrap.data.adminCampusId, 'admin.met01');

  const setupRes = await request('/api/auth/setup-admin', {
    method: 'POST',
    body: { campusId: 'admin.met01', password: 'AdminSecret#2026' },
  });
  assert.equal(setupRes.status, 201);
  assert.ok(setupRes.data.token);
  assert.equal(setupRes.data.user.role, 'admin');

  // Second setup attempt must fail with 409
  const secondSetup = await request('/api/auth/setup-admin', {
    method: 'POST',
    body: { campusId: 'admin.met01', password: 'AnotherPassword#2026' },
  });
  assert.equal(secondSetup.status, 409);

  // Generic error on unknown user vs wrong password vs oversized password
  const unknownLogin = await request('/api/auth/login', {
    method: 'POST',
    body: { campusId: 'nonexistent.user', password: 'Password123' },
  });
  const wrongPwLogin = await request('/api/auth/login', {
    method: 'POST',
    body: { campusId: 'admin.met01', password: 'WrongPassword123' },
  });
  const oversizedPwLogin = await request('/api/auth/login', {
    method: 'POST',
    body: { campusId: 'admin.met01', password: 'A'.repeat(256) },
  });
  assert.equal(unknownLogin.status, 401);
  assert.equal(wrongPwLogin.status, 401);
  assert.equal(oversizedPwLogin.status, 401);
  assert.equal(unknownLogin.data.error, wrongPwLogin.data.error);
  assert.equal(oversizedPwLogin.data.error, wrongPwLogin.data.error);

  // Recovery returns identical neutral response for existing and non-existing users
  const recKnown = await request('/api/auth/recover', {
    method: 'POST',
    body: { campusId: 'admin.met01' },
  });
  const recUnknown = await request('/api/auth/recover', {
    method: 'POST',
    body: { campusId: 'nobody.here' },
  });
  assert.equal(recKnown.status, 200);
  assert.equal(recUnknown.status, 200);
  assert.equal(recKnown.data.message, recUnknown.data.message);
});

test('campus registration prevents admin escalation and enforces complaint idempotency + isolation', async () => {
  // Attempt privilege escalation on /register
  const esc = await request('/api/auth/register', {
    method: 'POST',
    body: { campusId: 'evil.user', password: 'Password#123', role: 'admin' },
  });
  assert.equal(esc.status, 400);

  // Register student 1 and student 2
  const s1 = await request('/api/auth/register', {
    method: 'POST',
    body: { campusId: 'mba2026.201', password: 'Student1#Password', role: 'student' },
  });
  assert.equal(s1.status, 201);
  const s1Token = s1.data.token as string;

  const s2 = await request('/api/auth/register', {
    method: 'POST',
    body: { campusId: 'mba2026.202', password: 'Student2#Password', role: 'student' },
  });
  assert.equal(s2.status, 201);
  const s2Token = s2.data.token as string;

  // Validation error returns fieldErrors
  const invalidCmp = await request('/api/complaints', {
    method: 'POST',
    token: s1Token,
    body: {
      category: 'Unknown Category',
      location: 'X',
      summary: 'Short',
      details: 'Tiny',
      submissionToken: 'token-invalid-fields-1',
    },
  });
  assert.equal(invalidCmp.status, 400);
  assert.ok(invalidCmp.data.fieldErrors.category);
  assert.ok(invalidCmp.data.fieldErrors.location);

  // Valid submission
  const sharedSubToken = 'unique-sub-token-0001';
  const created = await request('/api/complaints', {
    method: 'POST',
    token: s1Token,
    body: {
      category: 'Campus Facilities',
      location: 'MBA Block A, 1st Floor',
      summary: 'Water dispenser tap leaking near corridor',
      details: 'The cold-water tap drips continuously onto the tiled corridor outside Room 102.',
      submissionToken: sharedSubToken,
    },
  });
  assert.equal(created.status, 201);
  assert.equal(created.data.duplicatePrevented, false);
  const refCode = created.data.record.referenceCode as string;
  assert.match(refCode, /^CMP-2026-\d{4}$/);

  // Same user replays same submissionToken -> idempotent 200 duplicatePrevented: true
  const replay = await request('/api/complaints', {
    method: 'POST',
    token: s1Token,
    body: {
      category: 'Campus Facilities',
      location: 'MBA Block A, 1st Floor',
      summary: 'Water dispenser tap leaking near corridor',
      details: 'The cold-water tap drips continuously onto the tiled corridor outside Room 102.',
      submissionToken: sharedSubToken,
    },
  });
  assert.equal(replay.status, 200);
  assert.equal(replay.data.duplicatePrevented, true);
  assert.equal(replay.data.record.referenceCode, refCode);

  // Different user attempting same submissionToken must receive 409 without leaking s1's record
  const crossUser = await request('/api/complaints', {
    method: 'POST',
    token: s2Token,
    body: {
      category: 'Campus Facilities',
      location: 'Library',
      summary: 'Trying to collide token',
      details: 'Attempting to replay another users submission token.',
      submissionToken: sharedSubToken,
    },
  });
  assert.equal(crossUser.status, 409);

  // Board hides submitter identity and omits pending/hidden records
  const board = await request('/api/complaints?limit=50');
  assert.equal(board.status, 200);
  for (const rec of board.data.records) {
    assert.equal(rec.creatorId, undefined);
    assert.equal(rec.creatorCampusId, undefined);
    assert.equal(rec.creatorRole, undefined);
    assert.notEqual(rec.referenceCode, 'CMP-2026-0141'); // seeded pending record
  }

  // Search LIKE wildcards (%, _) must be escaped as literal characters
  const wildcardSearch = await request('/api/complaints?search=%25');
  assert.equal(wildcardSearch.status, 200);
  assert.equal(wildcardSearch.data.total, 0);

  // /mine only returns s1's own records
  const s1Mine = await request('/api/complaints/mine', { token: s1Token });
  const s2Mine = await request('/api/complaints/mine', { token: s2Token });
  assert.equal(s1Mine.status, 200);
  assert.equal(s2Mine.status, 200);
  assert.equal(s1Mine.data.records.length, 1);
  assert.equal(s2Mine.data.records.length, 0);
});

test('RBAC blocks student from admin routes, audits denial, and enforces moderation + account disable + session expiry', async () => {
  const adminLogin = await request('/api/auth/login', {
    method: 'POST',
    body: { campusId: 'admin.met01', password: 'AdminSecret#2026' },
  });
  assert.equal(adminLogin.status, 200);
  const adminToken = adminLogin.data.token as string;

  const studentLogin = await request('/api/auth/login', {
    method: 'POST',
    body: { campusId: 'mba2026.201', password: 'Student1#Password' },
  });
  const studentToken = studentLogin.data.token as string;
  const studentId = studentLogin.data.user.id as number;

  // Student blocked on admin route -> 403 + ACCESS_DENIED audit
  const forbidden = await request('/api/admin/overview', { token: studentToken });
  assert.equal(forbidden.status, 403);
  assert.equal(forbidden.data.code, 'FORBIDDEN');

  // Admin can view overview and verify ACCESS_DENIED was recorded
  const overview = await request('/api/admin/overview', { token: adminToken });
  assert.equal(overview.status, 200);
  assert.ok(
    overview.data.auditEvents.some((e: any) => e.actionType === 'ACCESS_DENIED' && e.actorCampusId === 'mba2026.201')
  );

  // Admin cannot disable self
  const selfDisable = await request(`/api/admin/users/${adminLogin.data.user.id}`, {
    method: 'PATCH',
    token: adminToken,
    body: { status: 'disabled' },
  });
  assert.equal(selfDisable.status, 400);

  // Admin disables student -> student's active session is immediately invalidated
  const disableRes = await request(`/api/admin/users/${studentId}`, {
    method: 'PATCH',
    token: adminToken,
    body: { status: 'disabled' },
  });
  assert.equal(disableRes.status, 200);

  const studentAfterDisable = await request('/api/complaints/mine', { token: studentToken });
  assert.equal(studentAfterDisable.status, 401);

  // Admin restricts board to authenticated users only
  const policyRes = await request('/api/admin/settings', {
    method: 'PATCH',
    token: adminToken,
    body: { allowPublicBoardRead: false, requireModeration: true },
  });
  assert.equal(policyRes.status, 200);
  assert.equal(policyRes.data.settings.allowPublicBoardRead, false);

  const anonBoard = await request('/api/complaints');
  assert.equal(anonBoard.status, 401);

  const adminBoard = await request('/api/complaints', { token: adminToken });
  assert.equal(adminBoard.status, 200);

  // Admin hides an approved complaint -> excluded from board
  const approvedItem = overview.data.complaints.find((c: any) => c.moderationStatus === 'approved');
  assert.ok(approvedItem);
  const hideRes = await request(`/api/admin/complaints/${approvedItem.id}/moderate`, {
    method: 'POST',
    token: adminToken,
    body: { decision: 'hidden', reason: 'Contains duplicate info' },
  });
  assert.equal(hideRes.status, 200);

  const boardAfterHide = await request('/api/complaints?limit=50', { token: adminToken });
  assert.ok(!boardAfterHide.data.records.some((r: any) => r.id === approvedItem.id));

  // Verify session inactivity expiration directly
  const guardReg = await request('/api/auth/register', {
    method: 'POST',
    body: { campusId: 'sec.gate99', password: 'GuardDuty#2026', role: 'security_guard' },
  });
  assert.equal(guardReg.status, 201);
  const guardToken = guardReg.data.token as string;
  const guardTokenHash = securityModule.sha256Hex(guardToken);
  // Age last_activity_at by 16 minutes (past 15-min guard terminal limit)
  dbModule.db
    .prepare('UPDATE sessions SET last_activity_at = ? WHERE token_hash = ?')
    .run(Date.now() - 16 * 60 * 1000, guardTokenHash);

  const expiredCheck = await request('/api/auth/me', { token: guardToken });
  assert.equal(expiredCheck.status, 401);
  assert.equal(expiredCheck.data.code, 'SESSION_EXPIRED');

  // Password reset token confirmation flow
  const resetRawToken = securityModule.generateOpaqueToken();
  dbModule.db
    .prepare('INSERT INTO recovery_tokens (token_hash, tenant_id, user_id, expires_at, used) VALUES (?, ?, ?, ?, 0)')
    .run(securityModule.sha256Hex(resetRawToken), 'MET_NASHIK', guardReg.data.user.id, Date.now() + 60_000);

  const resetRes = await request('/api/auth/reset-password', {
    method: 'POST',
    body: { token: resetRawToken, password: 'NewGuardPass#2026' },
  });
  assert.equal(resetRes.status, 200);
  assert.equal(resetRes.data.ok, true);

  const guardRelogin = await request('/api/auth/login', {
    method: 'POST',
    body: { campusId: 'sec.gate99', password: 'NewGuardPass#2026' },
  });
  assert.equal(guardRelogin.status, 200);

  // Logout ends session
  const logoutRes = await request('/api/auth/logout', { method: 'POST', token: guardRelogin.data.token });
  assert.equal(logoutRes.status, 200);
  const afterLogout = await request('/api/auth/me', { token: guardRelogin.data.token });
  assert.equal(afterLogout.status, 401);
});
