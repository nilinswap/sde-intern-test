/**
 * Fills a running server with a cart and a couple of past orders, so the UI
 * has something in it.
 *
 *   npm start        # terminal 1
 *   npm run seed     # terminal 2
 */

export {}; // make this a module, so its top-level names are file-scoped

const BASE_URL = process.env.STORE_URL ?? 'http://127.0.0.1:3000';

async function send(method: 'POST' | 'DELETE', path: string, body?: unknown): Promise<any> {
  const response = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

  const payload = await response.json();
  if (!response.ok) {
    throw new Error(`${method} ${path} failed (${response.status}): ${payload.error?.message}`);
  }
  return payload;
}

async function waitForServer(attempts = 20): Promise<void> {
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      if ((await fetch(`${BASE_URL}/health`)).ok) return;
    } catch {
      // not up yet
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`No server at ${BASE_URL}. Start one with \`npm start\` first.`);
}

async function main(): Promise<void> {
  process.stdout.write(`Seeding ${BASE_URL}\n`);
  await waitForServer();

  await send('DELETE', '/api/cart');

  // A couple of completed orders, so the history is not empty.
  process.stdout.write('\nPlacing two past orders…\n');

  await send('POST', '/api/cart/items', { productId: 'croissant', quantity: 2 });
  await send('POST', '/api/cart/items', { productId: 'orange-juice', quantity: 1 });
  const first = await send('POST', '/api/checkout', {});
  process.stdout.write(`  ${first.order.id}  ${first.order.totals.total}\n`);

  await send('POST', '/api/cart/items', { productId: 'olive-oil', quantity: 2 });
  await send('POST', '/api/cart/items', { productId: 'pasta', quantity: 4 });
  await send('POST', '/api/cart/coupon', { code: 'SAVE10' });
  const second = await send('POST', '/api/checkout', {});
  process.stdout.write(`  ${second.order.id}  ${second.order.totals.total}\n`);

  // And a cart left in progress.
  process.stdout.write('\nLeaving a cart in progress…\n');

  await send('POST', '/api/cart/items', { productId: 'coffee', quantity: 2 });
  await send('POST', '/api/cart/items', { productId: 'chocolate', quantity: 1 });
  const cart = await send('POST', '/api/cart/items', { productId: 'bananas', quantity: 3 });

  for (const line of cart.lines) {
    process.stdout.write(`  ${line.quantity} x ${line.name.padEnd(22)} ${line.lineTotal}\n`);
  }
  process.stdout.write(`  ${'subtotal'.padEnd(27)} ${cart.totals.subtotal}\n`);
  process.stdout.write(`  ${'total'.padEnd(27)} ${cart.totals.total}\n`);

  process.stdout.write(`\nDone. Open ${BASE_URL}/\n`);
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
});
