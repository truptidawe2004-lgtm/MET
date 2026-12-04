import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { getEnvConfig } from '../config/env.ts';
import { formatIST, generateCorrelationId } from '../lib/security.ts';

export { formatIST };
export const TENANT_ID = 'MET_NASHIK';

export type UserRole = 'student' | 'staff' | 'security_guard' | 'admin';
export type UserStatus = 'active' | 'disabled';
export type ModerationStatus = 'pending' | 'approved' | 'hidden';

const { dbPath } = getEnvConfig();
if (dbPath !== ':memory:') {
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

export const db = new DatabaseSync(dbPath);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  PRAGMA busy_timeout = 5000;

  CREATE TABLE IF NOT EXISTS tenants (
    tenant_id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    location TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active',
    plan_reference TEXT NOT NULL DEFAULT 'pilot_free',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS tenant_settings (
    tenant_id TEXT PRIMARY KEY,
    allow_public_board_read INTEGER NOT NULL DEFAULT 1,
    require_moderation INTEGER NOT NULL DEFAULT 0,
    support_contact_text TEXT NOT NULL DEFAULT '',
    support_hours_text TEXT NOT NULL DEFAULT '',
    session_timeout_minutes INTEGER NOT NULL DEFAULT 30,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id)
  );

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tenant_id TEXT NOT NULL,
    campus_id TEXT NOT NULL,
    email TEXT,
    role TEXT NOT NULL CHECK(role IN ('student', 'staff', 'security_guard', 'admin')),
    status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'disabled')),
    password_hash TEXT,
    password_salt TEXT,
    created_at TEXT NOT NULL,
    UNIQUE(tenant_id, campus_id),
    FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id)
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    tenant_id TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    last_activity_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id)
  );

  CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tenant_id TEXT NOT NULL,
    name TEXT NOT NULL,
    active INTEGER NOT NULL DEFAULT 1,
    UNIQUE(tenant_id, name),
    FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id)
  );

  CREATE TABLE IF NOT EXISTS complaints (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tenant_id TEXT NOT NULL,
    reference_code TEXT NOT NULL,
    creator_id INTEGER NOT NULL,
    creator_role TEXT NOT NULL,
    category TEXT NOT NULL,
    location TEXT NOT NULL,
    summary TEXT NOT NULL,
    details TEXT NOT NULL,
    moderation_status TEXT NOT NULL DEFAULT 'approved' CHECK(moderation_status IN ('pending', 'approved', 'hidden')),
    visibility_scope TEXT NOT NULL DEFAULT 'campus_community',
    submission_token TEXT NOT NULL,
    created_at TEXT NOT NULL,
    created_at_ms INTEGER NOT NULL,
    UNIQUE(tenant_id, reference_code),
    UNIQUE(tenant_id, submission_token),
    FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id),
    FOREIGN KEY (creator_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS moderation_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tenant_id TEXT NOT NULL,
    complaint_id INTEGER NOT NULL,
    reviewer_id INTEGER NOT NULL,
    decision TEXT NOT NULL CHECK(decision IN ('pending', 'approved', 'hidden')),
    reason TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id),
    FOREIGN KEY (complaint_id) REFERENCES complaints(id),
    FOREIGN KEY (reviewer_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS audit_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tenant_id TEXT NOT NULL,
    actor_id INTEGER,
    actor_campus_id TEXT NOT NULL,
    actor_role TEXT NOT NULL,
    action_type TEXT NOT NULL,
    target_type TEXT NOT NULL,
    target_id TEXT NOT NULL,
    summary TEXT NOT NULL,
    details TEXT,
    correlation_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    created_at_ms INTEGER NOT NULL,
    FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id)
  );

  CREATE TABLE IF NOT EXISTS recovery_tokens (
    token_hash TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    user_id INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    used INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id),
    FOREIGN KEY (user_id) REFERENCES users(id)
  );

  CREATE INDEX IF NOT EXISTS idx_complaints_tenant_status ON complaints(tenant_id, moderation_status, created_at_ms DESC);
  CREATE INDEX IF NOT EXISTS idx_complaints_tenant_creator ON complaints(tenant_id, creator_id, created_at_ms DESC);
  CREATE INDEX IF NOT EXISTS idx_audit_tenant_time ON audit_events(tenant_id, created_at_ms DESC);
  CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(tenant_id, user_id);
