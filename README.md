# Corner Store

A small online shop. Browse products, add them to a cart, apply a coupon,
check out. That's the whole app.

> **Candidates:** this file is all you need. `TEST.md` is the interviewer's
> script — reading it will spoil the exercise.

## Run it

Node 20.6 or newer. Nothing else — no database, no Docker, no API keys.

```bash
npm install
npm start
```

Open <http://127.0.0.1:3000>.

## Commands

| Command | What it does |
| --- | --- |
| `npm start` | Run the server on port 3000 |
| `npm run dev` | Same, restarting on file changes |
| `npm test` | Unit + integration tests (no server needed) |
| `npm run smoke` | End-to-end checks against a **running** server |
| `npm run seed` | Put some orders and a cart into a running server |
| `npm run typecheck` | `tsc --noEmit` |

`npm test` starts the app on its own random port, so it never clashes with a
server you already have running. `npm run smoke` and `npm run seed` need
`npm start` going in another terminal.

## How it works

There is **one cart**, held in memory — this is a single-user demo shop.
Restarting the server empties the cart and restocks the shelves.

The cart stores only product ids and quantities, never prices. Prices are
looked up fresh from the catalogue every time totals are calculated, so a price
change is picked up immediately rather than being frozen in at the moment
something was added.

Every cart endpoint returns the **whole recomputed cart**, so the browser never
has to patch its own state — it just re-renders whatever came back.

### Money

Every amount is an integer number of **cents**, everywhere, until it is
displayed. No floats. `src/money.ts` holds the formatting and the one place
that rounds.

### How a total is worked out

```
subtotal  = sum of (unit price x quantity) for each line
discount  = the coupon, applied once to the subtotal (never per line)
shipping  = $5.00, or free once the subtotal reaches $50.00
tax       = 10% of (subtotal - discount)
total     = subtotal - discount + shipping + tax
```

Every price in the shop is a whole number of dollars, and the rates are round,
so any total can be checked in your head. For example, 3 bags of pasta at
$3.00: subtotal $9.00, shipping $5.00, tax $0.90, total **$14.90**.

### Stock

Stock is checked **at checkout, not when adding to the cart** — in a real shop
stock moves while you are browsing. So you can build a cart that cannot be
checked out, and the checkout will tell you which line is the problem.

A checkout that fails changes nothing: no order, no stock movement, and your
cart is exactly as you left it.

## API

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Liveness |
| `GET` | `/api/products` | List. Supports `category`, `search`, `inStockOnly` |
| `GET` | `/api/products/:id` | One product |
| `GET` | `/api/coupons` | The codes on offer |
| `GET` | `/api/cart` | The cart, priced |
| `POST` | `/api/cart/items` | Add `{ productId, quantity }` |
| `PATCH` | `/api/cart/items/:productId` | Set a line to `{ quantity }` |
| `DELETE` | `/api/cart/items/:productId` | Remove a line |
| `DELETE` | `/api/cart` | Empty the cart |
| `POST` | `/api/cart/coupon` | Apply `{ code }` |
| `DELETE` | `/api/cart/coupon` | Drop the coupon |
| `POST` | `/api/checkout` | Turn the cart into an order |
| `GET` | `/api/orders` | Order history, newest first |
| `GET` | `/api/orders/:id` | One order |

```bash
# add two bags of pasta
curl -s -X POST http://127.0.0.1:3000/api/cart/items \
  -H 'Content-Type: application/json' \
  -d '{"productId": "pasta", "quantity": 2}'

# see the cart
curl -s http://127.0.0.1:3000/api/cart

# check out
curl -s -X POST http://127.0.0.1:3000/api/checkout \
  -H 'Content-Type: application/json' -d '{}'
```

Coupon codes: `SAVE10` (10% over $20), `FIVER` ($5 off over $25),
`BIGSPEND` (25% over $100).

## Layout

```
src/
  index.ts              entry point
  server.ts             express wiring, middleware order
  config.ts             tax rate, shipping, limits
  money.ts              cents formatting and rounding
  errors.ts             AppError types
  types.ts              Product, CartItem, Totals, Order
  data/catalog.ts       the products and coupons
  domain/
    validation.ts       request validation
    cart.ts             the cart and what you can do to it
    pricing.ts          all the money maths
    orders.ts           checkout and order history
  middleware/core.ts    logging, 404, error rendering
  routes/
    cart.ts             cart endpoints
    shop.ts             products, checkout, orders, health
    serializers.ts      internal types -> wire format
public/                 the UI (plain HTML/CSS/JS, no build)
tests/                  node:test suites
scripts/                seed + smoke
```

## Configuration

| Variable | Default | Effect |
| --- | --- | --- |
| `PORT` | `3000` | Listen port |
| `LOG_LEVEL` | `info` | `debug` is noisier |
| `STORE_TAX_PERCENT` | `10` | Sales tax |
| `STORE_FREE_SHIPPING_CENTS` | `5000` | Free shipping threshold |
| `STORE_SHIPPING_CENTS` | `500` | Flat shipping below the threshold |
| `STORE_MAX_QUANTITY` | `99` | Most of one product per cart |

## Troubleshooting

**`EADDRINUSE`** — port 3000 is taken. Stop the other process, or
`PORT=3001 npm start` (then `STORE_URL=http://127.0.0.1:3001 npm run smoke`).

**`npm run smoke` cannot connect** — the server is not running. Start it in
another terminal first.
# sde-intern-test
