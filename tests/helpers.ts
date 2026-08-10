/**
 * Shared test fixtures. Not a test file — the runner only picks up
 * `*.test.ts`.
 */

import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { loadConfig, type AppConfig } from '../src/config.js';
import { nullLogger } from '../src/logger.js';
import { Catalog } from '../src/data/catalog.js';
import { Cart } from '../src/domain/cart.js';
import { OrderStore } from '../src/domain/orders.js';
import { createApp } from '../src/server.js';
import type { Product } from '../src/types.js';

export function testConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  return { ...loadConfig(), port: 0, logLevel: 'silent', ...overrides };
}

/**
 * A tiny, predictable catalogue.
 *
 * Prices are chosen so that quantities and percentages give exact whole cents,
 * which keeps the arithmetic in the tests checkable by hand.
 */
export const TEST_PRODUCTS: Product[] = [
  { id: 'apple', name: 'Apple', emoji: '🍎', priceCents: 100, category: 'produce', stock: 10 },
  { id: 'bread', name: 'Bread', emoji: '🍞', priceCents: 200, category: 'bakery', stock: 4 },
  { id: 'cheese', name: 'Cheese', emoji: '🧀', priceCents: 1000, category: 'dairy', stock: 3 },
  { id: 'gone', name: 'Sold Out Thing', emoji: '📦', priceCents: 500, category: 'pantry', stock: 0 },
];

export interface Harness {
  cart: Cart;
  catalog: Catalog;
  orders: OrderStore;
  config: AppConfig;
}

export function createHarness(overrides: Partial<AppConfig> = {}): Harness {
  const config = testConfig(overrides);
  const catalog = new Catalog(TEST_PRODUCTS);
  const cart = new Cart(catalog, config);
  const orders = new OrderStore();
  return { cart, catalog, orders, config };
}

export interface ServerHarness extends Harness {
  baseUrl: string;
  close: () => Promise<void>;
}

/** Boots the full app on an ephemeral port. Remember to `await close()`. */
export async function createServerHarness(
  overrides: Partial<AppConfig> = {},
): Promise<ServerHarness> {
  const harness = createHarness(overrides);

  const app = createApp({
    cart: harness.cart,
    catalog: harness.catalog,
    orders: harness.orders,
    config: harness.config,
    logger: nullLogger,
    serveStatic: false,
  });

  const server: Server = await new Promise((resolve) => {
    const started = app.listen(0, '127.0.0.1', () => resolve(started));
  });

  const { port } = server.address() as AddressInfo;

  return {
    ...harness,
    baseUrl: `http://127.0.0.1:${port}`,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

export async function getJson(url: string): Promise<{ status: number; body: any }> {
  const response = await fetch(url);
  return { status: response.status, body: await response.json() };
}

export async function sendJson(
  method: 'POST' | 'PATCH' | 'DELETE',
  url: string,
  body?: unknown,
): Promise<{ status: number; body: any }> {
  const response = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: response.status, body: await response.json() };
}
