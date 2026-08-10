/**
 * End-to-end checks against a running server.
 *
 *   npm start        # terminal 1
 *   npm run smoke    # terminal 2
 *
 * Walks the whole shopping flow over real HTTP and asserts the things that
 * matter most. Prints one line per check and exits non-zero if any failed.
 *
 * Deliberately separate from `npm test`: the unit tests never bind a port,
 * this only talks over the wire.
 */

export {}; // make this a module, so its top-level names are file-scoped

const BASE_URL = process.env.STORE_URL ?? 'http://127.0.0.1:3000';

let passed = 0;
let failed = 0;

function check(name: string, condition: boolean, detail?: string): void {
  if (condition) {
    passed += 1;
    process.stdout.write(`  ok    ${name}\n`);
  } else {
    failed += 1;
    process.stdout.write(`  FAIL  ${name}${detail ? ` — ${detail}` : ''}\n`);
  }
}

function section(title: string): void {
  process.stdout.write(`\n${title}\n`);
}

async function get(path: string): Promise<{ status: number; body: any }> {
  const response = await fetch(`${BASE_URL}${path}`);
  return { status: response.status, body: await response.json() };
}

async function send(
  method: 'POST' | 'PATCH' | 'DELETE',
  path: string,
  body?: unknown,
): Promise<{ status: number; body: any }> {
  const response = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: response.status, body: await response.json() };
}

async function resetCart(): Promise<void> {
  await send('DELETE', '/api/cart');
}

