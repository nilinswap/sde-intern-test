import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { assertValidMoney, clampToZero, formatCents, percentOf, sumCents } from '../src/money.js';

describe('formatCents', () => {
  it('formats whole dollars', () => {
    assert.equal(formatCents(0), '$0.00');
    assert.equal(formatCents(100), '$1.00');
    assert.equal(formatCents(1200), '$12.00');
  });

  it('keeps both decimal places', () => {
    assert.equal(formatCents(5), '$0.05');
    assert.equal(formatCents(250), '$2.50');
    assert.equal(formatCents(1299), '$12.99');
  });

  it('adds thousands separators', () => {
    assert.equal(formatCents(123456), '$1,234.56');
    assert.equal(formatCents(100000000), '$1,000,000.00');
  });

  it('formats negatives with the sign outside', () => {
    assert.equal(formatCents(-250), '-$2.50');
  });
});

describe('percentOf', () => {
  it('takes a clean percentage', () => {
    assert.equal(percentOf(1000, 10), 100);
    assert.equal(percentOf(2000, 25), 500);
  });

  it('rounds to the nearest cent', () => {
    // 19.99 * 10% = 1.999 -> 2.00
    assert.equal(percentOf(1999, 10), 200);
    // 3.33 * 8% = 0.2664 -> 0.27
    assert.equal(percentOf(333, 8), 27);
  });

  it('handles the edges', () => {
    assert.equal(percentOf(1234, 0), 0);
    assert.equal(percentOf(1234, 100), 1234);
    assert.equal(percentOf(0, 50), 0);
  });

  it('always returns whole cents', () => {
    for (let cents = 1; cents <= 400; cents += 7) {
      const result = percentOf(cents, 8);
      assert.ok(Number.isInteger(result), `percentOf(${cents}, 8) produced ${result}`);
    }
  });
});

describe('sumCents', () => {
  it('sums a list', () => {
    assert.equal(sumCents([100, 250, 25]), 375);
  });

  it('returns zero for an empty list', () => {
    assert.equal(sumCents([]), 0);
  });
});

describe('clampToZero', () => {
  it('leaves positives alone and floors negatives', () => {
    assert.equal(clampToZero(500), 500);
    assert.equal(clampToZero(0), 0);
    assert.equal(clampToZero(-500), 0);
  });
});

describe('assertValidMoney', () => {
  it('accepts whole, non-negative cents', () => {
    assert.doesNotThrow(() => assertValidMoney(0, 'total'));
    assert.doesNotThrow(() => assertValidMoney(1250, 'total'));
  });

  it('rejects fractional cents, which is how float bugs surface', () => {
    assert.throws(() => assertValidMoney(12.5, 'total'), /whole number/);
  });

  it('rejects negatives and non-finite values', () => {
    assert.throws(() => assertValidMoney(-1, 'total'), /negative/);
    assert.throws(() => assertValidMoney(Number.NaN, 'total'), /finite/);
  });
});
