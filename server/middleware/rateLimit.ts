import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../lib/errors.ts';
import { checkRateLimit } from '../lib/security.ts';

export function rateLimitMiddleware(options: {
  prefix: string;
  maxRequests: number;
  windowMs: number;
  message: string;
  keyFn?: (req: Request) => string;
}) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const ip = req.ip || 'unknown';
    const suffix = options.keyFn ? options.keyFn(req) : ip;
    const key = `${options.prefix}:${suffix}`;
    const result = checkRateLimit(key, options.maxRequests, options.windowMs);
    if (!result.allowed) {
      return next(
        new AppError(429, 'RATE_LIMITED', options.message, {
          retryAfterSec: result.retryAfterSec,
        })
      );
    }
    next();
  };
}
