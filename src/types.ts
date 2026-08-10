/**
 * Shared types for Corner Store.
 *
 * Every money value in this codebase is an integer number of **cents**. There
 * are no floating-point prices anywhere, because `0.1 + 0.2 !== 0.3` and a
 * store that is a penny out on every third order is a store with a bug.
 * See `src/money.ts` for the helpers.
 */

export type Category = 'bakery' | 'dairy' | 'pantry' | 'produce' | 'drinks' | 'treats';

export const CATEGORIES: readonly Category[] = [
  'bakery',
  'dairy',
  'pantry',
  'produce',
  'drinks',
  'treats',
];

export interface Product {
  id: string;
  name: string;
  /** Single character used as the product image, so there are no assets. */
  emoji: string;
  priceCents: number;
  category: Category;
  /** How many are on the shelf. Checked at checkout, not when adding. */
  stock: number;
}

/** What the cart actually stores: a product id and how many of it. */
export interface CartItem {
  productId: string;
  quantity: number;
}

export type CouponKind = 'percent' | 'fixed';

export interface Coupon {
  code: string;
  kind: CouponKind;
  /** Percent off (1-100) for `percent`, or cents off for `fixed`. */
  value: number;
  /** The coupon does nothing below this subtotal. */
  minSpendCents: number;
  description: string;
}

/** A cart line with its product resolved and its line total worked out. */
export interface PricedLine {
  product: Product;
  quantity: number;
  unitPriceCents: number;
  /** unitPriceCents * quantity */
  lineTotalCents: number;
}

/**
 * The money breakdown for a cart or an order.
 *
 * total = subtotal - discount + shipping + tax
 */
export interface Totals {
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  taxCents: number;
  totalCents: number;
}

export interface Order {
  id: string;
  createdAt: number;
  lines: PricedLine[];
  totals: Totals;
  couponCode: string | null;
  itemCount: number;
}

/** Query parameters accepted by `GET /api/products`. */
export interface ProductQuery {
  category?: Category;
  /** Case-insensitive substring match on the product name. */
  search?: string;
  /** Hide anything with zero stock. */
  inStockOnly: boolean;
}
