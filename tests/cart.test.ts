import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { Cart } from '../src/domain/cart.js';
import { Catalog } from '../src/data/catalog.js';
import { ConflictError, NotFoundError } from '../src/errors.js';
import { TEST_PRODUCTS, testConfig } from './helpers.js';

describe('Cart', () => {
  let cart: Cart;
  const config = testConfig();

  beforeEach(() => {
    cart = new Cart(new Catalog(TEST_PRODUCTS), config);
  });

  describe('addItem', () => {
    it('adds a new line', () => {
      cart.addItem('apple', 2);

      const items = cart.getItems();
      assert.equal(items.length, 1);
      assert.deepEqual(items[0], { productId: 'apple', quantity: 2 });
    });

    it('increases the quantity of an existing line instead of duplicating it', () => {
      cart.addItem('apple', 2);
      cart.addItem('apple', 3);

      const items = cart.getItems();
      assert.equal(items.length, 1, 'should still be one line');
      assert.equal(items[0].quantity, 5);
    });

    it('keeps separate products on separate lines', () => {
      cart.addItem('apple', 1);
      cart.addItem('bread', 1);
      assert.equal(cart.getItems().length, 2);
    });

    it('rejects an unknown product', () => {
      assert.throws(() => cart.addItem('unicorn', 1), NotFoundError);
    });

    it('allows adding more than is in stock, because stock is checked at checkout', () => {
      // 'cheese' only has 3 in stock.
      assert.doesNotThrow(() => cart.addItem('cheese', 10));
      assert.equal(cart.getItems()[0].quantity, 10);
    });

    it('allows adding something with no stock at all', () => {
      assert.doesNotThrow(() => cart.addItem('gone', 1));
    });

    it('refuses to go past the per-item maximum', () => {
      assert.throws(() => cart.addItem('apple', config.maxQuantityPerItem + 1), ConflictError);
    });

    it('counts the existing quantity towards the maximum', () => {
      cart.addItem('apple', config.maxQuantityPerItem);
      assert.throws(() => cart.addItem('apple', 1), ConflictError);
    });
  });

  describe('setQuantity', () => {
    beforeEach(() => {
      cart.addItem('apple', 2);
    });

    it('replaces the quantity rather than adding to it', () => {
      cart.setQuantity('apple', 5);
      assert.equal(cart.getItems()[0].quantity, 5);
    });

    it('can lower the quantity', () => {
      cart.setQuantity('apple', 1);
      assert.equal(cart.getItems()[0].quantity, 1);
    });

    it('is idempotent — setting the same value twice changes nothing', () => {
      cart.setQuantity('apple', 4);
      cart.setQuantity('apple', 4);
      assert.equal(cart.getItems()[0].quantity, 4);
    });

    it('rejects a product that is not in the cart', () => {
      assert.throws(() => cart.setQuantity('bread', 3), NotFoundError);
    });

    it('refuses to go past the per-item maximum', () => {
      assert.throws(() => cart.setQuantity('apple', config.maxQuantityPerItem + 1), ConflictError);
    });
  });

  describe('removeItem', () => {
    it('removes the line', () => {
      cart.addItem('apple', 1);
      cart.addItem('bread', 1);

      cart.removeItem('apple');

      const items = cart.getItems();
      assert.equal(items.length, 1);
      assert.equal(items[0].productId, 'bread');
    });

    it('removes only the requested product', () => {
      cart.addItem('apple', 1);
      cart.addItem('bread', 2);
      cart.addItem('cheese', 3);

      cart.removeItem('bread');

      assert.deepEqual(
        cart.getItems().map((item) => item.productId),
        ['apple', 'cheese'],
      );
    });

    it('rejects a product that is not in the cart', () => {
      assert.throws(() => cart.removeItem('apple'), NotFoundError);
    });
  });

  describe('coupons', () => {
    it('stores a valid code, normalised to upper case', () => {
      cart.applyCoupon('save10');
      assert.equal(cart.getCouponCode(), 'SAVE10');
      assert.equal(cart.getCoupon()?.value, 10);
    });

    it('rejects an unknown code', () => {
      assert.throws(() => cart.applyCoupon('NOPE'), NotFoundError);
    });

    it('replaces an existing coupon rather than stacking', () => {
      cart.applyCoupon('SAVE10');
      cart.applyCoupon('FIVER');
      assert.equal(cart.getCouponCode(), 'FIVER');
    });

    it('accepts a coupon the cart cannot use yet', () => {
      // Nothing in the cart, but the code is real, so it is stored.
      cart.applyCoupon('BIGSPEND');
      assert.equal(cart.getCouponCode(), 'BIGSPEND');
    });

    it('can be removed', () => {
      cart.applyCoupon('SAVE10');
      cart.removeCoupon();
      assert.equal(cart.getCouponCode(), null);
      assert.equal(cart.getCoupon(), null);
    });
  });

  describe('isolation', () => {
    it('does not hand out references to its own items', () => {
      cart.addItem('apple', 1);

      const items = cart.getItems();
      items[0].quantity = 999;

      assert.equal(cart.getItems()[0].quantity, 1, 'mutating the copy must not change the cart');
    });
  });

  describe('clear', () => {
    it('empties the items and drops the coupon', () => {
      cart.addItem('apple', 2);
      cart.applyCoupon('SAVE10');

      cart.clear();

      assert.equal(cart.isEmpty(), true);
      assert.equal(cart.getItems().length, 0);
      assert.equal(cart.getCouponCode(), null);
    });
  });

  it('reports emptiness and line count', () => {
    assert.equal(cart.isEmpty(), true);
    assert.equal(cart.lineCount(), 0);

    cart.addItem('apple', 4);

    assert.equal(cart.isEmpty(), false);
    assert.equal(cart.lineCount(), 1, 'lineCount counts lines, not units');
  });
});
