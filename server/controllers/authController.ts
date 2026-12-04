import type { Response } from 'express';
import { TENANT_ID } from '../db/database.ts';
import type { AuthedRequest } from '../middleware/auth.ts';
import { authService } from '../services/authService.ts';
import {
  validateLoginInput,
  validateRecoverInput,
  validateRegisterInput,
  validateResetPasswordInput,
  validateSetupAdminInput,
} from '../validators/authValidator.ts';

export const authController = {
  bootstrapStatus(req: AuthedRequest, res: Response) {
    const tenantId = req.tenantId || TENANT_ID;
    const result = authService.getBootstrapStatus(tenantId);
    res.json(result);
  },

  setupAdmin(req: AuthedRequest, res: Response) {
    const tenantId = req.tenantId || TENANT_ID;
    const { campusId, password } = validateSetupAdminInput(req.body);
    const result = authService.setupAdmin({
      tenantId,
      campusId,
      password,
      correlationId: req.correlationId,
    });
    res.status(201).json(result);
  },

  register(req: AuthedRequest, res: Response) {
    const tenantId = req.tenantId || TENANT_ID;
    const { campusId, password, role } = validateRegisterInput(req.body);
    const result = authService.registerCampusUser({
      tenantId,
      campusId,
      password,
      role,
      correlationId: req.correlationId,
    });
    res.status(result.status).json({ token: result.token, user: result.user });
  },

  login(req: AuthedRequest, res: Response) {
    const tenantId = req.tenantId || TENANT_ID;
    const { identifier, password } = validateLoginInput(req.body);
    const result = authService.login({
      tenantId,
      identifier,
      password,
      correlationId: req.correlationId,
    });
    res.json(result);
  },

  recover(req: AuthedRequest, res: Response) {
    const tenantId = req.tenantId || TENANT_ID;
    const { identifier } = validateRecoverInput(req.body);
    const result = authService.requestRecovery({
      tenantId,
      identifier,
      correlationId: req.correlationId,
    });
    res.json(result);
  },

  resetPassword(req: AuthedRequest, res: Response) {
    const tenantId = req.tenantId || TENANT_ID;
    const { token, password } = validateResetPasswordInput(req.body);
    const result = authService.resetPasswordWithToken({
      tenantId,
      token,
      password,
      correlationId: req.correlationId,
    });
    res.json(result);
  },

  me(req: AuthedRequest, res: Response) {
    const result = authService.getCurrentSessionInfo(req.authUser!);
    res.json(result);
  },

  logout(req: AuthedRequest, res: Response) {
    const result = authService.logout({
      user: req.authUser!,
      sessionTokenHash: req.sessionTokenHash,
      correlationId: req.correlationId,
    });
    res.json(result);
  },
};
