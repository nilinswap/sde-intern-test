/**
 * Product, checkout and order routes, plus health.
 *
 *   GET  /health
 *   GET  /api/products            list, with category / search / stock filters
 *   GET  /api/products/:id        one product
 *   GET  /api/coupons             the codes on offer (handy for the demo)
 *   POST /api/checkout            turn the cart into an order
 *   GET  /api/orders              order history, newest first
 *   GET  /api/orders/:id          one order
 */

import { Router } from 'express';
import type { Request, Response } from 'express';
import type { AppConfig } from '../config.js';
import { NotFoundError } from '../errors.js';
import type { Catalog } from '../data/catalog.js';
import { allCoupons } from '../data/catalog.js';
import type { Cart } from '../domain/cart.js';
import { checkout, type OrderStore } from '../domain/orders.js';
import { validateProductQuery } from '../domain/validation.js';
import { toCouponDto, toOrderDto, toProductDto } from './serializers.js';

export interface ShopRoutesDeps {
  cart: Cart;
  catalog: Catalog;
  orders: OrderStore;
  config: AppConfig;
  version: string;
}

export function createShopRoutes(deps: ShopRoutesDeps): Router {
  const { cart, catalog, orders, config, version } = deps;
  const router = Router();

  router.get('/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      version,
      products: catalog.all().length,
      orders: orders.count(),
      cartLines: cart.lineCount(),
    });
  });

  router.get('/api/products', (req: Request, res: Response) => {
    const query = validateProductQuery(req.query);
    const products = catalog.list(query);

    res.json({
      items: products.map(toProductDto),
      total: products.length,
    });
  });

  router.get('/api/products/:id', (req: Request, res: Response) => {
    const id = req.params.id ?? '';
    const product = catalog.get(id);
    if (!product) throw new NotFoundError('Product', id);

    res.json({ product: toProductDto(product) });
  });

  router.get('/api/coupons', (_req: Request, res: Response) => {
    res.json({ items: allCoupons().map((coupon) => toCouponDto(coupon, false)) });
  });

  /**
   * Checkout.
   *
   * Returns 201 with the created order. A failure here (empty cart, or not
   * enough stock) is a 409 and must leave the cart exactly as it was.
   */
  router.post('/api/checkout', (_req: Request, res: Response) => {
    const order = checkout({ cart, catalog, orders, config });
    res.status(201).json({ order: toOrderDto(order) });
  });

  router.get('/api/orders', (_req: Request, res: Response) => {
    const all = orders.all();
    res.json({ items: all.map(toOrderDto), total: all.length });
  });

  router.get('/api/orders/:id', (req: Request, res: Response) => {
    const id = req.params.id ?? '';
    const order = orders.get(id);
    if (!order) throw new NotFoundError('Order', id);

    res.json({ order: toOrderDto(order) });
  });

  return router;
}