`);

export function runInTransaction<T>(fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // Ignore rollback failure if transaction was already closed
    }
    throw err;
  }
}

function seedInitialData() {
  const existingTenant = db.prepare('SELECT tenant_id FROM tenants WHERE tenant_id = ?').get(TENANT_ID);
  if (existingTenant) {
    return;
  }

  const nowMs = Date.UTC(2026, 11, 3, 4, 15, 0);
  const nowStr = formatIST(nowMs);

  runInTransaction(() => {
    db.prepare(`
      INSERT INTO tenants (tenant_id, name, location, status, plan_reference, created_at)
      VALUES (?, ?, ?, 'active', 'pilot_free', ?)
    `).run(TENANT_ID, 'MET Institute of Management, Nashik', 'Bhujbal Knowledge City, Adgaon, Nashik', nowStr);

    db.prepare(`
      INSERT INTO tenant_settings (
        tenant_id, allow_public_board_read, require_moderation,
        support_contact_text, support_hours_text, session_timeout_minutes, updated_at
      )
      VALUES (?, 1, 0, ?, ?, 30, ?)
    `).run(
      TENANT_ID,
      'Campus Office, Ground Floor Main Building · portal-help@met-nashik.edu.in',
      'Monday – Saturday, 9:00 AM – 5:30 PM IST',
      nowStr
    );

    const categoryNames = [
      'Campus Facilities',
      'Safety & Security',
      'Academic Spaces',
      'Sanitation & Utilities',
      'Parking & Access',
    ];
    const insertCat = db.prepare('INSERT INTO categories (tenant_id, name, active) VALUES (?, ?, 1)');
    for (const cat of categoryNames) {
      insertCat.run(TENANT_ID, cat);
    }

    const insertUser = db.prepare(`
      INSERT INTO users (tenant_id, campus_id, email, role, status, password_hash, password_salt, created_at)
      VALUES (?, ?, ?, ?, ?, NULL, NULL, ?)
    `);

    const studentRes = insertUser.run(TENANT_ID, 'mba2026.104', 'mba2026.104@met-nashik.edu.in', 'student', 'active', nowStr);
    const guardRes = insertUser.run(TENANT_ID, 'sec.gate02', 'sec.gate02@met-nashik.edu.in', 'security_guard', 'active', nowStr);
    const staffRes = insertUser.run(TENANT_ID, 'staff.ops19', 'staff.ops19@met-nashik.edu.in', 'staff', 'disabled', nowStr);
    const adminRes = insertUser.run(TENANT_ID, 'admin.met01', 'admin.met01@met-nashik.edu.in', 'admin', 'active', nowStr);

    const studentId = Number(studentRes.lastInsertRowid);
    const guardId = Number(guardRes.lastInsertRowid);
    const staffId = Number(staffRes.lastInsertRowid);
    const adminId = Number(adminRes.lastInsertRowid);

    const insertComplaint = db.prepare(`
      INSERT INTO complaints (
        tenant_id, reference_code, creator_id, creator_role, category,
        location, summary, details, moderation_status, visibility_scope,
        submission_token, created_at, created_at_ms
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'campus_community', ?, ?, ?)
    `);

    const seededComplaints = [
      {
        ref: 'CMP-2026-0142',
        creatorId: studentId,
        creatorRole: 'student',
        category: 'Campus Facilities',
        location: 'MBA Block B',
        summary: 'Water cooler low pressure on MBA Block B, 2nd Floor',
        details: 'The drinking water dispenser outside Seminar Hall 204 has noticeably reduced flow since yesterday afternoon and appears to need filter servicing.',
        status: 'approved',
        ms: Date.UTC(2026, 11, 3, 4, 10, 0),
        time: '03 Dec 2026, 09:40 AM IST',
      },
      {
        ref: 'CMP-2026-0141',
        creatorId: staffId,
        creatorRole: 'staff',
        category: 'Campus Facilities',
        location: 'East Courtyard',
        summary: 'Canteen courtyard drainage grate loose after rain',
        details: 'Metal storm grate near the east courtyard walkway shifts underfoot and needs re-seating.',
        status: 'pending',
        ms: Date.UTC(2026, 11, 3, 3, 20, 0),
        time: '03 Dec 2026, 08:50 AM IST',
      },
      {
        ref: 'CMP-2026-0139',
        creatorId: guardId,
        creatorRole: 'security_guard',
        category: 'Safety & Security',
        location: 'North Gate',
        summary: 'Pathway floodlight flickering near North Parking Gate',
        details: 'Pole #4 along the two-wheeler exit lane intermittently switches off after 6:30 PM, reducing visibility for evening departures and gate duty checks.',
        status: 'approved',
        ms: Date.UTC(2026, 11, 2, 13, 45, 0),
        time: '02 Dec 2026, 07:15 PM IST',
      },
      {
        ref: 'CMP-2026-0136',
        creatorId: staffId,
        creatorRole: 'staff',
        category: 'Academic Spaces',
        location: 'Academic Wing',
        summary: 'Projector HDMI port loose in Lecture Room 108',
        details: 'Lectern wall-plate HDMI connector drops signal intermittently during morning sessions when laptops are connected.',
        status: 'approved',
        ms: Date.UTC(2026, 11, 2, 5, 50, 0),
        time: '02 Dec 2026, 11:20 AM IST',
      },
      {
        ref: 'CMP-2026-0131',
        creatorId: studentId,
        creatorRole: 'student',
        category: 'Sanitation & Utilities',
        location: 'Main Building',
        summary: 'Restroom hand-dryer unresponsive on Ground Floor East',
        details: 'Sensor on the wall-mounted dryer in the ground-floor east washroom does not trigger; paper towel dispenser nearby is also empty.',
        status: 'approved',
        ms: Date.UTC(2026, 11, 1, 9, 35, 0),
        time: '01 Dec 2026, 03:05 PM IST',
      },
      {
        ref: 'CMP-2026-0129',
        creatorId: studentId,
        creatorRole: 'student',
        category: 'Parking & Access',
        location: 'Hostel Gate',
        summary: 'Bicycle rack lock bar bent near Hostel Gate',
        details: 'End slot on the covered cycle stand near the hostel entry has a loose anchor bolt and cannot secure a U-lock properly.',
        status: 'pending',
        ms: Date.UTC(2026, 11, 1, 2, 45, 0),
        time: '01 Dec 2026, 08:15 AM IST',
      },
      {
        ref: 'CMP-2026-0127',
        creatorId: staffId,
        creatorRole: 'staff',
        category: 'Campus Facilities',
        location: 'Central Library',
        summary: 'Library reading room AC vent rattling',
        details: 'Ceiling diffuser above the quiet study tables produces a steady metallic vibration when cooling runs at full fan speed.',
        status: 'approved',
        ms: Date.UTC(2026, 10, 30, 8, 15, 0),
        time: '30 Nov 2026, 01:45 PM IST',
      },
    ];

    for (const item of seededComplaints) {
      insertComplaint.run(
        TENANT_ID,
        item.ref,
        item.creatorId,
        item.creatorRole,
        item.category,
        item.location,
        item.summary,
        item.details,
        item.status,
        `seed_${item.ref}`,
        item.time,
        item.ms
      );
    }

    const insertAudit = db.prepare(`
      INSERT INTO audit_events (
        tenant_id, actor_id, actor_campus_id, actor_role, action_type,
        target_type, target_id, summary, details, correlation_id, created_at, created_at_ms
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertAudit.run(
      TENANT_ID,
      adminId,
      'admin.met01',
      'admin',
      'COMPLAINT_APPROVED',
      'complaint',
      'CMP-2026-0142',
      'Approved complaint visibility',
      'Published to Campus Community board after review',
      generateCorrelationId(),
      '03 Dec 2026, 09:42 AM IST',
      Date.UTC(2026, 11, 3, 4, 12, 0)
    );

    insertAudit.run(
      TENANT_ID,
      adminId,
      'admin.met01',
      'admin',
      'USER_DISABLED',
      'user',
      'staff.ops19',
      'Disabled account access',
      'Account placed on administrative hold',
      generateCorrelationId(),
      '02 Dec 2026, 06:10 PM IST',
      Date.UTC(2026, 11, 2, 12, 40, 0)
    );
  });
}

seedInitialData();

export function recordAuditEvent(params: {
  tenantId: string;
  actorId: number | null;
  actorCampusId: string;
  actorRole: string;
  actionType: string;
  targetType: string;
  targetId: string;
  summary: string;
  details?: string | null;
  correlationId?: string;
}) {
  const nowMs = Date.now();
  const createdAt = formatIST(nowMs);
  db.prepare(`
    INSERT INTO audit_events (
      tenant_id, actor_id, actor_campus_id, actor_role, action_type,
      target_type, target_id, summary, details, correlation_id, created_at, created_at_ms
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    params.tenantId,
    params.actorId,
    params.actorCampusId,
    params.actorRole,
    params.actionType,
    params.targetType,
    params.targetId,
    params.summary,
    params.details ?? null,
    params.correlationId ?? generateCorrelationId(),
    createdAt,
    nowMs
  );
}
