import type { Response } from 'express';
import { TENANT_ID } from '../db/database.ts';
import type { AuthedRequest } from '../middleware/auth.ts';
import { complaintService } from '../services/complaintService.ts';
import { validateBoardQuery } from '../validators/complaintValidator.ts';

export const complaintController = {
  listBoard(req: AuthedRequest, res: Response) {
    const tenantId = req.tenantId || TENANT_ID;
    const filters = validateBoardQuery(req.query as Record<string, unknown>);
    const result = complaintService.listPermittedBoard({
      tenantId,
      authUser: req.authUser,
      ...filters,
      correlationId: req.correlationId,
    });
    res.json(result);
  },

  listMine(req: AuthedRequest, res: Response) {
    const result = complaintService.listMyComplaints(req.authUser!);
    res.json(result);
  },

  create(req: AuthedRequest, res: Response) {
    const result = complaintService.createComplaint({
      user: req.authUser!,
      body: req.body,
      correlationId: req.correlationId,
    });
    res.status(result.duplicatePrevented ? 200 : 201).json(result);
  },
};
