/**
 * Cart routes.
 *
 *   GET    /api/cart                      the cart, priced
 *   POST   /api/cart/items                add a product
 *   PATCH  /api/cart/items/:productId     set a line to an exact quantity
 *   DELETE /api/cart/items/:productId     remove a line
 *   DELETE /api/cart                      empty the cart
 *   POST   /api/cart/coupon               apply a coupon code
 *   DELETE /api/cart/coupon               drop the coupon
 *
 * Handlers stay thin: validate, call the domain, serialize. Every response
 * returns the whole recomputed cart, so the client never has to guess what
 * changed and can just re-render.
 */

import { Router } from 'express';
import type { Request, Response } from 'express';
import type { AppConfig } from '../config.js';
import type { Catalog } from '../data/catalog.js';
import type { Cart } from '../domain/cart.js';
import { validateAddItem, validateCoupon, validateSetQuantity } from '../domain/validation.js';
import { amountUntilFreeShipping, computeTotals, countItems, priceLines } from '../domain/pricing.js';
import { formatCents } from '../money.js';
import { toCouponDto, toLineDto, toTotalsDto } from './serializers.js';

export interface CartRoutesDeps {
  cart: Cart;
  catalog: Catalog;
  config: AppConfig;
}

/**
 * Builds the full cart payload.
 *
 * Everything is derived from the cart's items on every call — no totals are
 * cached anywhere, so they cannot drift out of sync with the lines.
 */
export function buildCartPayload({ cart, catalog, config }: CartRoutesDeps) {
  const lines = priceLines(cart.getItems(), catalog);
  const coupon = cart.getCoupon();
  const totals = computeTotals(lines, coupon, config);

  const untilFreeShipping = amountUntilFreeShipping(totals.subtotalCents, config);

  return {
    lines: lines.map(toLineDto),
    itemCount: countItems(lines),
    lineCount: lines.length,
    totals: toTotalsDto(totals),
    coupon: coupon ? toCouponDto(coupon, totals.discountCents > 0) : null,
    freeShipping: {
      threshold: formatCents(config.freeShippingThresholdCents),
      remainingCents: untilFreeShipping,
      remaining: formatCents(untilFreeShipping),
      qualified: untilFreeShipping === 0 && totals.subtotalCents > 0,
    },
  };
}

export function createCartRoutes(deps: CartRoutesDeps): Router {
  const router = Router();
  const { cart } = deps;

  const respond = (res: Response, status = 200) => res.status(status).json(buildCartPayload(deps));

  router.get('/', (_req: Request, res: Response) => {
    respond(res);
  });

  router.post('/items', (req: Request, res: Response) => {
    const { productId, quantity } = validateAddItem(req.body);
    cart.addItem(productId, quantity);
    respond(res, 201);
  });

  router.patch('/items/:productId', (req: Request, res: Response) => {
    const { quantity } = validateSetQuantity(req.body);
    cart.setQuantity(req.params.productId ?? '', quantity);
    respond(res);
  });

  router.delete('/items/:productId', (req: Request, res: Response) => {
    cart.removeItem(req.params.productId ?? '');
    respond(res);
  });

  router.post('/coupon', (req: Request, res: Response) => {
    const { code } = validateCoupon(req.body);
    cart.applyCoupon(code);
    respond(res);
  });

  router.delete('/coupon', (_req: Request, res: Response) => {
    cart.removeCoupon();
    respond(res);
  });

  router.delete('/', (_req: Request, res: Response) => {
    cart.clear();
    respond(res);
  });

  return router;
}
