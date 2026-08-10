/**
 * Request validation.
 *
 * Hand-rolled rather than a schema library, so the rules read top to bottom
 * and there is one obvious place to add a field.
 *
 * Every validator follows the same shape: read the raw value, check it, record
 * a `FieldIssue` on failure, return the coerced value on success. Nothing
 * throws until all the issues have been collected, so a client sees every
 * problem with its request at once instead of one per round trip.
 */

import { ValidationError, type FieldIssue } from '../errors.js';
import { CATEGORIES, type Category, type ProductQuery } from '../types.js';

export const MAX_QUANTITY = 99;
export const MAX_COUPON_LENGTH = 32;

class IssueBag {
  private readonly issues: FieldIssue[] = [];

  add(path: string, message: string): void {
    this.issues.push({ path, message });
  }

  get isEmpty(): boolean {
    return this.issues.length === 0;
  }

  all(): FieldIssue[] {
    return [...this.issues];
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Accepts a number or a numeric string, since forms send strings. */
function coerceInteger(
  raw: unknown,
  path: string,
  bag: IssueBag,
  options: { min: number; max: number; required: boolean; fallback?: number },
): number | undefined {
  if (raw === undefined || raw === null || raw === '') {
    if (options.required) {
      bag.add(path, 'is required');
      return undefined;
    }
    return options.fallback;
  }

  let value: number;
  if (typeof raw === 'number') {
    value = raw;
  } else if (typeof raw === 'string' && raw.trim() !== '') {
    value = Number(raw);
  } else {
    bag.add(path, 'must be a number');
    return undefined;
  }

  if (!Number.isFinite(value)) {
    bag.add(path, 'must be a finite number');
    return undefined;
  }
  if (!Number.isInteger(value)) {
    bag.add(path, 'must be a whole number');
    return undefined;
  }
  if (value < options.min || value > options.max) {
    bag.add(path, `must be between ${options.min} and ${options.max}`);
    return undefined;
  }

  return value;
}

function coerceNonEmptyString(
  raw: unknown,
  path: string,
  bag: IssueBag,
  maxLength: number,
): string | undefined {
  if (raw === undefined || raw === null || raw === '') {
    bag.add(path, 'is required');
    return undefined;
  }
  if (typeof raw !== 'string') {
    bag.add(path, 'must be a string');
    return undefined;
  }

  const trimmed = raw.trim();
  if (trimmed === '') {
    bag.add(path, 'must not be blank');
    return undefined;
  }
  if (trimmed.length > maxLength) {
    bag.add(path, `must be at most ${maxLength} characters`);
    return undefined;
  }

  return trimmed;
}

export interface AddItemBody {
  productId: string;
  quantity: number;
}

/** Validates `POST /api/cart/items`. Quantity defaults to 1. */
export function validateAddItem(body: unknown): AddItemBody {
  const bag = new IssueBag();

  if (!isPlainObject(body)) {
    throw new ValidationError([{ path: '', message: 'request body must be a JSON object' }]);
  }

  const productId = coerceNonEmptyString(body.productId, 'productId', bag, 64);
  const quantity = coerceInteger(body.quantity, 'quantity', bag, {
    min: 1,
    max: MAX_QUANTITY,
    required: false,
    fallback: 1,
  });

  if (!bag.isEmpty) throw new ValidationError(bag.all());

  return { productId: productId as string, quantity: quantity as number };
}

export interface SetQuantityBody {
  quantity: number;
}

/** Validates `PATCH /api/cart/items/:productId`. Quantity is required here. */
export function validateSetQuantity(body: unknown): SetQuantityBody {
  const bag = new IssueBag();

  if (!isPlainObject(body)) {
    throw new ValidationError([{ path: '', message: 'request body must be a JSON object' }]);
  }

  const quantity = coerceInteger(body.quantity, 'quantity', bag, {
    min: 1,
    max: MAX_QUANTITY,
    required: true,
  });

  if (!bag.isEmpty) throw new ValidationError(bag.all());

  return { quantity: quantity as number };
}

export interface CouponBody {
  code: string;
}

/** Validates `POST /api/cart/coupon`. */
export function validateCoupon(body: unknown): CouponBody {
  const bag = new IssueBag();

  if (!isPlainObject(body)) {
    throw new ValidationError([{ path: '', message: 'request body must be a JSON object' }]);
  }

  const code = coerceNonEmptyString(body.code, 'code', bag, MAX_COUPON_LENGTH);
  if (!bag.isEmpty) throw new ValidationError(bag.all());

  return { code: (code as string).toUpperCase() };
}

/** Validates the query string of `GET /api/products`. */
export function validateProductQuery(query: unknown): ProductQuery {
  const bag = new IssueBag();
  const raw = isPlainObject(query) ? query : {};

  let category: Category | undefined;
  if (raw.category !== undefined && raw.category !== '') {
    if (typeof raw.category !== 'string') {
      bag.add('category', 'must be a string');
    } else {
      const candidate = raw.category.trim().toLowerCase() as Category;
      if (!CATEGORIES.includes(candidate)) {
        bag.add('category', `must be one of: ${CATEGORIES.join(', ')}`);
      } else {
        category = candidate;
      }
    }
  }

  let search: string | undefined;
  if (typeof raw.search === 'string' && raw.search.trim() !== '') {
    search = raw.search.trim().slice(0, 80);
  }

  // Any value other than an explicit "true" means "show everything".
  const inStockOnly = raw.inStockOnly === 'true' || raw.inStockOnly === true;

  if (!bag.isEmpty) throw new ValidationError(bag.all(), 'Query string failed validation');

  const result: ProductQuery = { inStockOnly };
  if (category) result.category = category;
  if (search) result.search = search;
  return result;
}
