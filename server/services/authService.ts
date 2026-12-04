import { getAdminPasscode } from '../config/env.ts';
import { logger } from '../config/logger.ts';
import { formatIST, runInTransaction, type UserRole } from '../db/database.ts';
import { AppError } from '../lib/errors.ts';
import {
  generateOpaqueToken,
  hashPassword,
  sha256Hex,
  verifyPasscodeConstantTime,
  verifyPassword,
} from '../lib/security.ts';
import type { AuthUser } from '../middleware/auth.ts';
import { auditRepository } from '../repositories/auditRepository.ts';
import { recoveryRepository } from '../repositories/recoveryRepository.ts';
import { sessionRepository } from '../repositories/sessionRepository.ts';
import { tenantRepository } from '../repositories/tenantRepository.ts';
import { userRepository } from '../repositories/userRepository.ts';

function issueSession(userId: number, tenantId: string, role: UserRole): string {
  const rawToken = generateOpaqueToken();
  const tokenHash = sha256Hex(rawToken);
  const now = Date.now();
  // Security guards have shorter 4-hour max shift lifetime; standard 12-hour max lifetime
  const maxLifetimeMs = role === 'security_guard' ? 4 * 60 * 60 * 1000 : 12 * 60 * 60 * 1000;
  sessionRepository.createSession({
    tokenHash,
    userId,
    tenantId,
    createdAt: now,
    lastActivityAt: now,
    expiresAt: now + maxLifetimeMs,
  });
  return rawToken;
}

