import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { checkout, findStockProblems, OrderStore } from '../src/domain/orders.js';
import { priceLines } from '../src/domain/pricing.js';
import { ConflictError } from '../src/errors.js';
import { createHarness, type Harness } from './helpers.js';

describe('findStockProblems', () => {
  it('finds nothing when everything is available', () => {
    const { cart, catalog } = createHarness();
    cart.addItem('apple', 2);

    assert.deepEqual(findStockProblems(priceLines(cart.getItems(), catalog)), []);
  });

  it('reports a line that wants more than the shelf has', () => {
    const { cart, catalog } = createHarness();
    cart.addItem('cheese', 10); // only 3 in stock

    const problems = findStockProblems(priceLines(cart.getItems(), catalog));

    assert.equal(problems.length, 1);
    assert.equal(problems[0].productId, 'cheese');
    assert.equal(problems[0].requested, 10);
    assert.equal(problems[0].available, 3);
  });

  it('reports a product with no stock at all', () => {
    const { cart, catalog } = createHarness();
    cart.addItem('gone', 1);

    const problems = findStockProblems(priceLines(cart.getItems(), catalog));
    assert.equal(problems[0].available, 0);
  });

  it('reports every unfulfillable line, not just the first', () => {
    const { cart, catalog } = createHarness();
    cart.addItem('cheese', 10);
    cart.addItem('gone', 1);
    cart.addItem('apple', 1); // fine

    const problems = findStockProblems(priceLines(cart.getItems(), catalog));
    assert.equal(problems.length, 2);
  });

  it('allows taking exactly the last one', () => {
    const { cart, catalog } = createHarness();
    cart.addItem('cheese', 3); // exactly the stock

    assert.deepEqual(findStockProblems(priceLines(cart.getItems(), catalog)), []);
  });
});

describe('checkout', () => {
  let harness: Harness;

  beforeEach(() => {
    harness = createHarness();
  });

  describe('when it succeeds', () => {
    it('creates an order with the right lines and totals', () => {
      harness.cart.addItem('bread', 2); // 2 x $2.00 = $4.00

      const order = checkout(harness);

      assert.match(order.id, /^ord_/);
      assert.equal(order.lines.length, 1);
      assert.equal(order.itemCount, 2);
      assert.equal(order.totals.subtotalCents, 400);
    });

    it('records the coupon that was applied', () => {
      harness.cart.addItem('cheese', 3); // 3 x $10.00 = $30.00, and exactly the stock
      harness.cart.applyCoupon('SAVE10');

      const order = checkout(harness);

      assert.equal(order.couponCode, 'SAVE10');
      assert.equal(order.totals.discountCents, 300); // 10% of $30.00
    });

    it('reduces stock by the quantity ordered', () => {
      harness.cart.addItem('cheese', 2); // stock 3
      checkout(harness);

      assert.equal(harness.catalog.get('cheese')!.stock, 1);
    });

    it('empties the cart', () => {
      harness.cart.addItem('apple', 1);
      checkout(harness);

      assert.equal(harness.cart.isEmpty(), true);
    });

    it('adds the order to the store', () => {
      harness.cart.addItem('apple', 1);
      const order = checkout(harness);

      assert.equal(harness.orders.count(), 1);
      assert.equal(harness.orders.get(order.id)?.id, order.id);
    });

    it('can be done twice in a row', () => {
      harness.cart.addItem('apple', 1);
      checkout(harness);

      harness.cart.addItem('bread', 1);
      checkout(harness);

      assert.equal(harness.orders.count(), 2);
    });
  });

  describe('when the cart is empty', () => {
    it('throws a conflict', () => {
      assert.throws(() => checkout(harness), ConflictError);
    });

    it('creates no order', () => {
      assert.throws(() => checkout(harness));
      assert.equal(harness.orders.count(), 0);
    });
  });

  describe('when there is not enough stock', () => {
    beforeEach(() => {
      harness.cart.addItem('cheese', 10); // only 3 in stock
    });

    it('throws a conflict naming the product', () => {
      assert.throws(() => checkout(harness), (error: unknown) => {
        assert.ok(error instanceof ConflictError);
        assert.match(error.message, /Cheese/);
        return true;
      });
    });

    it('creates no order', () => {
      assert.throws(() => checkout(harness));
      assert.equal(harness.orders.count(), 0, 'a failed checkout must not produce an order');
    });

    it('does not touch stock', () => {
      assert.throws(() => checkout(harness));
      assert.equal(harness.catalog.get('cheese')!.stock, 3, 'stock must be untouched');
    });
  });
});

describe('OrderStore', () => {
  it('starts empty', () => {
    const store = new OrderStore();
    assert.equal(store.count(), 0);
    assert.deepEqual(store.all(), []);
  });

  it('returns orders newest first', () => {
    const harness = createHarness();

    harness.cart.addItem('apple', 1);
    const first = checkout(harness);

    harness.cart.addItem('bread', 1);
    const second = checkout(harness);

    assert.deepEqual(
      harness.orders.all().map((order) => order.id),
      [second.id, first.id],
    );
  });

  it('returns undefined for an unknown id', () => {
    assert.equal(new OrderStore().get('ord_nope'), undefined);
  });
});
