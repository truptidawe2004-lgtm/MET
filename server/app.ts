import express from 'express';
import { getEnvConfig } from './config/env.ts';
import { TENANT_ID } from './db/database.ts';
import { formatErrorResponse } from './lib/errors.ts';
import { resolveTenantContext } from './middleware/auth.ts';
import { errorHandler } from './middleware/errorHandler.ts';
import { adminRouter } from './modules/adminRoutes.ts';
import { authRouter } from './modules/authRoutes.ts';
import { complaintsRouter } from './modules/complaintRoutes.ts';
import { tenantRepository } from './repositories/tenantRepository.ts';

export function createApiApp() {
  const app = express();
  const env = getEnvConfig();

  app.disable('x-powered-by');
  app.set('trust proxy', env.trustProxy);

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    if (env.isProduction) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }

    const origin = req.headers.origin;
    if (origin && env.corsOrigins.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    }

    if (req.method === 'OPTIONS' && origin && env.corsOrigins.includes(origin)) {
      return res.status(204).end();
    }

    next();
  });

  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
    next();
  });

  app.use(express.json({ limit: '64kb' }));
  app.use(resolveTenantContext);

  app.get('/api/health', (_req, res) => {
    try {
      const ok = tenantRepository.checkHealth(TENANT_ID);
      if (!ok) {
        return res
          .status(503)
          .json(
            formatErrorResponse(
              'The campus complaint portal could not reach its records right now.',
              'SERVICE_UNAVAILABLE'
            )
          );
      }
      res.json({ ok: true, tenant: TENANT_ID });
    } catch {
      res
        .status(503)
        .json(
          formatErrorResponse(
            'The campus complaint portal could not reach its records right now.',
            'SERVICE_UNAVAILABLE'
          )
        );
    }
  });

  app.use('/api/auth', authRouter);
  app.use('/api/complaints', complaintsRouter);
  app.use('/api/admin', adminRouter);

  app.use('/api', (_req, res) => {
    res
      .status(404)
      .json(formatErrorResponse('Requested portal endpoint was not found.', 'NOT_FOUND'));
  });

  app.use(errorHandler);

  return app;
}