export const authService = {
  getBootstrapStatus(tenantId: string) {
    const envAdminPasscode = getAdminPasscode();
    const adminRow = userRepository.findFirstAdmin(tenantId);
    const needsAdminSetup = !envAdminPasscode && (!adminRow || !adminRow.password_hash);
    const settings = tenantRepository.getSettings(tenantId);
    const unclaimedSamples = userRepository.findUnclaimedCampusAccounts(tenantId);
    const tenant = tenantRepository.getTenant(tenantId);

    return {
      tenantId,
      tenantName: tenant?.name || 'MET Institute of Management, Nashik',
      needsAdminSetup,
      adminCampusId: adminRow?.campus_id || 'admin.met01',
      unclaimedCampusAccounts: unclaimedSamples.map((u) => ({
        campusId: u.campus_id,
        role: u.role,
      })),
      portalConfig: {
        allowPublicBoardRead: Boolean(settings?.allow_public_board_read ?? 1),
        requireModeration: Boolean(settings?.require_moderation ?? 0),
        supportContactText: settings?.support_contact_text || '',
        supportHoursText: settings?.support_hours_text || '',
        sessionTimeoutMinutes: settings?.session_timeout_minutes || 30,
      },
    };
  },

  setupAdmin(params: { tenantId: string; campusId: string; password: string; correlationId?: string }) {
    const envAdminPasscode = getAdminPasscode();
    if (envAdminPasscode) {
      throw new AppError(
        409,
        'CONFLICT',
        'Administrator passcode is managed by environment configuration.'
      );
    }

    const { hash, salt } = hashPassword(params.password);

    return runInTransaction(() => {
      const existingAdmin = userRepository.findFirstAdmin(params.tenantId);
      if (existingAdmin && existingAdmin.password_hash) {
        throw new AppError(409, 'CONFLICT', 'Initial administrator setup has already been completed.');
      }

      let adminId: number;
      let adminCampusId: string;
      let adminEmail: string;

      if (existingAdmin) {
        const claimed = userRepository.claimAdminPassword(
          params.tenantId,
          existingAdmin.id,
          hash,
          salt
        );
        if (!claimed) {
          throw new AppError(409, 'CONFLICT', 'Initial administrator setup has already been completed.');
        }
        adminId = existingAdmin.id;
        adminCampusId = existingAdmin.campus_id;
        adminEmail = existingAdmin.email || `${existingAdmin.campus_id}@met-nashik.edu.in`;
      } else {
        const collision = userRepository.findByCampusId(params.tenantId, params.campusId);
        if (collision) {
          throw new AppError(409, 'CONFLICT', 'This Campus ID is already in use.');
        }
        adminCampusId = params.campusId;
        adminEmail = `${params.campusId}@met-nashik.edu.in`;
        adminId = userRepository.createUser({
          tenantId: params.tenantId,
          campusId: adminCampusId,
          email: adminEmail,
          role: 'admin',
          status: 'active',
          passwordHash: hash,
          passwordSalt: salt,
          createdAt: formatIST(Date.now()),
        });
      }

      const token = issueSession(adminId, params.tenantId, 'admin');
      auditRepository.append({
        tenantId: params.tenantId,
        actorId: adminId,
        actorCampusId: adminCampusId,
        actorRole: 'admin',
        actionType: 'ADMIN_CLAIMED',
        targetType: 'user',
        targetId: adminCampusId,
        summary: 'Completed initial administrator account setup',
        correlationId: params.correlationId,
      });

      return {
        token,
        user: {
          id: adminId,
          tenantId: params.tenantId,
          campusId: adminCampusId,
          email: adminEmail,
          role: 'admin' as const,
          status: 'active' as const,
        },
      };
    });
  },

  registerCampusUser(params: {
    tenantId: string;
    campusId: string;
    password: string;
    role: Exclude<UserRole, 'admin'>;
    correlationId?: string;
  }) {
    const { hash, salt } = hashPassword(params.password);

    return runInTransaction(() => {
      const existing = userRepository.findByCampusId(params.tenantId, params.campusId);
      if (existing) {
        if (existing.role === 'admin' || existing.password_hash) {
          throw new AppError(
            409,
            'CONFLICT',
            'This Campus ID is already registered. Please sign in with your password.'
          );
        }
        if (existing.status !== 'active') {
          throw new AppError(
            403,
            'ACCOUNT_DISABLED',
            'This Campus ID is currently disabled. Contact the portal administrator.'
          );
        }

        const activated = userRepository.activatePassword(params.tenantId, existing.id, hash, salt);
        if (!activated) {
          throw new AppError(
            409,
            'CONFLICT',
            'This Campus ID is already registered. Please sign in with your password.'
          );
        }

        const token = issueSession(existing.id, params.tenantId, existing.role);
        auditRepository.append({
          tenantId: params.tenantId,
          actorId: existing.id,
          actorCampusId: existing.campus_id,
          actorRole: existing.role,
          actionType: 'ACCOUNT_ACTIVATED',
          targetType: 'user',
          targetId: existing.campus_id,
          summary: 'Activated campus member credentials',
          correlationId: params.correlationId,
        });

        return {
          status: 200 as const,
          token,
          user: {
            id: existing.id,
            tenantId: params.tenantId,
            campusId: existing.campus_id,
            email: existing.email,
            role: existing.role,
            status: existing.status,
          },
        };
      }

      const email = params.campusId.includes('@')
        ? params.campusId
        : `${params.campusId}@met-nashik.edu.in`;
      const createdAt = formatIST(Date.now());
      const userId = userRepository.createUser({
        tenantId: params.tenantId,
        campusId: params.campusId,
        email,
        role: params.role,
        status: 'active',
        passwordHash: hash,
        passwordSalt: salt,
        createdAt,
      });

      const token = issueSession(userId, params.tenantId, params.role);
      auditRepository.append({
        tenantId: params.tenantId,
        actorId: userId,
        actorCampusId: params.campusId,
        actorRole: params.role,
        actionType: 'ACCOUNT_REGISTERED',
        targetType: 'user',
        targetId: params.campusId,
        summary: `Registered ${params.role} campus account`,
        correlationId: params.correlationId,
      });

      return {
        status: 201 as const,
        token,
        user: {
          id: userId,
          tenantId: params.tenantId,
          campusId: params.campusId,
          email,
          role: params.role,
          status: 'active' as const,
        },
      };
    });
  },

  login(params: { tenantId: string; identifier: string; password: string; correlationId?: string }) {
    const genericError =
      'Unable to sign in with those credentials. Check your campus ID and password and try again.';

    if (!params.identifier || !params.password || params.password.length > 128) {
      throw new AppError(401, 'INVALID_CREDENTIALS', genericError);
    }

    const user = userRepository.findByIdentifier(params.tenantId, params.identifier);

    if (!user) {
      auditRepository.append({
        tenantId: params.tenantId,
        actorId: null,
        actorCampusId: 'unknown',
        actorRole: 'visitor',
        actionType: 'LOGIN_FAILURE',
        targetType: 'auth',
        targetId: params.identifier.slice(0, 48),
        summary: 'Failed sign-in attempt',
        correlationId: params.correlationId,
      });
      logger.warn('sign_in_failure', {
        correlationId: params.correlationId,
        failureCategory: 'unknown_account',
      });
      throw new AppError(401, 'INVALID_CREDENTIALS', genericError);
    }

    if (user.status !== 'active') {
      auditRepository.append({
        tenantId: params.tenantId,
        actorId: user.id,
        actorCampusId: user.campus_id,
        actorRole: user.role,
        actionType: 'LOGIN_FAILURE',
        targetType: 'user',
        targetId: user.campus_id,
        summary: 'Sign-in rejected for disabled account',
        correlationId: params.correlationId,
      });
      logger.warn('sign_in_failure', {
        correlationId: params.correlationId,
        failureCategory: 'account_disabled',
      });
      throw new AppError(401, 'INVALID_CREDENTIALS', genericError);
    }

    const envAdminPasscode = getAdminPasscode();
    let passwordValid = false;
    if (user.role === 'admin' && envAdminPasscode) {
      passwordValid = verifyPasscodeConstantTime(params.password, envAdminPasscode);
    } else if (user.password_hash && user.password_salt) {
      passwordValid = verifyPassword(params.password, user.password_hash, user.password_salt);
    }

    if (!passwordValid) {
      auditRepository.append({
        tenantId: params.tenantId,
        actorId: user.id,
        actorCampusId: user.campus_id,
        actorRole: user.role,
        actionType: 'LOGIN_FAILURE',
        targetType: 'user',
        targetId: user.campus_id,
        summary: 'Failed sign-in attempt (invalid credentials)',
        correlationId: params.correlationId,
      });
      logger.warn('sign_in_failure', {
        correlationId: params.correlationId,
        failureCategory: 'invalid_password',
      });
      throw new AppError(401, 'INVALID_CREDENTIALS', genericError);
    }

    // Opportunistic cleanup of expired sessions
    sessionRepository.deleteExpired(Date.now());

    const token = issueSession(user.id, params.tenantId, user.role);
    auditRepository.append({
      tenantId: params.tenantId,
      actorId: user.id,
      actorCampusId: user.campus_id,
      actorRole: user.role,
      actionType: 'LOGIN_SUCCESS',
      targetType: 'user',
      targetId: user.campus_id,
      summary: 'Signed in to campus portal',
      correlationId: params.correlationId,
    });
    logger.info('sign_in_success', {
      correlationId: params.correlationId,
      role: user.role,
      method: user.role === 'admin' && envAdminPasscode ? 'admin_passcode' : 'password',
    });

    return {
      token,
      user: {
        id: user.id,
        tenantId: user.tenant_id,
        campusId: user.campus_id,
        email: user.email,
        role: user.role,
        status: user.status,
      },
    };
  },

  requestRecovery(params: { tenantId: string; identifier: string; correlationId?: string }) {
    if (params.identifier) {
      const user = userRepository.findByIdentifier(params.tenantId, params.identifier);
      if (user && user.status === 'active') {
        const rawToken = generateOpaqueToken();
        const tokenHash = sha256Hex(rawToken);
        const expiresAt = Date.now() + 15 * 60 * 1000;

        recoveryRepository.deleteExpired(Date.now());
        recoveryRepository.createToken({
          tokenHash,
          tenantId: params.tenantId,
          userId: user.id,
          expiresAt,
        });

        auditRepository.append({
          tenantId: params.tenantId,
          actorId: user.id,
          actorCampusId: user.campus_id,
          actorRole: user.role,
          actionType: 'RECOVERY_REQUESTED',
          targetType: 'user',
          targetId: user.campus_id,
          summary: 'Time-limited account recovery initiated',
          correlationId: params.correlationId,
        });
      }
    }

    return {
      message:
        'If your campus ID is registered, a time-limited recovery link will be sent through your institutional account channel.',
    };
  },

  resetPasswordWithToken(params: {
    tenantId: string;
    token: string;
    password: string;
    correlationId?: string;
  }) {
    const tokenHash = sha256Hex(params.token);
    const now = Date.now();

    return runInTransaction(() => {
      const tokenRow = recoveryRepository.findValidToken(params.tenantId, tokenHash, now);
      if (!tokenRow) {
        throw new AppError(400, 'INVALID_RECOVERY_TOKEN', 'Invalid or expired recovery token.');
      }

      const user = userRepository.findById(params.tenantId, tokenRow.user_id);
      if (!user || user.status !== 'active') {
        throw new AppError(400, 'INVALID_RECOVERY_TOKEN', 'Invalid or expired recovery token.');
      }

      const { hash, salt } = hashPassword(params.password);
      userRepository.updatePassword(params.tenantId, user.id, hash, salt);
      recoveryRepository.markUsed(params.tenantId, tokenHash);
      sessionRepository.deleteByUser(params.tenantId, user.id);

      auditRepository.append({
        tenantId: params.tenantId,
        actorId: user.id,
        actorCampusId: user.campus_id,
        actorRole: user.role,
        actionType: 'PASSWORD_RESET',
        targetType: 'user',
        targetId: user.campus_id,
        summary: 'Completed password reset via recovery token',
        correlationId: params.correlationId,
      });

      return {
        ok: true,
        message: 'Password updated. Please sign in with your new credentials.',
      };
    });
  },

  getCurrentSessionInfo(user: AuthUser) {
    const settings = tenantRepository.getSettings(user.tenantId);
    const configured = settings?.session_timeout_minutes || 30;
    return {
      user,
      sessionTimeoutMinutes: user.role === 'security_guard' ? Math.min(configured, 15) : configured,
    };
  },

  logout(params: { user: AuthUser; sessionTokenHash?: string; correlationId?: string }) {
    if (params.sessionTokenHash) {
      sessionRepository.deleteByTokenHash(params.sessionTokenHash);
    }
    auditRepository.append({
      tenantId: params.user.tenantId,
      actorId: params.user.id,
      actorCampusId: params.user.campusId,
      actorRole: params.user.role,
      actionType: 'LOGOUT',
      targetType: 'user',
      targetId: params.user.campusId,
      summary: 'Signed out of campus portal',
      correlationId: params.correlationId,
    });
    return { ok: true };
  },
};
