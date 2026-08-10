/**
 * A small level-filtered logger, so the terminal shows what the server is
 * doing without pulling in a logging library.
 *
 *   [11:04:19.220] INFO  POST /api/cart/items 201 3ms
 */

import type { LogLevel } from './config.js';

const RANK: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
  silent: 100,
};

export interface Logger {
  debug(message: string, meta?: unknown): void;
  info(message: string, meta?: unknown): void;
  warn(message: string, meta?: unknown): void;
  error(message: string, meta?: unknown): void;
}

function timestamp(): string {
  const now = new Date();
  const pad = (value: number, width = 2) => String(value).padStart(width, '0');
  return `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}.${pad(now.getMilliseconds(), 3)}`;
}

function formatMeta(meta: unknown): string {
  if (meta === undefined) return '';
  if (meta instanceof Error) return ` ${meta.name}: ${meta.message}`;
  if (typeof meta === 'string') return ` ${meta}`;
  try {
    return ` ${JSON.stringify(meta)}`;
  } catch {
    return ' [unserializable]';
  }
}

export function createLogger(level: LogLevel): Logger {
  const threshold = RANK[level];

  function emit(lineLevel: Exclude<LogLevel, 'silent'>, message: string, meta?: unknown): void {
    if (RANK[lineLevel] < threshold) return;

    const line = `[${timestamp()}] ${lineLevel.toUpperCase().padEnd(5)} ${message}${formatMeta(meta)}`;
    if (lineLevel === 'error' || lineLevel === 'warn') {
      process.stderr.write(`${line}\n`);
    } else {
      process.stdout.write(`${line}\n`);
    }
  }

  return {
    debug: (message, meta) => emit('debug', message, meta),
    info: (message, meta) => emit('info', message, meta),
    warn: (message, meta) => emit('warn', message, meta),
    error: (message, meta) => emit('error', message, meta),
  };
}

/** Discards everything. Used by the tests. */
export const nullLogger: Logger = {
  debug: () => {},
  info: () => {},
  warn: () => {},
  error: () => {},
};
