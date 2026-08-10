/**
 * The shop's inventory and coupons.
 *
 * Static data, held in memory. Stock is mutable — checkout decrements it — so
 * restarting the server resets the shop to this state.
 *
 * A few items are deliberately low or out of stock. Stock is **not** checked
 * when you add to the cart, only at checkout, because in a real shop stock
 * moves while you are shopping. That is what makes it possible to build a cart
 * that cannot be checked out.
 */

import type { Coupon, Product, ProductQuery } from '../types.js';

/**
 * Prices are all whole dollars on purpose. This is a demo shop, and a total
 * you can check in your head is worth more here than a realistic one.
 */
const CATALOG: Product[] = [
  { id: 'sourdough', name: 'Sourdough Loaf', emoji: '🍞', priceCents: 600, category: 'bakery', stock: 0 },
  { id: 'croissant', name: 'Butter Croissant', emoji: '🥐', priceCents: 300, category: 'bakery', stock: 14 },
  { id: 'eggs', name: 'Free-Range Eggs (12)', emoji: '🥚', priceCents: 400, category: 'dairy', stock: 24 },
  { id: 'cheddar', name: 'Aged Cheddar', emoji: '🧀', priceCents: 900, category: 'dairy', stock: 6 },
  { id: 'butter', name: 'Salted Butter', emoji: '🧈', priceCents: 500, category: 'dairy', stock: 11 },
  { id: 'olive-oil', name: 'Olive Oil 500ml', emoji: '🫒', priceCents: 1800, category: 'pantry', stock: 5 },
  { id: 'pasta', name: 'Bronze-Cut Pasta', emoji: '🍝', priceCents: 300, category: 'pantry', stock: 40 },
  { id: 'honey', name: 'Wildflower Honey', emoji: '🍯', priceCents: 1100, category: 'pantry', stock: 3 },
  { id: 'tomatoes', name: 'Vine Tomatoes', emoji: '🍅', priceCents: 200, category: 'produce', stock: 30 },
  { id: 'bananas', name: 'Bananas (bunch)', emoji: '🍌', priceCents: 200, category: 'produce', stock: 50 },
  { id: 'coffee', name: 'Cold Brew Coffee', emoji: '☕', priceCents: 1200, category: 'drinks', stock: 8 },
  { id: 'orange-juice', name: 'Orange Juice 1L', emoji: '🧃', priceCents: 500, category: 'drinks', stock: 12 },
  { id: 'chocolate', name: 'Dark Chocolate 70%', emoji: '🍫', priceCents: 400, category: 'treats', stock: 2 },
  { id: 'ice-cream', name: 'Vanilla Ice Cream', emoji: '🍨', priceCents: 700, category: 'treats', stock: 4 },
];

const COUPONS: Coupon[] = [
  {
    code: 'SAVE10',
    kind: 'percent',
    value: 10,
    minSpendCents: 2000,
    description: '10% off orders over $20.00',
  },
  {
    code: 'FIVER',
    kind: 'fixed',
    value: 500,
    minSpendCents: 2500,
    description: '$5.00 off orders over $25.00',
  },
  {
    code: 'BIGSPEND',
    kind: 'percent',
    value: 25,
    minSpendCents: 10000,
    description: '25% off orders over $100.00',
  },
];

/**
 * The live catalogue.
 *
 * A class rather than loose functions so tests can build a fresh shop with
 * known stock instead of sharing (and slowly draining) one global.
 */
export class Catalog {
  private readonly products: Map<string, Product>;

  constructor(products: readonly Product[] = CATALOG) {
    // Deep copy, so mutating stock never edits the module-level template.
    this.products = new Map(products.map((product) => [product.id, { ...product }]));
  }

  get(id: string): Product | undefined {
    const product = this.products.get(id);
    return product ? { ...product } : undefined;
  }

  has(id: string): boolean {
    return this.products.has(id);
  }

  all(): Product[] {
    return [...this.products.values()].map((product) => ({ ...product }));
  }

  list(query: ProductQuery): Product[] {
    let items = this.all();

    if (query.category) {
      items = items.filter((product) => product.category === query.category);
    }
    if (query.search) {
      const needle = query.search.toLowerCase();
      items = items.filter((product) => product.name.toLowerCase().includes(needle));
    }
    if (query.inStockOnly) {
      items = items.filter((product) => product.stock > 0);
    }

    return items.sort((a, b) => a.name.localeCompare(b.name));
  }

  /** Reduces stock. Only called once an order is definitely going through. */
  reduceStock(productId: string, quantity: number): void {
    const product = this.products.get(productId);
    if (!product) return;
    product.stock = Math.max(0, product.stock - quantity);
  }

  /** Test helper: puts a specific product's stock at a known value. */
  setStock(productId: string, stock: number): void {
    const product = this.products.get(productId);
    if (product) product.stock = stock;
  }
}

export function findCoupon(code: string): Coupon | undefined {
  const normalized = code.trim().toUpperCase();
  return COUPONS.find((coupon) => coupon.code === normalized);
}

export function allCoupons(): Coupon[] {
  return COUPONS.map((coupon) => ({ ...coupon }));
}
