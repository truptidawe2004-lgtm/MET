import {
  formatIST,
  runInTransaction,
  type ModerationStatus,
  type UserRole,
  type UserStatus,
} from '../db/database.ts';
import { AppError } from '../lib/errors.ts';
import type { AuthUser } from '../middleware/auth.ts';
import { auditRepository } from '../repositories/auditRepository.ts';
import { complaintRepository } from '../repositories/complaintRepository.ts';
import { sessionRepository } from '../repositories/sessionRepository.ts';
import { tenantRepository } from '../repositories/tenantRepository.ts';
import { userRepository } from '../repositories/userRepository.ts';

export const adminService = {
  getOverview(tenantId: string) {
    const dayAgoMs = Date.now() - 24 * 60 * 60 * 1000;
    const pendingModeration = complaintRepository.countPending(tenantId);
    const activeAccounts = userRepository.countActive(tenantId);
    const auditEvents24h = auditRepository.countSince(tenantId, dayAgoMs);
    const complaints = complaintRepository.listAllForAdmin(tenantId);
    const users = userRepository.listAllForAdmin(tenantId);
    const auditEvents = auditRepository.listRecent(tenantId, 100);
    const settings = tenantRepository.getSettings(tenantId);

    return {
      metrics: {
        pendingModeration,
        activeAccounts,
        auditEvents24h,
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
    };
  },

  moderateComplaint(params: {
    admin: AuthUser;
    complaintId: number;
    decision: ModerationStatus;
    reason: string;
    correlationId?: string;
  }) {
    const { admin, complaintId, decision, reason, correlationId } = params;
    const nowStr = formatIST(Date.now());

    return runInTransaction(() => {
      const target = complaintRepository.findById(admin.tenantId, complaintId);
      if (!target) {
        throw new AppError(404, 'NOT_FOUND', 'Complaint record not found.');
      }

      complaintRepository.updateModerationStatus(admin.tenantId, complaintId, decision);
      complaintRepository.insertModerationRecord({
        tenantId: admin.tenantId,
        complaintId,
        reviewerId: admin.id,
        decision,
        reason: reason || null,
        createdAt: nowStr,
      });

      const actionSummary =
        decision === 'approved'
          ? 'Approved complaint visibility'
          : decision === 'hidden'
            ? 'Hidden complaint by policy'
            : 'Returned complaint to review';

      auditRepository.append({
        tenantId: admin.tenantId,
        actorId: admin.id,
        actorCampusId: admin.campusId,
        actorRole: admin.role,
        actionType:
          decision === 'approved'
            ? 'COMPLAINT_APPROVED'
            : decision === 'hidden'
              ? 'COMPLAINT_HIDDEN'
              : 'COMPLAINT_PENDING',
        targetType: 'complaint',
        targetId: target.reference_code,
        summary: actionSummary,
        details: reason || `Changed from ${target.moderation_status} to ${decision}`,
        correlationId,
      });

      return { ok: true, id: complaintId, moderationStatus: decision };
    });
  },

  createUser(params: {
    admin: AuthUser;
    campusId: string;
    role: UserRole;
    email: string;
    correlationId?: string;
  }) {
    const { admin, campusId, role, email, correlationId } = params;

    return runInTransaction(() => {
      const existing = userRepository.findByCampusId(admin.tenantId, campusId);
      if (existing) {
        throw new AppError(409, 'CONFLICT', 'A campus account with that ID already exists.');
      }

      const createdAt = formatIST(Date.now());
      const userId = userRepository.createUser({
        tenantId: admin.tenantId,
        campusId,
        email,
        role,
        status: 'active',
        createdAt,
      });

      auditRepository.append({
        tenantId: admin.tenantId,
        actorId: admin.id,
        actorCampusId: admin.campusId,
        actorRole: admin.role,
        actionType: 'USER_CREATED',
        targetType: 'user',
        targetId: campusId,
        summary: `Provisioned ${role} campus account`,
        correlationId,
      });

      return {
        user: {
          id: userId,
          campusId,
          email,
          role,
          status: 'active' as const,
          createdAt,
          isActivated: false,
        },
      };
    });
  },

  updateUser(params: {
    admin: AuthUser;
    userId: number;
    status?: UserStatus;
    role?: UserRole;
    correlationId?: string;
  }) {
    const { admin, userId, status, role, correlationId } = params;

    return runInTransaction(() => {
      const target = userRepository.findById(admin.tenantId, userId);
      if (!target) {
        throw new AppError(404, 'NOT_FOUND', 'User account not found.');
      }

      if (target.id === admin.id && (status === 'disabled' || (role && role !== 'admin'))) {
        throw new AppError(
          400,
          'VALIDATION_ERROR',
          'You cannot disable or demote your own active administrator session.'
        );
      }

      const finalStatus = status ?? target.status;
      const finalRole = role ?? target.role;

      userRepository.updateStatusAndRole(admin.tenantId, userId, finalStatus, finalRole);

      if (finalStatus === 'disabled') {
        sessionRepository.deleteByUser(admin.tenantId, userId);
      }

      if (status && status !== target.status) {
        auditRepository.append({
          tenantId: admin.tenantId,
          actorId: admin.id,
          actorCampusId: admin.campusId,
          actorRole: admin.role,
          actionType: status === 'disabled' ? 'USER_DISABLED' : 'USER_ENABLED',
          targetType: 'user',
          targetId: target.campus_id,
          summary: status === 'disabled' ? 'Disabled account access' : 'Enabled account access',
          details: `${target.status} -> ${finalStatus}`,
          correlationId,
        });
      }

      if (role && role !== target.role) {
        auditRepository.append({
          tenantId: admin.tenantId,
          actorId: admin.id,
          actorCampusId: admin.campusId,
          actorRole: admin.role,
          actionType: 'ROLE_UPDATED',
          targetType: 'user',
          targetId: target.campus_id,
          summary: 'Updated campus role assignment',
          details: `${target.role} -> ${finalRole}`,
          correlationId,
        });
      }

      return { ok: true, id: userId, status: finalStatus, role: finalRole };
    });
  },

  updateSettings(params: {
    admin: AuthUser;
    patch: {
      allowPublicBoardRead?: boolean;
      requireModeration?: boolean;
      supportContactText?: string;
      supportHoursText?: string;
      sessionTimeoutMinutes?: number;
    };
    correlationId?: string;
  }) {
    const { admin, patch, correlationId } = params;

    return runInTransaction(() => {
      const current = tenantRepository.getSettings(admin.tenantId);
      if (!current) {
        throw new AppError(404, 'NOT_FOUND', 'Tenant settings not found.');
      }

      const allowPublic =
        patch.allowPublicBoardRead !== undefined
          ? patch.allowPublicBoardRead
            ? 1
            : 0
          : current.allow_public_board_read;
      const requireMod =
        patch.requireModeration !== undefined
          ? patch.requireModeration
            ? 1
            : 0
          : current.require_moderation;
      const supportContact = patch.supportContactText ?? current.support_contact_text;
      const supportHours = patch.supportHoursText ?? current.support_hours_text;
      const timeoutMin = patch.sessionTimeoutMinutes ?? current.session_timeout_minutes;

      tenantRepository.updateSettings(admin.tenantId, {
        allowPublicBoardRead: allowPublic,
        requireModeration: requireMod,
        supportContactText: supportContact,
        supportHoursText: supportHours,
        sessionTimeoutMinutes: timeoutMin,
        updatedAt: formatIST(Date.now()),
      });

      const changes: string[] = [];
      if (allowPublic !== current.allow_public_board_read) {
        changes.push(`publicBoard:${Boolean(current.allow_public_board_read)}->${Boolean(allowPublic)}`);
      }
      if (requireMod !== current.require_moderation) {
        changes.push(`requireModeration:${Boolean(current.require_moderation)}->${Boolean(requireMod)}`);
      }
      if (timeoutMin !== current.session_timeout_minutes) {
        changes.push(`timeout:${current.session_timeout_minutes}m->${timeoutMin}m`);
      }
      if (supportContact !== current.support_contact_text || supportHours !== current.support_hours_text) {
        changes.push('supportGuidance:updated');
      }

      auditRepository.append({
        tenantId: admin.tenantId,
        actorId: admin.id,
        actorCampusId: admin.campusId,
        actorRole: admin.role,
        actionType: 'SETTINGS_UPDATED',
        targetType: 'tenant_settings',
        targetId: admin.tenantId,
        summary: 'Updated campus visibility and portal policy',
        details: changes.length > 0 ? changes.join(', ') : 'No policy changes',
        correlationId,
      });

      return {
        settings: {
          allowPublicBoardRead: Boolean(allowPublic),
          requireModeration: Boolean(requireMod),
          supportContactText: supportContact,
          supportHoursText: supportHours,
          sessionTimeoutMinutes: timeoutMin,
        },
      };
    });
  },
};
