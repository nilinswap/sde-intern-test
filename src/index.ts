/**
 * Process entry point.
 *
 * Builds the object graph, starts the HTTP listener, handles shutdown.
 */

import { config } from './config.js';
import { createLogger } from './logger.js';
import { Catalog } from './data/catalog.js';
import { Cart } from './domain/cart.js';
import { OrderStore } from './domain/orders.js';
import { createApp, VERSION } from './server.js';

const logger = createLogger(config.logLevel);

const catalog = new Catalog();
const cart = new Cart(catalog, config);
const orders = new OrderStore();

const app = createApp({ cart, catalog, orders, config, logger });

const server = app.listen(config.port, config.host, () => {
  const base = `http://${config.host}:${config.port}`;
  logger.info(`Corner Store ${VERSION} listening on ${base}`);
  logger.info(`  shop    ${base}/`);
  logger.info(`  health  ${base}/health`);
});

server.on('error', (error: NodeJS.ErrnoException) => {
  if (error.code === 'EADDRINUSE') {
    logger.error(
      `Port ${config.port} is already in use. Stop the other process, or run: PORT=3001 npm start`,
    );
    process.exit(1);
  }
  logger.error('HTTP server error', error);
  process.exit(1);
});

function shutdown(signal: string): void {
  logger.info(`${signal} received, shutting down`);
  server.close(() => process.exit(0));
  // Do not hang forever if a connection refuses to close.
  setTimeout(() => process.exit(0), 2000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
