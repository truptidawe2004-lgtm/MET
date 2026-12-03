export type UserRole = 'student' | 'staff' | 'security_guard' | 'admin';
export type UserStatus = 'active' | 'disabled';
export type ModerationStatus = 'pending' | 'approved' | 'hidden';

export type RouteKey =
  | 'landing'
  | 'board'
  | 'submit'
  | 'my-complaints'
  | 'admin'
  | 'sign-in'
  | 'access-denied'
  | 'unavailable';

export interface AuthUser {
  id: number;
  tenantId: string;
  campusId: string;
  email: string | null;
  role: UserRole;
  status: UserStatus;
}

export interface PortalConfig {
  allowPublicBoardRead: boolean;
  requireModeration: boolean;
  supportContactText: string;
  supportHoursText: string;
  sessionTimeoutMinutes: number;
}

export interface BootstrapStatus {
  tenantId: string;
  tenantName: string;
  needsAdminSetup: boolean;
  adminCampusId: string;
  unclaimedCampusAccounts: Array<{ campusId: string; role: UserRole }>;
  portalConfig: PortalConfig;
}

export interface ComplaintRecord {
  id: number;
  referenceCode: string;
  category: string;
  location: string;
  summary: string;
  details: string;
  moderationStatus?: ModerationStatus;
  creatorRole?: UserRole;
  creatorCampusId?: string;
  createdAt: string;
  createdAtMs: number;
}

export interface AdminUserRecord {
  id: number;
  campusId: string;
  email: string | null;
  role: UserRole;
  status: UserStatus;
  createdAt: string;
  isActivated: boolean;
}

export interface AuditEventRecord {
  id: number;
  actorCampusId: string;
  actorRole: string;
  actionType: string;
  targetType: string;
  targetId: string;
  summary: string;
  details: string | null;
  correlationId: string;
  createdAt: string;
}

export interface AdminOverviewResponse {
  metrics: {
    pendingModeration: number;
    activeAccounts: number;
    auditEvents24h: number;
  };
  complaints: ComplaintRecord[];
  users: AdminUserRecord[];
  auditEvents: AuditEventRecord[];
  settings: PortalConfig;
}

export function formatRoleLabel(role: UserRole): string {
  switch (role) {
    case 'student':
      return 'Student';
    case 'staff':
      return 'Staff';
    case 'security_guard':
      return 'Security Guard';
    case 'admin':
      return 'Administrator';
  }
}
