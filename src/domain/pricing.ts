/**
 * All the money maths, in one place.
 *
 * The order of operations matters and is fixed:
 *
 *   subtotal  = sum of (unit price x quantity) for every line
 *   discount  = the coupon, applied ONCE to the subtotal (never per line)
 *   shipping  = flat, unless the subtotal reaches the free-shipping threshold
 *   tax       = taxPercent of (subtotal - discount), so nobody pays tax on a
 *               discount they did not spend
 *   total     = subtotal - discount + shipping + tax
 *
 * Every value is an integer number of cents. Rounding happens only inside
 * `percentOf`, which rounds to the nearest cent.
 */

import type { AppConfig } from '../config.js';
import { clampToZero, percentOf, sumCents } from '../money.js';
import type { Catalog } from '../data/catalog.js';
import type { CartItem, Coupon, PricedLine, Totals } from '../types.js';

/**
 * Resolves cart items into priced lines.
 *
 * Items whose product has vanished from the catalogue are skipped rather than
 * throwing, so a stale cart cannot wedge the whole shop.
 */
export function priceLines(items: readonly CartItem[], catalog: Catalog): PricedLine[] {
  const lines: PricedLine[] = [];

  for (const item of items) {
    const product = catalog.get(item.productId);
    if (!product) continue;

    lines.push({
      product,
      quantity: item.quantity,
      unitPriceCents: product.priceCents,
      lineTotalCents: product.priceCents * item.quantity,
    });
  }

  return lines;
}

/** Sum of every line total. */
export function computeSubtotal(lines: readonly PricedLine[]): number {
  return sumCents(lines.map((line) => line.lineTotalCents));
}

/**
 * Works out what a coupon takes off a given subtotal.
 *
 * Returns 0 when there is no coupon, or when the subtotal has not reached the
 * coupon's minimum spend. A fixed-value coupon never takes off more than the
 * subtotal itself, so a total can never go negative.
 */
export function computeDiscount(subtotalCents: number, coupon: Coupon | null): number {
  if (!coupon) return 0;
  if (subtotalCents < coupon.minSpendCents) return 0;

  if (coupon.kind === 'percent') {
    return percentOf(subtotalCents, coupon.value);
  }
  return Math.min(coupon.value, subtotalCents);
}

/** Free over the threshold, flat rate below it, nothing on an empty cart. */
export function computeShipping(subtotalCents: number, config: AppConfig): number {
  if (subtotalCents === 0) return 0;
  if (subtotalCents >= config.freeShippingThresholdCents) return 0;
  return config.shippingFlatCents;
}

/** Tax applies to what the customer actually spends, after any discount. */
export function computeTax(subtotalCents: number, discountCents: number, config: AppConfig): number {
  const taxable = clampToZero(subtotalCents - discountCents);
  return percentOf(taxable, config.taxPercent);
}

/** The full breakdown for a set of lines. */
export function computeTotals(
  lines: readonly PricedLine[],
  coupon: Coupon | null,
  config: AppConfig,
): Totals {
  const subtotalCents = computeSubtotal(lines);
  const discountCents = computeDiscount(subtotalCents, coupon);
  const shippingCents = computeShipping(subtotalCents, config);
  const taxCents = computeTax(subtotalCents, discountCents, config);

  const totalCents = clampToZero(subtotalCents - discountCents + shippingCents + taxCents);

  return { subtotalCents, discountCents, shippingCents, taxCents, totalCents };
}

/** How many individual units are in the cart, counting quantities. */
export function countItems(lines: readonly PricedLine[]): number {
  return lines.reduce((count, line) => count + line.quantity, 0);
}

/** How much more you would have to spend to get free shipping. */
export function amountUntilFreeShipping(subtotalCents: number, config: AppConfig): number {
  if (subtotalCents >= config.freeShippingThresholdCents) return 0;
  return config.freeShippingThresholdCents - subtotalCents;
}
