import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  amountUntilFreeShipping,
  computeDiscount,
  computeShipping,
  computeSubtotal,
  computeTax,
  computeTotals,
  countItems,
  priceLines,
} from '../src/domain/pricing.js';
import { Catalog, findCoupon } from '../src/data/catalog.js';
import { TEST_PRODUCTS, testConfig } from './helpers.js';
import type { CartItem } from '../src/types.js';

const config = testConfig();

function lines(items: CartItem[]) {
  return priceLines(items, new Catalog(TEST_PRODUCTS));
}

describe('priceLines', () => {
  it('resolves products and works out each line total', () => {
    const [line] = lines([{ productId: 'apple', quantity: 3 }]);

    assert.equal(line.product.id, 'apple');
    assert.equal(line.quantity, 3);
    assert.equal(line.unitPriceCents, 100);
    assert.equal(line.lineTotalCents, 300);
  });

  it('skips items whose product no longer exists', () => {
    const result = lines([
      { productId: 'apple', quantity: 1 },
      { productId: 'not-a-real-product', quantity: 5 },
    ]);
    assert.equal(result.length, 1);
  });

  it('returns nothing for an empty cart', () => {
    assert.deepEqual(lines([]), []);
  });
});

describe('computeSubtotal', () => {
  it('multiplies price by quantity', () => {
    // 3 apples at $1.00 = $3.00
    assert.equal(computeSubtotal(lines([{ productId: 'apple', quantity: 3 }])), 300);
  });

  it('adds up several lines, each with its own quantity', () => {
    // 2 x $1.00 + 3 x $2.00 = $2.00 + $6.00 = $8.00
    const result = computeSubtotal(
      lines([
        { productId: 'apple', quantity: 2 },
        { productId: 'bread', quantity: 3 },
      ]),
    );
    assert.equal(result, 800);
  });

  it('scales with quantity rather than counting a line once', () => {
    const one = computeSubtotal(lines([{ productId: 'cheese', quantity: 1 }]));
    const four = computeSubtotal(lines([{ productId: 'cheese', quantity: 4 }]));

    assert.equal(one, 1000);
    assert.equal(four, 4000, 'four of something must cost four times as much as one');
  });

  it('is zero for an empty cart', () => {
    assert.equal(computeSubtotal([]), 0);
  });
});

describe('computeDiscount', () => {
  const percentCoupon = findCoupon('SAVE10')!;
  const fixedCoupon = findCoupon('FIVER')!;

  it('is zero with no coupon', () => {
    assert.equal(computeDiscount(5000, null), 0);
  });

  it('takes a percentage off', () => {
    // SAVE10 = 10% off over $20
    assert.equal(computeDiscount(5000, percentCoupon), 500);
  });

  it('takes a fixed amount off', () => {
    // FIVER = $5 off over $25
    assert.equal(computeDiscount(5000, fixedCoupon), 500);
  });

  it('does nothing below the minimum spend', () => {
    assert.equal(computeDiscount(1999, percentCoupon), 0, 'SAVE10 needs $20.00');
    assert.equal(computeDiscount(2499, fixedCoupon), 0, 'FIVER needs $25.00');
  });

  it('applies exactly at the minimum spend', () => {
    assert.equal(computeDiscount(2000, percentCoupon), 200);
  });

  it('never takes off more than the subtotal', () => {
    const bigFixed = { ...fixedCoupon, value: 999_999, minSpendCents: 0 };
    assert.equal(computeDiscount(1000, bigFixed), 1000);
  });

  it('applies once to the whole subtotal, not once per line', () => {
    // Three lines totalling $50.00 should still only lose 10%, not 30%.
    const subtotal = computeSubtotal(
      lines([
        { productId: 'apple', quantity: 10 }, // $10.00
        { productId: 'bread', quantity: 5 }, // $10.00
        { productId: 'cheese', quantity: 3 }, // $30.00
      ]),
    );
    assert.equal(subtotal, 5000);
    assert.equal(computeDiscount(subtotal, percentCoupon), 500);
  });
});

