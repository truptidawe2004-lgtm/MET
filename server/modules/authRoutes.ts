import { Router } from 'express';
import { authController } from '../controllers/authController.ts';
import { sanitizeText } from '../lib/security.ts';
import { requireAuth } from '../middleware/auth.ts';
import { rateLimitMiddleware } from '../middleware/rateLimit.ts';

export const authRouter = Router();

const setupAdminLimiter = rateLimitMiddleware({
  prefix: 'setup-admin',
  maxRequests: 10,
  windowMs: 15 * 60 * 1000,
  message: 'Too many setup attempts. Please wait a few minutes before trying again.',
});

const registerLimiter = rateLimitMiddleware({
  prefix: 'register',
  maxRequests: 15,
  windowMs: 10 * 60 * 1000,
  message: 'Too many requests. Please wait a few minutes and try again.',
});

const loginIpLimiter = rateLimitMiddleware({
  prefix: 'login-ip',
  maxRequests: 30,
  windowMs: 10 * 60 * 1000,
  message: 'Too many sign-in attempts. Please wait a few minutes before trying again.',
});

const loginIdentifierLimiter = rateLimitMiddleware({
  prefix: 'login',
  maxRequests: 10,
  windowMs: 10 * 60 * 1000,
  message: 'Too many sign-in attempts. Please wait a few minutes before trying again.',
  keyFn: (req) => {
    const ip = req.ip || 'unknown';
    const identifier = sanitizeText(req.body?.campusId).toLowerCase() || 'blank';
    return `${ip}:${identifier}`;
  },
});

const recoverLimiter = rateLimitMiddleware({
  prefix: 'recover',
  maxRequests: 5,
  windowMs: 15 * 60 * 1000,
  message: 'Too many recovery requests. Please wait before trying again.',
});

const resetPasswordLimiter = rateLimitMiddleware({
  prefix: 'reset-password',
  maxRequests: 10,
  windowMs: 15 * 60 * 1000,
  message: 'Too many password reset attempts. Please wait before trying again.',
});

authRouter.get('/bootstrap-status', authController.bootstrapStatus);
authRouter.post('/setup-admin', setupAdminLimiter, authController.setupAdmin);
authRouter.post('/register', registerLimiter, authController.register);
authRouter.post('/login', loginIpLimiter, loginIdentifierLimiter, authController.login);
authRouter.post('/recover', recoverLimiter, authController.recover);
authRouter.post('/reset-password', resetPasswordLimiter, authController.resetPassword);
authRouter.get('/me', requireAuth, authController.me);
authRouter.post('/logout', requireAuth, authController.logout);
