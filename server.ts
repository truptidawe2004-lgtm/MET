import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { createApiApp } from './server/app.ts';
import { getEnvConfig } from './server/config/env.ts';
import { logger } from './server/config/logger.ts';
import { errorHandler } from './server/middleware/errorHandler.ts';

async function startServer() {
  const app = createApiApp();
  const env = getEnvConfig();

  if (!env.isProduction) {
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

  app.use(errorHandler);

  app.listen(env.port, '0.0.0.0', () => {
    logger.info('server_started', {
      port: env.port,
      nodeEnv: env.nodeEnv,
    });
    console.log(`MET Campus Voice server listening on port ${env.port}`);
  });
}

startServer().catch((err) => {
  logger.error('server_start_failed', {
    errorMessage: err instanceof Error ? err.message : 'Unknown error',
  });
  process.exit(1);
});
