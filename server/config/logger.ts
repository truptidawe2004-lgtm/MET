import { getEnvConfig, type LogLevel } from './env.ts';

const LEVEL_RANK: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
  silent: 100,
};

const REDACTED_KEYS = new Set([
  'password',
  'passwordhash',
  'passwordsalt',
  'token',
  'tokenhash',
  'authorization',
  'adminpasscode',
  'secret',
  'apikey',
]);

function redactContext(value: unknown, depth = 0): unknown {
  if (depth > 4 || value === null || value === undefined) return value;
  if (typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.slice(0, 20).map((item) => redactContext(item, depth + 1));

  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    const normalized = k.toLowerCase().replace(/[_-]/g, '');
    if (REDACTED_KEYS.has(normalized)) {
      out[k] = '[REDACTED]';
    } else {
      out[k] = redactContext(v, depth + 1);
    }
  }
  return out;
}

function emit(level: Exclude<LogLevel, 'silent'>, event: string, context?: Record<string, unknown>) {
  const configured = getEnvConfig().logLevel;
  if ((LEVEL_RANK[level] ?? 20) < (LEVEL_RANK[configured] ?? 20)) return;

  const entry = {
    ts: new Date().toISOString(),
    level,
    event,
    ...(context ? (redactContext(context) as Record<string, unknown>) : {}),
  };

  const line = JSON.stringify(entry);
  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else {
    console.log(line);
  }
}

export const logger = {
  debug: (event: string, context?: Record<string, unknown>) => emit('debug', event, context),
  info: (event: string, context?: Record<string, unknown>) => emit('info', event, context),
  warn: (event: string, context?: Record<string, unknown>) => emit('warn', event, context),
  error: (event: string, context?: Record<string, unknown>) => emit('error', event, context),
};