describe('computeShipping', () => {
  it('charges the flat rate below the threshold', () => {
    assert.equal(computeShipping(4999, config), config.shippingFlatCents);
  });

  it('is free at and above the threshold', () => {
    assert.equal(computeShipping(5000, config), 0);
    assert.equal(computeShipping(9999, config), 0);
  });

  it('is free for an empty cart', () => {
    assert.equal(computeShipping(0, config), 0);
  });
});

describe('computeTax', () => {
  it('taxes the subtotal when there is no discount', () => {
    // 10% of $50.00 = $5.00
    assert.equal(computeTax(5000, 0, config), 500);
  });

  it('taxes what is actually spent, after the discount', () => {
    // 10% of ($50.00 - $5.00) = 10% of $45.00 = $4.50
    assert.equal(computeTax(5000, 500, config), 450);
  });

  it('never goes negative when the discount exceeds the subtotal', () => {
    assert.equal(computeTax(1000, 5000, config), 0);
  });
});

describe('computeTotals', () => {
  it('adds up a simple cart end to end', () => {
    // 2 bread at $2.00 = $4.00 subtotal
    // no coupon, under the free-shipping threshold so $5.00 shipping
    // tax 10% of $4.00 = $0.40
    // total = 4.00 + 5.00 + 0.40 = $9.40
    const totals = computeTotals(lines([{ productId: 'bread', quantity: 2 }]), null, config);

    assert.equal(totals.subtotalCents, 400);
    assert.equal(totals.discountCents, 0);
    assert.equal(totals.shippingCents, 500);
    assert.equal(totals.taxCents, 40);
    assert.equal(totals.totalCents, 940);
  });

  it('applies a coupon, free shipping and tax together', () => {
    // 6 cheese at $10.00 = $60.00 subtotal
    // SAVE10 -> -$6.00
    // over $50 so shipping is free
    // tax 10% of $54.00 = $5.40
    // total = 60.00 - 6.00 + 0 + 5.40 = $59.40
    const totals = computeTotals(
      lines([{ productId: 'cheese', quantity: 6 }]),
      findCoupon('SAVE10')!,
      config,
    );

    assert.equal(totals.subtotalCents, 6000);
    assert.equal(totals.discountCents, 600);
    assert.equal(totals.shippingCents, 0);
    assert.equal(totals.taxCents, 540);
    assert.equal(totals.totalCents, 5940);
  });

  it('is all zeroes for an empty cart', () => {
    const totals = computeTotals([], null, config);
    assert.deepEqual(totals, {
      subtotalCents: 0,
      discountCents: 0,
      shippingCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('keeps every value a whole number of cents', () => {
    const totals = computeTotals(
      lines([
        { productId: 'apple', quantity: 3 },
        { productId: 'bread', quantity: 1 },
      ]),
      findCoupon('SAVE10')!,
      config,
    );

    for (const [key, value] of Object.entries(totals)) {
      assert.ok(Number.isInteger(value), `${key} was ${value}, not whole cents`);
    }
  });

  it('satisfies total = subtotal - discount + shipping + tax', () => {
    const totals = computeTotals(
      lines([
        { productId: 'cheese', quantity: 2 },
        { productId: 'apple', quantity: 5 },
      ]),
      findCoupon('SAVE10')!,
      config,
    );

    assert.equal(
      totals.totalCents,
      totals.subtotalCents - totals.discountCents + totals.shippingCents + totals.taxCents,
    );
  });
});

describe('countItems', () => {
  it('counts units, not lines', () => {
    const result = countItems(
      lines([
        { productId: 'apple', quantity: 3 },
        { productId: 'bread', quantity: 2 },
      ]),
    );
    assert.equal(result, 5);
  });
});

describe('amountUntilFreeShipping', () => {
  it('reports the gap below the threshold', () => {
    assert.equal(amountUntilFreeShipping(3000, config), 2000);
  });

  it('is zero once the threshold is reached', () => {
    assert.equal(amountUntilFreeShipping(5000, config), 0);
    assert.equal(amountUntilFreeShipping(7500, config), 0);
  });
});
