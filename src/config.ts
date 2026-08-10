/**
 * Configuration, read from environment variables at startup.
 *
 * Every setting has a default that makes `npm start` work with no setup.
 */

export type LogLevel = 'debug' | 'info' | 'warn' | 'error' | 'silent';

const LOG_LEVELS: readonly LogLevel[] = ['debug', 'info', 'warn', 'error', 'silent'];

export interface AppConfig {
  port: number;
  host: string;
  logLevel: LogLevel;
  /** Sales tax applied to the discounted subtotal. */
  taxPercent: number;
  /** Orders at or above this subtotal ship free. */
  freeShippingThresholdCents: number;
  /** Flat shipping charge below the free-shipping threshold. */
  shippingFlatCents: number;
  /** Most of any single product allowed in the cart. */
  maxQuantityPerItem: number;
}

function readInt(name: string, fallback: number, min: number, max: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === '') return fallback;

  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed)) {
    throw new Error(`Config ${name}: expected an integer, got ${JSON.stringify(raw)}`);
  }
  if (parsed < min || parsed > max) {
    throw new Error(`Config ${name}: expected ${min}..${max}, got ${parsed}`);
  }
  return parsed;
}

function readString(name: string, fallback: string): string {
  const raw = process.env[name];
  return raw === undefined || raw.trim() === '' ? fallback : raw.trim();
}

function readLogLevel(name: string, fallback: LogLevel): LogLevel {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === '') return fallback;

  const candidate = raw.trim().toLowerCase() as LogLevel;
  if (!LOG_LEVELS.includes(candidate)) {
    throw new Error(`Config ${name}: expected one of ${LOG_LEVELS.join('|')}, got ${raw}`);
  }
  return candidate;
}

export function loadConfig(): AppConfig {
  return {
    port: readInt('PORT', 3000, 1, 65535),
    host: readString('HOST', '127.0.0.1'),
    logLevel: readLogLevel('LOG_LEVEL', 'info'),
    // 10% tax and a flat $5.00 shipping charge, so any total in the shop can
    // be checked in your head.
    taxPercent: readInt('STORE_TAX_PERCENT', 10, 0, 100),
    freeShippingThresholdCents: readInt('STORE_FREE_SHIPPING_CENTS', 5000, 0, 1_000_000),
    shippingFlatCents: readInt('STORE_SHIPPING_CENTS', 500, 0, 100_000),
    maxQuantityPerItem: readInt('STORE_MAX_QUANTITY', 99, 1, 1000),
  };
}

export const config: AppConfig = loadConfig();
