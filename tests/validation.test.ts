import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  validateAddItem,
  validateCoupon,
  validateProductQuery,
  validateSetQuantity,
} from '../src/domain/validation.js';
import { ValidationError } from '../src/errors.js';

/** Runs a validator and returns the issues, failing if it accepted the input. */
function issuesFrom(run: () => unknown): { path: string; message: string }[] {
  try {
    run();
  } catch (error) {
    assert.ok(error instanceof ValidationError, 'expected a ValidationError');
    return error.issues;
  }
  assert.fail('expected validation to fail, but it passed');
}

describe('validateAddItem', () => {
  it('accepts a product id and quantity', () => {
    assert.deepEqual(validateAddItem({ productId: 'apple', quantity: 3 }), {
      productId: 'apple',
      quantity: 3,
    });
  });

  it('defaults the quantity to 1', () => {
    assert.equal(validateAddItem({ productId: 'apple' }).quantity, 1);
  });

  it('trims the product id', () => {
    assert.equal(validateAddItem({ productId: '  apple  ' }).productId, 'apple');
  });

  it('coerces a numeric string quantity, since forms send strings', () => {
    assert.equal(validateAddItem({ productId: 'apple', quantity: '4' }).quantity, 4);
  });

  it('requires a product id', () => {
    assert.equal(issuesFrom(() => validateAddItem({}))[0].path, 'productId');
    assert.equal(issuesFrom(() => validateAddItem({ productId: '   ' }))[0].path, 'productId');
  });

  it('rejects a non-object body', () => {
    assert.equal(issuesFrom(() => validateAddItem('apple')).length, 1);
    assert.equal(issuesFrom(() => validateAddItem(null)).length, 1);
  });

  it('rejects a zero or negative quantity', () => {
    assert.equal(issuesFrom(() => validateAddItem({ productId: 'a', quantity: 0 }))[0].path, 'quantity');
    assert.equal(issuesFrom(() => validateAddItem({ productId: 'a', quantity: -2 }))[0].path, 'quantity');
  });

  it('rejects a fractional quantity', () => {
    const issues = issuesFrom(() => validateAddItem({ productId: 'a', quantity: 1.5 }));
    assert.match(issues[0].message, /whole number/);
  });

  it('rejects a quantity above the maximum', () => {
    assert.equal(issuesFrom(() => validateAddItem({ productId: 'a', quantity: 100 }))[0].path, 'quantity');
  });

  it('reports every problem at once', () => {
    const issues = issuesFrom(() => validateAddItem({ quantity: 0 }));
    assert.deepEqual(issues.map((issue) => issue.path).sort(), ['productId', 'quantity']);
  });
});

describe('validateSetQuantity', () => {
  it('accepts a quantity', () => {
    assert.deepEqual(validateSetQuantity({ quantity: 3 }), { quantity: 3 });
  });

  it('requires the quantity — unlike adding, there is no sensible default', () => {
    const issues = issuesFrom(() => validateSetQuantity({}));
    assert.equal(issues[0].path, 'quantity');
    assert.match(issues[0].message, /required/);
  });

  it('rejects zero, since removing is a different operation', () => {
    assert.equal(issuesFrom(() => validateSetQuantity({ quantity: 0 }))[0].path, 'quantity');
  });
});

describe('validateCoupon', () => {
  it('accepts a code and upper-cases it', () => {
    assert.deepEqual(validateCoupon({ code: 'save10' }), { code: 'SAVE10' });
  });

  it('trims surrounding whitespace', () => {
    assert.equal(validateCoupon({ code: '  fiver ' }).code, 'FIVER');
  });

  it('requires a code', () => {
    assert.equal(issuesFrom(() => validateCoupon({}))[0].path, 'code');
    assert.equal(issuesFrom(() => validateCoupon({ code: '' }))[0].path, 'code');
    assert.equal(issuesFrom(() => validateCoupon({ code: '   ' }))[0].path, 'code');
  });

  it('rejects an absurdly long code', () => {
    assert.equal(issuesFrom(() => validateCoupon({ code: 'x'.repeat(100) }))[0].path, 'code');
  });
});

describe('validateProductQuery', () => {
  it('defaults to showing everything', () => {
    const query = validateProductQuery({});
    assert.equal(query.category, undefined);
    assert.equal(query.search, undefined);
    assert.equal(query.inStockOnly, false);
  });

  it('accepts a known category', () => {
    assert.equal(validateProductQuery({ category: 'bakery' }).category, 'bakery');
  });

  it('normalises category case', () => {
    assert.equal(validateProductQuery({ category: 'BAKERY' }).category, 'bakery');
  });

  it('rejects an unknown category', () => {
    assert.throws(() => validateProductQuery({ category: 'hardware' }), ValidationError);
  });

  it('treats an empty category as no filter', () => {
    assert.equal(validateProductQuery({ category: '' }).category, undefined);
  });

  it('trims the search term', () => {
    assert.equal(validateProductQuery({ search: '  bread ' }).search, 'bread');
  });

  it('only treats an explicit "true" as in-stock-only', () => {
    assert.equal(validateProductQuery({ inStockOnly: 'true' }).inStockOnly, true);
    assert.equal(validateProductQuery({ inStockOnly: 'false' }).inStockOnly, false);
    assert.equal(validateProductQuery({ inStockOnly: 'yes' }).inStockOnly, false);
  });
});
