import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createServerHarness, getJson, sendJson, type ServerHarness } from './helpers.js';

let harness: ServerHarness;
let base: string;

beforeEach(async () => {
  harness = await createServerHarness();
  base = harness.baseUrl;
});

afterEach(async () => {
  await harness.close();
});

const add = (productId: string, quantity = 1) =>
  sendJson('POST', `${base}/api/cart/items`, { productId, quantity });

describe('GET /health', () => {
  it('reports ok', async () => {
    const { status, body } = await getJson(`${base}/health`);
    assert.equal(status, 200);
    assert.equal(body.status, 'ok');
    assert.ok(typeof body.version === 'string');
  });
});

describe('GET /api/products', () => {
  it('lists the catalogue with formatted prices', async () => {
    const { status, body } = await getJson(`${base}/api/products`);

    assert.equal(status, 200);
    assert.equal(body.total, 4);

    const apple = body.items.find((item: { id: string }) => item.id === 'apple');
    assert.equal(apple.price, '$1.00');
    assert.equal(apple.priceCents, 100);
    assert.equal(apple.inStock, true);
  });

  it('marks a zero-stock product as out of stock', async () => {
    const { body } = await getJson(`${base}/api/products`);
    const gone = body.items.find((item: { id: string }) => item.id === 'gone');

    assert.equal(gone.stock, 0);
    assert.equal(gone.inStock, false);
  });

  it('filters by category', async () => {
    const { body } = await getJson(`${base}/api/products?category=dairy`);
    assert.equal(body.total, 1);
    assert.equal(body.items[0].id, 'cheese');
  });

  it('searches by name, case-insensitively', async () => {
    const { body } = await getJson(`${base}/api/products?search=BREA`);
    assert.equal(body.total, 1);
    assert.equal(body.items[0].id, 'bread');
  });

  it('can hide out-of-stock products', async () => {
    const { body } = await getJson(`${base}/api/products?inStockOnly=true`);
    assert.equal(body.total, 3);
  });

  it('rejects an unknown category', async () => {
    const { status, body } = await getJson(`${base}/api/products?category=hardware`);
    assert.equal(status, 400);
    assert.equal(body.error.code, 'VALIDATION_FAILED');
  });
});

describe('GET /api/products/:id', () => {
  it('returns one product', async () => {
    const { status, body } = await getJson(`${base}/api/products/cheese`);
    assert.equal(status, 200);
    assert.equal(body.product.name, 'Cheese');
  });

  it('404s an unknown id', async () => {
    const { status, body } = await getJson(`${base}/api/products/unicorn`);
    assert.equal(status, 404);
    assert.equal(body.error.code, 'NOT_FOUND');
  });
});

