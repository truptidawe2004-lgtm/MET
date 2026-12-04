import type { NextFunction, Request, Response } from 'express';
import { logger } from '../config/logger.ts';
import { AppError, formatErrorResponse } from '../lib/errors.ts';
import type { AuthedRequest } from './auth.ts';

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  const authedReq = req as AuthedRequest;
  const correlationId = authedReq.correlationId;

  if (res.headersSent) return;

  if (err instanceof AppError) {
    if (err.retryAfterSec) {
      res.setHeader('Retry-After', String(err.retryAfterSec));
    }
    if (err.status >= 500) {
      logger.error('app_error', { correlationId, path: req.originalUrl, method: req.method, status: err.status, code: err.code });
    }
    return res.status(err.status).json(formatErrorResponse(err.message, err.code, err.fieldErrors));
  }

  // Handle malformed JSON bodies from express.json()
  if (
    err instanceof SyntaxError &&
    typeof (err as { status?: number }).status === 'number' &&
    (err as { status?: number }).status === 400
  ) {
    logger.warn('invalid_json_body', { correlationId, path: req.originalUrl, method: req.method });
    return res
      .status(400)
      .json(formatErrorResponse('Malformed JSON request body.', 'INVALID_JSON'));
  }

  logger.error('unhandled_server_error', {
    correlationId,
    path: req.originalUrl,
    method: req.method,
    errorMessage: err instanceof Error ? err.message : 'Unknown error',
  });

  return res.status(503).json(
    formatErrorResponse(
      'The campus complaint portal could not reach its records right now. No data was lost; please retry in a moment.',
      'SERVICE_UNAVAILABLE'
    )
  );
}
