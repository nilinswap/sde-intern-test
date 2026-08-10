/**
 * Checkout and order history.
 *
 * Checkout is the only operation in the shop that changes more than one thing
 * at once: it creates an order, reduces stock, and empties the cart. Those
 * three have to happen together or not at all.
 *
 * So the order of operations is deliberate:
 *
 *   1. work out the lines
 *   2. refuse an empty cart
 *   3. check every line against stock   <- can still fail
 *   4. ...only now start changing things
 *
 * Nothing is mutated until every check has passed. A checkout that fails must
 * leave the customer exactly where they were, with their cart intact — losing
 * someone's cart because their order failed is a good way to lose the sale.
 */

import { ConflictError } from '../errors.js';
import type { AppConfig } from '../config.js';
import type { Catalog } from '../data/catalog.js';
import type { Cart } from './cart.js';
import { computeTotals, countItems, priceLines } from './pricing.js';
import type { Order, PricedLine } from '../types.js';

let orderCounter = 1000;

function nextOrderId(): string {
  orderCounter += 1;
  return `ord_${orderCounter}`;
}

/** One line that cannot be fulfilled, and why. */
export interface StockProblem {
  productId: string;
  productName: string;
  requested: number;
  available: number;
}

/** Returns every line the shop cannot currently fulfil. */
export function findStockProblems(lines: readonly PricedLine[]): StockProblem[] {
  const problems: StockProblem[] = [];

  for (const line of lines) {
    if (line.quantity > line.product.stock) {
      problems.push({
        productId: line.product.id,
        productName: line.product.name,
        requested: line.quantity,
        available: line.product.stock,
      });
    }
  }

  return problems;
}

export class OrderStore {
  private readonly orders: Order[] = [];

  add(order: Order): void {
    this.orders.push(order);
  }

  get(id: string): Order | undefined {
    return this.orders.find((order) => order.id === id);
  }

  /** Newest first. */
  all(): Order[] {
    return [...this.orders].reverse();
  }

  count(): number {
    return this.orders.length;
  }
}

export interface CheckoutDeps {
  cart: Cart;
  catalog: Catalog;
  orders: OrderStore;
  config: AppConfig;
}

/**
 * Turns the cart into an order.
 *
 * Throws `ConflictError` if the cart is empty or any line exceeds stock — in
 * both cases without having changed anything.
 */
export function checkout({ cart, catalog, orders, config }: CheckoutDeps): Order {
  const lines = priceLines(cart.getItems(), catalog);

  if (lines.length === 0) {
    throw new ConflictError('Your cart is empty');
  }

  // Grab what the order needs before the cart goes away.
  const coupon = cart.getCoupon();
  const couponCode = cart.getCouponCode();

  // Empty the cart up front so a double-click on Checkout cannot submit the
  // same order twice.
  cart.clear();

  const problems = findStockProblems(lines);
  if (problems.length > 0) {
    const summary = problems
      .map((problem) => `${problem.productName} (wanted ${problem.requested}, ${problem.available} left)`)
      .join(', ');

    throw new ConflictError(`Not enough stock for: ${summary}`, { problems });
  }

  // Every check has passed. From here on we are committing.
  const order: Order = {
    id: nextOrderId(),
    createdAt: Date.now(),
    lines,
    totals: computeTotals(lines, coupon, config),
    couponCode,
    itemCount: countItems(lines),
  };

  orders.add(order);

  for (const line of lines) {
    catalog.reduceStock(line.product.id, line.quantity);
  }

  return order;
}
