import path from 'node:path';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error' | 'silent';

function parseTrustProxy(raw: string | undefined): boolean | number | string {
  const val = (raw || '').trim();
  if (!val) return 'loopback';
  if (val === 'true') return true;
  if (val === 'false') return false;
  if (/^\d+$/.test(val)) return Number.parseInt(val, 10);
  return val;
}

export function getEnvConfig() {
  const portRaw = Number(process.env.PORT || 3000);
  const port = Number.isFinite(portRaw) && portRaw > 0 && portRaw <= 65535 ? portRaw : 3000;
  const nodeEnv = process.env.NODE_ENV === 'production' ? 'production' : process.env.NODE_ENV === 'test' ? 'test' : 'development';
  const dbPath = (process.env.DB_PATH || '').trim() || path.resolve(process.cwd(), 'data', 'met_campus_voice.db');
  const corsOrigins = (process.env.CORS_ORIGIN || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  const logLevel = (process.env.LOG_LEVEL || (nodeEnv === 'test' ? 'warn' : 'info')) as LogLevel;
  const trustProxy = parseTrustProxy(process.env.TRUST_PROXY);

  return {
    port,
    nodeEnv,
    isProduction: nodeEnv === 'production',
    isTest: nodeEnv === 'test',
    dbPath,
    corsOrigins,
    logLevel,
    trustProxy,
  };
}

export function getAdminPasscode(): string {
  return (process.env.ADMIN_PASSCODE || '').trim();
}
