import type { Response } from 'express';
import type { AuthedRequest } from '../middleware/auth.ts';
import { adminService } from '../services/adminService.ts';
import {
  validateCreateUserInput,
  validateModerationInput,
  validatePositiveId,
  validateUpdateSettingsInput,
  validateUpdateUserInput,
} from '../validators/adminValidator.ts';

export const adminController = {
  overview(req: AuthedRequest, res: Response) {
    const result = adminService.getOverview(req.authUser!.tenantId);
    res.json(result);
  },

  moderateComplaint(req: AuthedRequest, res: Response) {
    const complaintId = validatePositiveId(req.params.id, 'complaint ID');
    const { decision, reason } = validateModerationInput(req.body);
    const result = adminService.moderateComplaint({
      admin: req.authUser!,
      complaintId,
      decision,
      reason,
      correlationId: req.correlationId,
    });
    res.json(result);
  },

  createUser(req: AuthedRequest, res: Response) {
    const { campusId, role, email } = validateCreateUserInput(req.body);
    const result = adminService.createUser({
      admin: req.authUser!,
      campusId,
      role,
      email,
      correlationId: req.correlationId,
    });
    res.status(201).json(result);
  },

  updateUser(req: AuthedRequest, res: Response) {
    const userId = validatePositiveId(req.params.id, 'user ID');
    const { status, role } = validateUpdateUserInput(req.body);
    const result = adminService.updateUser({
      admin: req.authUser!,
      userId,
      status,
      role,
      correlationId: req.correlationId,
    });
    res.json(result);
  },

  updateSettings(req: AuthedRequest, res: Response) {
    const patch = validateUpdateSettingsInput(req.body);
    const result = adminService.updateSettings({
      admin: req.authUser!,
      patch,
      correlationId: req.correlationId,
    });
    res.json(result);
  },
};
