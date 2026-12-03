import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { db, TENANT_ID } from './server/db/database.ts';
import { resolveTenantContext } from './server/middleware/auth.ts';
import { adminRouter } from './server/modules/adminRoutes.ts';
import { authRouter } from './server/modules/authRoutes.ts';
import { complaintsRouter } from './server/modules/complaintRoutes.ts';

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT || 3000);
  const isProduction = process.env.NODE_ENV === 'production';

  app.set('trust proxy', true);

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  app.use(express.json({ limit: '64kb' }));
  app.use(resolveTenantContext);

  app.get('/api/health', (_req, res) => {
    try {
      db.prepare('SELECT 1 AS ok FROM tenants WHERE tenant_id = ?').get(TENANT_ID);
      res.json({ ok: true, tenant: TENANT_ID });
    } catch {
      res.status(503).json({
        error: 'The campus complaint portal could not reach its records right now.',
        code: 'SERVICE_UNAVAILABLE',
      });
    }
  });

  app.use('/api/auth', authRouter);
  app.use('/api/complaints', complaintsRouter);
  app.use('/api/admin', adminRouter);

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Requested portal endpoint was not found.' });
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('[server error]', err instanceof Error ? err.message : 'Unknown error');
    if (res.headersSent) return;
    res.status(503).json({
      error: 'The campus complaint portal could not reach its records right now. No data was lost; please retry in a moment.',
      code: 'SERVICE_UNAVAILABLE',
    });
  });

  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.resolve(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(503).send('Service temporarily unavailable');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MET Campus Voice server listening on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
