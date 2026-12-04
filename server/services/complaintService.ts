import { logger } from '../config/logger.ts';
import { formatIST, runInTransaction } from '../db/database.ts';
import { AppError } from '../lib/errors.ts';
import type { AuthUser } from '../middleware/auth.ts';
import { auditRepository } from '../repositories/auditRepository.ts';
import { complaintRepository } from '../repositories/complaintRepository.ts';
import { tenantRepository } from '../repositories/tenantRepository.ts';
import {
  validateComplaintFields,
  validateSubmissionToken,
  type DateRangeFilter,
} from '../validators/complaintValidator.ts';

export const complaintService = {
  listPermittedBoard(params: {
    tenantId: string;
    authUser?: AuthUser;
    category: string;
    search: string;
    dateRange: DateRangeFilter;
    page: number;
    limit: number;
    correlationId?: string;
  }) {
    const settings = tenantRepository.getSettings(params.tenantId);
    const allowPublic = Boolean(settings?.allow_public_board_read ?? 1);

    if (!allowPublic && !params.authUser) {
      throw new AppError(
        401,
        'AUTH_REQUIRED',
        'Please sign in with your MET campus account to view permitted complaint records.'
      );
    }

    const now = Date.now();
    let minCreatedAtMs: number | undefined;
    if (params.dateRange === 'today') {
      minCreatedAtMs = now - 24 * 60 * 60 * 1000;
    } else if (params.dateRange === '7d') {
      minCreatedAtMs = now - 7 * 24 * 60 * 60 * 1000;
    } else if (params.dateRange === '30d') {
      minCreatedAtMs = now - 30 * 24 * 60 * 60 * 1000;
    }

    const offset = (params.page - 1) * params.limit;
    const { total, rows } = complaintRepository.findApprovedBoard(params.tenantId, {
      category: params.category,
      search: params.search,
      minCreatedAtMs,
      limit: params.limit,
      offset,
    });
    const totalPages = Math.max(1, Math.ceil(total / params.limit));
    const categories = tenantRepository.listActiveCategories(params.tenantId);

    logger.debug('complaint_board_view', {
      correlationId: params.correlationId,
      role: params.authUser?.role || 'visitor',
      total,
      filtered: Boolean(params.category && params.category !== 'all') || Boolean(params.search) || params.dateRange !== 'all',
    });

    return {
      records: rows.map((r) => ({
        id: r.id,
        referenceCode: r.reference_code,
        category: r.category,
        location: r.location,
        summary: r.summary,
        details: r.details,
        createdAt: r.created_at,
        createdAtMs: r.created_at_ms,
      })),
      total,
      page: params.page,
      totalPages,
      categories,
      audienceScope: params.authUser
        ? `Campus Community (${params.authUser.role.replace('_', ' ')})`
        : 'Campus Community',
    };
  },

  listMyComplaints(user: AuthUser) {
    const rows = complaintRepository.findByCreator(user.tenantId, user.id);
    return {
      records: rows.map((r) => ({
        id: r.id,
        referenceCode: r.reference_code,
        category: r.category,
        location: r.location,
        summary: r.summary,
        details: r.details,
        moderationStatus: r.moderation_status,
        createdAt: r.created_at,
        createdAtMs: r.created_at_ms,
      })),
    };
  },

  createComplaint(params: { user: AuthUser; body: unknown; correlationId?: string }) {
    const { user, body, correlationId } = params;
    const tenantId = user.tenantId;
    const submissionToken = validateSubmissionToken(body);

    const existingBeforeTx = complaintRepository.findBySubmissionToken(tenantId, submissionToken);
    if (existingBeforeTx) {
      if (existingBeforeTx.creator_id !== user.id) {
        throw new AppError(
          409,
          'CONFLICT',
          'Submission token conflict. Please reload the form and submit again.'
        );
      }
      return {
        duplicatePrevented: true,
        record: {
          id: existingBeforeTx.id,
          referenceCode: existingBeforeTx.reference_code,
          category: existingBeforeTx.category,
          location: existingBeforeTx.location,
          summary: existingBeforeTx.summary,
          details: existingBeforeTx.details,
          moderationStatus: existingBeforeTx.moderation_status,
          createdAt: existingBeforeTx.created_at,
          createdAtMs: existingBeforeTx.created_at_ms,
        },
      };
    }

    const payload = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
    const rawCategory = typeof payload.category === 'string' ? payload.category.trim() : '';
    const validCategory = rawCategory
      ? tenantRepository.findActiveCategory(tenantId, rawCategory)
      : undefined;

    const validated = validateComplaintFields(body, validCategory?.name);
    const settings = tenantRepository.getSettings(tenantId);
    const initialStatus = settings?.require_moderation ? 'pending' : 'approved';

    return runInTransaction(() => {
      // Re-check inside BEGIN IMMEDIATE transaction to guarantee atomic idempotency under concurrency
      const existingInTx = complaintRepository.findBySubmissionToken(tenantId, submissionToken);
      if (existingInTx) {
        if (existingInTx.creator_id !== user.id) {
          throw new AppError(
            409,
            'CONFLICT',
            'Submission token conflict. Please reload the form and submit again.'
          );
        }
        return {
          duplicatePrevented: true,
          record: {
            id: existingInTx.id,
            referenceCode: existingInTx.reference_code,
            category: existingInTx.category,
            location: existingInTx.location,
            summary: existingInTx.summary,
            details: existingInTx.details,
            moderationStatus: existingInTx.moderation_status,
            createdAt: existingInTx.created_at,
            createdAtMs: existingInTx.created_at_ms,
          },
        };
      }

      const nowMs = Date.now();
      const createdAt = formatIST(nowMs);
      const istYear = new Intl.DateTimeFormat('en-US', {
        year: 'numeric',
        timeZone: 'Asia/Kolkata',
      }).format(new Date(nowMs));
      const nextNum = complaintRepository.getNextReferenceSequence(tenantId);
      const referenceCode = `CMP-${istYear}-${String(nextNum).padStart(4, '0')}`;

      const newId = complaintRepository.createComplaint({
        tenantId,
        referenceCode,
        creatorId: user.id,
        creatorRole: user.role,
        category: validated.category,
        location: validated.location,
        summary: validated.summary,
        details: validated.details,
        moderationStatus: initialStatus,
        submissionToken,
        createdAt,
        createdAtMs: nowMs,
      });

      auditRepository.append({
        tenantId,
        actorId: user.id,
        actorCampusId: user.campusId,
        actorRole: user.role,
        actionType: 'COMPLAINT_SUBMITTED',
        targetType: 'complaint',
        targetId: referenceCode,
        summary: `Submitted complaint under ${validated.category}`,
        details:
          initialStatus === 'pending'
            ? 'Queued for moderation review'
            : 'Published per campus visibility policy',
        correlationId,
      });

      logger.info('complaint_submit_success', {
        correlationId,
        role: user.role,
        category: validated.category,
      });

      return {
        duplicatePrevented: false,
        record: {
          id: newId,
          referenceCode,
          category: validated.category,
          location: validated.location,
          summary: validated.summary,
          details: validated.details,
          moderationStatus: initialStatus,
          createdAt,
          createdAtMs: nowMs,
        },
      };
    });
  },
};
