/**
 * Wire formats.
 *
 * Internal types are not sent to clients as-is. Every money value goes out
 * twice: the raw integer cents (`priceCents`) for anything that needs to do
 * maths, and a preformatted display string (`price`) so the UI never has to
 * reimplement currency formatting.
 */

import { formatCents } from '../money.js';
import type { Coupon, Order, PricedLine, Product, Totals } from '../types.js';

export interface ProductDto {
  id: string;
  name: string;
  emoji: string;
  category: string;
  priceCents: number;
  price: string;
  stock: number;
  inStock: boolean;
}

export function toProductDto(product: Product): ProductDto {
  return {
    id: product.id,
    name: product.name,
    emoji: product.emoji,
    category: product.category,
    priceCents: product.priceCents,
    price: formatCents(product.priceCents),
    stock: product.stock,
    inStock: product.stock > 0,
  };
}

export interface LineDto {
  productId: string;
  name: string;
  emoji: string;
  quantity: number;
  unitPriceCents: number;
  unitPrice: string;
  lineTotalCents: number;
  lineTotal: string;
  /** Stock left on the shelf, so the UI can warn before checkout. */
  stock: number;
}

export function toLineDto(line: PricedLine): LineDto {
  return {
    productId: line.product.id,
    name: line.product.name,
    emoji: line.product.emoji,
    quantity: line.quantity,
    unitPriceCents: line.unitPriceCents,
    unitPrice: formatCents(line.unitPriceCents),
    lineTotalCents: line.lineTotalCents,
    lineTotal: formatCents(line.lineTotalCents),
    stock: line.product.stock,
  };
}

export interface TotalsDto {
  subtotalCents: number;
  subtotal: string;
  discountCents: number;
  discount: string;
  shippingCents: number;
  shipping: string;
  taxCents: number;
  tax: string;
  totalCents: number;
  total: string;
}

export function toTotalsDto(totals: Totals): TotalsDto {
  return {
    subtotalCents: totals.subtotalCents,
    subtotal: formatCents(totals.subtotalCents),
    discountCents: totals.discountCents,
    discount: formatCents(totals.discountCents),
    shippingCents: totals.shippingCents,
    shipping: totals.shippingCents === 0 ? 'Free' : formatCents(totals.shippingCents),
    taxCents: totals.taxCents,
    tax: formatCents(totals.taxCents),
    totalCents: totals.totalCents,
    total: formatCents(totals.totalCents),
  };
}

export interface CouponDto {
  code: string;
  description: string;
  minSpendCents: number;
  /** False when the cart has not yet reached the coupon's minimum spend. */
  applied: boolean;
}

export function toCouponDto(coupon: Coupon, applied: boolean): CouponDto {
  return {
    code: coupon.code,
    description: coupon.description,
    minSpendCents: coupon.minSpendCents,
    applied,
  };
}

export interface OrderDto {
  id: string;
  createdAt: string;
  itemCount: number;
  couponCode: string | null;
  lines: LineDto[];
  totals: TotalsDto;
}

export function toOrderDto(order: Order): OrderDto {
  return {
    id: order.id,
    createdAt: new Date(order.createdAt).toISOString(),
    itemCount: order.itemCount,
    couponCode: order.couponCode,
    lines: order.lines.map(toLineDto),
    totals: toTotalsDto(order.totals),
  };
}