async function main(): Promise<void> {
  process.stdout.write(`Smoke testing ${BASE_URL}\n`);

  // --- health ---------------------------------------------------------
  const health = await get('/health');
  check('GET /health returns 200', health.status === 200, `got ${health.status}`);
  check('health reports ok', health.body.status === 'ok');

  await resetCart();

  // --- catalogue ------------------------------------------------------
  section('catalogue');
  const products = await get('/api/products');
  check('products load', products.status === 200 && products.body.items.length > 0);
  check(
    'prices are formatted for display',
    products.body.items.every((item: { price: string }) => /^\$[\d,]+\.\d{2}$/.test(item.price)),
  );
  check(
    'prices are also given in whole cents',
    products.body.items.every((item: { priceCents: number }) => Number.isInteger(item.priceCents)),
  );

  const bad = await get('/api/products?category=hardware');
  check('unknown category rejected', bad.status === 400, `got ${bad.status}`);

  // --- adding to the cart ---------------------------------------------
  section('adding to the cart');
  const added = await send('POST', '/api/cart/items', { productId: 'pasta', quantity: 2 });
  check('add returns 201', added.status === 201, `got ${added.status}`);
  check('the line records the quantity', added.body.lines[0].quantity === 2);

  // 2 x $3.00 = $6.00
  check(
    'the line total is price x quantity',
    added.body.lines[0].lineTotal === '$6.00',
    `got ${added.body.lines[0].lineTotal}`,
  );
  check(
    'the subtotal counts quantity',
    added.body.totals.subtotal === '$6.00',
    `got ${added.body.totals.subtotal}`,
  );

  const merged = await send('POST', '/api/cart/items', { productId: 'pasta', quantity: 1 });
  check('adding the same product merges into one line', merged.body.lines.length === 1);
  check('the merged quantity is the sum', merged.body.lines[0].quantity === 3);

  const missing = await send('POST', '/api/cart/items', {});
  check('a missing product id is rejected', missing.status === 400, `got ${missing.status}`);

  const unknown = await send('POST', '/api/cart/items', { productId: 'unicorn' });
  check('an unknown product is rejected', unknown.status === 404, `got ${unknown.status}`);

  // --- changing quantity ----------------------------------------------
  section('changing quantity');
  const set = await send('PATCH', '/api/cart/items/pasta', { quantity: 4 });
  check(
    'setting the quantity replaces it rather than adding',
    set.body.lines[0].quantity === 4,
    `asked for 4, got ${set.body.lines[0].quantity}`,
  );

  const setAgain = await send('PATCH', '/api/cart/items/pasta', { quantity: 4 });
  check(
    'setting the same quantity twice is a no-op',
    setAgain.body.lines[0].quantity === 4,
    `got ${setAgain.body.lines[0].quantity}`,
  );

  const lowered = await send('PATCH', '/api/cart/items/pasta', { quantity: 2 });
  check('the quantity can be lowered', lowered.body.lines[0].quantity === 2);

  // --- totals ---------------------------------------------------------
  section('totals');
  await resetCart();
  await send('POST', '/api/cart/items', { productId: 'coffee', quantity: 2 }); // 2 x $12.00 = $24.00

  const totals = await get('/api/cart');
  check('subtotal is right', totals.body.totals.subtotal === '$24.00', `got ${totals.body.totals.subtotal}`);
  check('shipping is charged below the threshold', totals.body.totals.shipping === '$5.00');
  // 10% of $24.00 = $2.40
  check('tax is right', totals.body.totals.tax === '$2.40', `got ${totals.body.totals.tax}`);
  // 24.00 + 5.00 + 2.40
  check('total adds up', totals.body.totals.total === '$31.40', `got ${totals.body.totals.total}`);
  check(
    'total equals subtotal - discount + shipping + tax',
    totals.body.totals.totalCents ===
      totals.body.totals.subtotalCents -
        totals.body.totals.discountCents +
        totals.body.totals.shippingCents +
        totals.body.totals.taxCents,
  );

  // --- coupons --------------------------------------------------------
  section('coupons');
  const coupon = await send('POST', '/api/cart/coupon', { code: 'SAVE10' });
  check('a valid coupon applies', coupon.status === 200 && coupon.body.coupon.applied === true);
  // 10% of $24.00 = $2.40
  check('the discount is right', coupon.body.totals.discount === '$2.40', `got ${coupon.body.totals.discount}`);
  check(
    'the discount is taken once, not once per line',
    coupon.body.totals.discountCents === 240,
    `got ${coupon.body.totals.discountCents}`,
  );
  // 10% of (24.00 - 2.40) = 10% of 21.60 = 2.16
  check('tax follows the discount', coupon.body.totals.tax === '$2.16', `got ${coupon.body.totals.tax}`);

  const badCoupon = await send('POST', '/api/cart/coupon', { code: 'TOTALLYFAKE' });
  check('an unknown coupon is rejected', badCoupon.status === 404, `got ${badCoupon.status}`);

  await send('DELETE', '/api/cart/coupon');

  // --- free shipping --------------------------------------------------
  section('free shipping');
  await resetCart();
  await send('POST', '/api/cart/items', { productId: 'olive-oil', quantity: 3 }); // 3 x $18.00 = $54.00

  const freeShip = await get('/api/cart');
  check('shipping is free over the threshold', freeShip.body.totals.shipping === 'Free');
  check('the cart says it qualified', freeShip.body.freeShipping.qualified === true);

  // --- a failed checkout ----------------------------------------------
  section('a checkout that cannot go through');
  await resetCart();
  await send('POST', '/api/cart/items', { productId: 'sourdough', quantity: 1 }); // stock 0
  await send('POST', '/api/cart/items', { productId: 'bananas', quantity: 2 });

  const beforeFailure = await get('/api/cart');
  const linesBefore = beforeFailure.body.lines.length;

  const failedCheckout = await send('POST', '/api/checkout', {});
  check('checkout is refused', failedCheckout.status === 409, `got ${failedCheckout.status}`);
  check('the error names the product', /Sourdough/.test(failedCheckout.body.error.message));

  const afterFailure = await get('/api/cart');
  check(
    'a failed checkout leaves the cart alone',
    afterFailure.body.lines.length === linesBefore,
    `cart had ${linesBefore} lines before, ${afterFailure.body.lines.length} after`,
  );
  check(
    'the items are still the same ones',
    afterFailure.body.lines.some((line: { productId: string }) => line.productId === 'bananas'),
    'the bananas went missing',
  );

  const ordersAfterFailure = await get('/api/orders');
  const orderCountAfterFailure = ordersAfterFailure.body.total;

  // --- a successful checkout ------------------------------------------
  section('a checkout that goes through');
  await send('DELETE', '/api/cart/items/sourdough');

  const stockBefore = (await get('/api/products/bananas')).body.product.stock;
  const success = await send('POST', '/api/checkout', {});

  check('checkout returns 201', success.status === 201, `got ${success.status}`);
  check('an order id comes back', /^ord_/.test(success.body.order.id ?? ''));
  check('the order records the items', success.body.order.itemCount === 2);

  const emptied = await get('/api/cart');
  check('the cart is empty afterwards', emptied.body.lines.length === 0);

  const stockAfter = (await get('/api/products/bananas')).body.product.stock;
  check('stock went down by the amount ordered', stockAfter === stockBefore - 2, `${stockBefore} -> ${stockAfter}`);

  const ordersAfter = await get('/api/orders');
  check('exactly one order was created', ordersAfter.body.total === orderCountAfterFailure + 1);

  // --- empty checkout -------------------------------------------------
  section('checkout with nothing in the cart');
  const emptyCheckout = await send('POST', '/api/checkout', {});
  check('an empty cart is refused', emptyCheckout.status === 409, `got ${emptyCheckout.status}`);

  // --- 404s -----------------------------------------------------------
  section('not found');
  check('unknown product 404s', (await get('/api/products/unicorn')).status === 404);
  check('unknown order 404s', (await get('/api/orders/ord_nope')).status === 404);
  check('unknown route 404s', (await get('/api/nope')).status === 404);

  await resetCart();

  process.stdout.write(`\n${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  const looksLikeConnectionFailure = /fetch failed|ECONNREFUSED|ENOTFOUND|socket hang up/i.test(message);

  process.stderr.write(`\nSmoke run aborted: ${message}\n`);
  if (looksLikeConnectionFailure) {
    process.stderr.write(`Could not reach ${BASE_URL} — start it with \`npm start\`.\n`);
  } else {
    process.stderr.write('The server responded, but the run could not continue.\n');
  }
  process.exit(1);
});
