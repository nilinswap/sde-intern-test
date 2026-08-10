/**
 * The shopping cart.
 *
 * This is a single-user demo shop, so there is exactly one cart, held in
 * memory. Restarting the server empties it.
 *
 * The cart stores only product ids and quantities — never prices. Prices are
 * looked up fresh from the catalogue every time totals are computed, so a
 * price change is picked up immediately instead of being frozen into the cart
 * at the moment something was added.
 */

import { ConflictError, NotFoundError } from '../errors.js';
import type { AppConfig } from '../config.js';
import type { Catalog } from '../data/catalog.js';
import { findCoupon } from '../data/catalog.js';
import type { CartItem, Coupon } from '../types.js';

export class Cart {
  private items: CartItem[] = [];
  private couponCode: string | null = null;

  constructor(
    private readonly catalog: Catalog,
    private readonly config: AppConfig,
  ) {}

  /** A copy, so callers cannot mutate the cart's internals by accident. */
  getItems(): CartItem[] {
    return this.items.map((item) => ({ ...item }));
  }

  getCouponCode(): string | null {
    return this.couponCode;
  }

  getCoupon(): Coupon | null {
    return this.couponCode ? (findCoupon(this.couponCode) ?? null) : null;
  }

  isEmpty(): boolean {
    return this.items.length === 0;
  }

  /** Number of distinct products in the cart. */
  lineCount(): number {
    return this.items.length;
  }

  private find(productId: string): CartItem | undefined {
    return this.items.find((item) => item.productId === productId);
  }

  /**
   * Adds to the cart. Adding something already in the cart increases its
   * quantity rather than creating a second line.
   *
   * Stock is deliberately not checked here — see `checkout`.
   */
  addItem(productId: string, quantity: number): CartItem {
    if (!this.catalog.has(productId)) {
      throw new NotFoundError('Product', productId);
    }

    const existing = this.find(productId);
    const nextQuantity = (existing?.quantity ?? 0) + quantity;

    if (nextQuantity > this.config.maxQuantityPerItem) {
      throw new ConflictError(
        `Cannot have more than ${this.config.maxQuantityPerItem} of one product in the cart`,
        { productId, requested: nextQuantity, max: this.config.maxQuantityPerItem },
      );
    }

    if (existing) {
      existing.quantity = nextQuantity;
      return { ...existing };
    }

    const created: CartItem = { productId, quantity };
    this.items.push(created);
    return { ...created };
  }

  /**
   * Sets a line to an exact quantity, replacing whatever was there.
   *
   * This is what the quantity stepper in the UI calls: it sends the number it
   * wants the line to end up at, not a delta.
   */
  setQuantity(productId: string, quantity: number): CartItem {
    const existing = this.find(productId);
    if (!existing) {
      throw new NotFoundError('Cart item', productId);
    }

    if (quantity > this.config.maxQuantityPerItem) {
      throw new ConflictError(
        `Cannot have more than ${this.config.maxQuantityPerItem} of one product in the cart`,
        { productId, requested: quantity, max: this.config.maxQuantityPerItem },
      );
    }

    existing.quantity = quantity;
    return { ...existing };
  }

  /** Removes a line entirely. */
  removeItem(productId: string): void {
    const before = this.items.length;
    this.items = this.items.filter((item) => item.productId !== productId);

    if (this.items.length === before) {
      throw new NotFoundError('Cart item', productId);
    }
  }

  /**
   * Applies a coupon code.
   *
   * The code is validated for existence here, but whether it actually reduces
   * anything depends on the subtotal at the time totals are computed — a
   * coupon on a cart below its minimum spend is stored and simply takes off
   * nothing until the cart grows.
   */
  applyCoupon(code: string): Coupon {
    const coupon = findCoupon(code);
    if (!coupon) {
      throw new NotFoundError('Coupon', code.trim().toUpperCase());
    }

    this.couponCode = coupon.code;
    return coupon;
  }

  removeCoupon(): void {
    this.couponCode = null;
  }

  /** Empties the cart and drops any coupon. */
  clear(): void {
    this.items = [];
    this.couponCode = null;
  }
}
