import { Router } from 'express';
import { complaintController } from '../controllers/complaintController.ts';
import { attachOptionalAuth, requireAuth, type AuthedRequest } from '../middleware/auth.ts';
import { rateLimitMiddleware } from '../middleware/rateLimit.ts';

export const complaintsRouter = Router();

const submitComplaintLimiter = rateLimitMiddleware({
  prefix: 'submit-complaint',
  maxRequests: 20,
  windowMs: 10 * 60 * 1000,
  message: 'Too many submissions in a short period. Please wait a few minutes and retry.',
  keyFn: (req) => {
    const authed = req as AuthedRequest;
    return authed.authUser ? `${authed.authUser.tenantId}:${authed.authUser.id}` : req.ip || 'unknown';
  },
});

complaintsRouter.get('/', attachOptionalAuth, complaintController.listBoard);
complaintsRouter.get('/mine', requireAuth, complaintController.listMine);
complaintsRouter.post('/', requireAuth, submitComplaintLimiter, complaintController.create);