describe('POST /api/cart/items', () => {
  it('adds an item and returns the whole cart', async () => {
    const { status, body } = await add('apple', 2);

    assert.equal(status, 201);
    assert.equal(body.lines.length, 1);
    assert.equal(body.lines[0].quantity, 2);
    assert.equal(body.lines[0].lineTotal, '$2.00');
    assert.equal(body.itemCount, 2);
  });

  it('defaults the quantity to 1', async () => {
    const { body } = await sendJson('POST', `${base}/api/cart/items`, { productId: 'apple' });
    assert.equal(body.lines[0].quantity, 1);
  });

  it('merges a repeat add into the existing line', async () => {
    await add('apple', 2);
    const { body } = await add('apple', 3);

    assert.equal(body.lines.length, 1);
    assert.equal(body.lines[0].quantity, 5);
  });

  it('rejects an unknown product', async () => {
    const { status, body } = await add('unicorn');
    assert.equal(status, 404);
    assert.equal(body.error.code, 'NOT_FOUND');
  });

  it('rejects a missing product id, listing the field', async () => {
    const { status, body } = await sendJson('POST', `${base}/api/cart/items`, {});
    assert.equal(status, 400);
    assert.equal(body.error.details[0].path, 'productId');
  });

  it('rejects malformed JSON', async () => {
    const response = await fetch(`${base}/api/cart/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{ nope',
    });
    const body = await response.json();

    assert.equal(response.status, 400);
    assert.equal(body.error.code, 'MALFORMED_JSON');
  });

  it('treats a body sent without a JSON content-type as empty', async () => {
    // express.json() only parses when the content type says so. Without it the
    // body never populates and validation sees no fields at all.
    const response = await fetch(`${base}/api/cart/items`, {
      method: 'POST',
      body: JSON.stringify({ productId: 'apple' }),
    });
    const body = await response.json();

    assert.equal(response.status, 400);
    assert.equal(body.error.code, 'VALIDATION_FAILED');
  });
});

describe('PATCH /api/cart/items/:productId', () => {
  beforeEach(async () => {
    await add('apple', 2);
  });

  it('sets the line to exactly the quantity given', async () => {
    const { status, body } = await sendJson('PATCH', `${base}/api/cart/items/apple`, {
      quantity: 5,
    });

    assert.equal(status, 200);
    assert.equal(body.lines[0].quantity, 5);
    assert.equal(body.lines[0].lineTotal, '$5.00');
  });

  it('can lower the quantity', async () => {
    const { body } = await sendJson('PATCH', `${base}/api/cart/items/apple`, { quantity: 1 });
    assert.equal(body.lines[0].quantity, 1);
  });

  it('404s a product that is not in the cart', async () => {
    const { status } = await sendJson('PATCH', `${base}/api/cart/items/bread`, { quantity: 1 });
    assert.equal(status, 404);
  });

  it('requires a quantity', async () => {
    const { status, body } = await sendJson('PATCH', `${base}/api/cart/items/apple`, {});
    assert.equal(status, 400);
    assert.equal(body.error.details[0].path, 'quantity');
  });
});

describe('DELETE /api/cart/items/:productId', () => {
  it('removes the line', async () => {
    await add('apple', 1);
    await add('bread', 1);

    const { status, body } = await sendJson('DELETE', `${base}/api/cart/items/apple`);

    assert.equal(status, 200);
    assert.equal(body.lines.length, 1);
    assert.equal(body.lines[0].productId, 'bread');
  });

  it('404s a product that is not in the cart', async () => {
    const { status } = await sendJson('DELETE', `${base}/api/cart/items/apple`);
    assert.equal(status, 404);
  });
});

describe('GET /api/cart', () => {
  it('is empty to start with', async () => {
    const { status, body } = await getJson(`${base}/api/cart`);

    assert.equal(status, 200);
    assert.deepEqual(body.lines, []);
    assert.equal(body.itemCount, 0);
    assert.equal(body.totals.total, '$0.00');
    assert.equal(body.coupon, null);
  });

  it('returns a full totals breakdown', async () => {
    await add('bread', 2); // 2 x $2.00 = $4.00

    const { body } = await getJson(`${base}/api/cart`);

    assert.equal(body.totals.subtotal, '$4.00');
    assert.equal(body.totals.shipping, '$5.00');
    assert.equal(body.totals.tax, '$0.40'); // 10% of $4.00
    assert.equal(body.totals.total, '$9.40'); // 4.00 + 5.00 + 0.40
  });

  it('shows shipping as free once the threshold is reached', async () => {
    await add('cheese', 6); // $60.00

    const { body } = await getJson(`${base}/api/cart`);

    assert.equal(body.totals.shipping, 'Free');
    assert.equal(body.freeShipping.qualified, true);
  });

  it('reports how much more is needed for free shipping', async () => {
    await add('apple', 10); // $10.00 of a $50.00 threshold

    const { body } = await getJson(`${base}/api/cart`);

    assert.equal(body.freeShipping.remaining, '$40.00');
    assert.equal(body.freeShipping.qualified, false);
  });
});

describe('coupons', () => {
  it('applies a coupon and shows the discount', async () => {
    await add('cheese', 6); // $60.00
    const { status, body } = await sendJson('POST', `${base}/api/cart/coupon`, { code: 'SAVE10' });

    assert.equal(status, 200);
    assert.equal(body.coupon.code, 'SAVE10');
    assert.equal(body.coupon.applied, true);
    assert.equal(body.totals.discount, '$6.00');
  });

  it('stores a coupon that is not yet usable, and says so', async () => {
    await add('apple', 1); // $1.00, well under any minimum
    const { body } = await sendJson('POST', `${base}/api/cart/coupon`, { code: 'SAVE10' });

    assert.equal(body.coupon.code, 'SAVE10');
    assert.equal(body.coupon.applied, false);
    assert.equal(body.totals.discountCents, 0);
  });

  it('starts applying once the cart grows past the minimum', async () => {
    await add('apple', 1);
    await sendJson('POST', `${base}/api/cart/coupon`, { code: 'SAVE10' });

    const { body } = await add('cheese', 3); // now $31.00

    assert.equal(body.coupon.applied, true);
    assert.equal(body.totals.discountCents, 310);
  });

  it('404s an unknown code', async () => {
    const { status, body } = await sendJson('POST', `${base}/api/cart/coupon`, { code: 'NOPE' });
    assert.equal(status, 404);
    assert.equal(body.error.code, 'NOT_FOUND');
  });

  it('can be removed', async () => {
    await add('cheese', 6);
    await sendJson('POST', `${base}/api/cart/coupon`, { code: 'SAVE10' });

    const { body } = await sendJson('DELETE', `${base}/api/cart/coupon`);

    assert.equal(body.coupon, null);
    assert.equal(body.totals.discountCents, 0);
  });

  it('lists the available coupons', async () => {
    const { status, body } = await getJson(`${base}/api/coupons`);
    assert.equal(status, 200);
    assert.ok(body.items.length >= 3);
  });
});

describe('POST /api/checkout', () => {
  it('turns the cart into an order', async () => {
    await add('bread', 2);

    const { status, body } = await sendJson('POST', `${base}/api/checkout`, {});

    assert.equal(status, 201);
    assert.match(body.order.id, /^ord_/);
    assert.equal(body.order.itemCount, 2);
    assert.equal(body.order.totals.subtotal, '$4.00');
  });

  it('empties the cart afterwards', async () => {
    await add('apple', 1);
    await sendJson('POST', `${base}/api/checkout`, {});

    const { body } = await getJson(`${base}/api/cart`);
    assert.equal(body.lines.length, 0);
  });

  it('reduces stock', async () => {
    await add('cheese', 2); // stock 3
    await sendJson('POST', `${base}/api/checkout`, {});

    const { body } = await getJson(`${base}/api/products/cheese`);
    assert.equal(body.product.stock, 1);
  });

  it('409s an empty cart', async () => {
    const { status, body } = await sendJson('POST', `${base}/api/checkout`, {});

    assert.equal(status, 409);
    assert.equal(body.error.code, 'CONFLICT');
    assert.match(body.error.message, /empty/i);
  });

  it('409s when a line exceeds stock, naming the product', async () => {
    await add('cheese', 10); // only 3 in stock

    const { status, body } = await sendJson('POST', `${base}/api/checkout`, {});

    assert.equal(status, 409);
    assert.match(body.error.message, /Cheese/);
    assert.equal(body.error.details.problems[0].available, 3);
  });

  it('creates no order when it fails', async () => {
    await add('cheese', 10);
    await sendJson('POST', `${base}/api/checkout`, {});

    const { body } = await getJson(`${base}/api/orders`);
    assert.equal(body.total, 0);
  });
});

describe('orders', () => {
  it('lists orders newest first', async () => {
    await add('apple', 1);
    const first = await sendJson('POST', `${base}/api/checkout`, {});

    await add('bread', 1);
    const second = await sendJson('POST', `${base}/api/checkout`, {});

    const { body } = await getJson(`${base}/api/orders`);

    assert.equal(body.total, 2);
    assert.equal(body.items[0].id, second.body.order.id);
    assert.equal(body.items[1].id, first.body.order.id);
  });

  it('fetches one order by id', async () => {
    await add('apple', 3);
    const created = await sendJson('POST', `${base}/api/checkout`, {});

    const { status, body } = await getJson(`${base}/api/orders/${created.body.order.id}`);

    assert.equal(status, 200);
    assert.equal(body.order.itemCount, 3);
  });

  it('404s an unknown order', async () => {
    const { status } = await getJson(`${base}/api/orders/ord_nope`);
    assert.equal(status, 404);
  });
});

describe('unknown routes', () => {
  it('404s with a ROUTE_NOT_FOUND envelope', async () => {
    const { status, body } = await getJson(`${base}/api/nope`);
    assert.equal(status, 404);
    assert.equal(body.error.code, 'ROUTE_NOT_FOUND');
  });
});
