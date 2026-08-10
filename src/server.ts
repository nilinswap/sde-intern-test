/**
 * Express wiring.
 *
 * `createApp` takes its dependencies as arguments instead of importing
 * singletons, so tests can build an app around a fresh catalogue and an empty
 * cart without touching the process-wide ones.
 *
 * Middleware order, top to bottom:
 *   access log -> body parser -> static files -> routes -> 404 -> error renderer
 */

import express from 'express';
import type { Express } from 'express';
import { fileURLToPath } from 'node:url';
import type { AppConfig } from './config.js';
import type { Logger } from './logger.js';
import type { Catalog } from './data/catalog.js';
import type { Cart } from './domain/cart.js';
import type { OrderStore } from './domain/orders.js';
import { createCartRoutes } from './routes/cart.js';
import { createShopRoutes } from './routes/shop.js';
import { accessLog, errorHandler, notFoundHandler } from './middleware/core.js';

export const VERSION = '1.0.0';

export interface CreateAppDeps {
  cart: Cart;
  catalog: Catalog;
  orders: OrderStore;
  config: AppConfig;
  logger: Logger;
  /** Set false in tests, which have no use for the UI. */
  serveStatic?: boolean;
}

export function createApp({
  cart,
  catalog,
  orders,
  config,
  logger,
  serveStatic = true,
}: CreateAppDeps): Express {
  const app = express();

  app.set('trust proxy', 'loopback');
  app.disable('x-powered-by');

  app.use(accessLog(logger));
  app.use(express.json({ limit: '32kb' }));

  if (serveStatic) {
    const publicDir = fileURLToPath(new URL('../public/', import.meta.url));
    app.use(express.static(publicDir, { index: 'index.html', maxAge: 0 }));
  }

  app.use(createShopRoutes({ cart, catalog, orders, config, version: VERSION }));

  // NOTE (interview task B): a rate limiter for adding to the cart would mount
  // here, in front of the cart routes.
  app.use('/api/cart', createCartRoutes({ cart, catalog, config }));

  app.use(notFoundHandler());
  app.use(errorHandler(logger));

  return app;
}
