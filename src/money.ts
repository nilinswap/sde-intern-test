/**
 * Money helpers.
 *
 * One rule, applied everywhere: **money is an integer number of cents.**
 * Never a float, never a string, until the moment it is displayed.
 *
 *   1250  ->  "$12.50"
 *
 * Anything that divides or takes a percentage has to decide how to round, and
 * every such place in this codebase rounds half-up via `Math.round`. Keeping
 * that decision in one file is the point of the file.
 */

/** Formats cents for display. Handles negatives, for discount lines. */
export function formatCents(cents: number): string {
  const negative = cents < 0;
  const absolute = Math.abs(Math.round(cents));
  const dollars = Math.floor(absolute / 100);
  const remainder = absolute % 100;
  const body = `$${dollars.toLocaleString('en-US')}.${String(remainder).padStart(2, '0')}`;
  return negative ? `-${body}` : body;
}

/**
 * Takes a percentage of an amount, rounded to the nearest cent.
 *
 *   percentOf(1999, 10) -> 200   (19.99 * 0.1 = 1.999 -> 2.00)
 */
export function percentOf(cents: number, percent: number): number {
  return Math.round((cents * percent) / 100);
}

export function sumCents(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

/** Clamps to zero, so a discount can never make a total negative. */
export function clampToZero(cents: number): number {
  return Math.max(0, cents);
}

/**
 * Guards against a non-integer or negative amount sneaking in. Throwing here
 * is much better than silently storing 1249.9999999 in an order.
 */
export function assertValidMoney(cents: number, label: string): void {
  if (!Number.isFinite(cents)) {
    throw new Error(`${label} must be a finite number of cents, got ${cents}`);
  }
  if (!Number.isInteger(cents)) {
    throw new Error(`${label} must be a whole number of cents, got ${cents}`);
  }
  if (cents < 0) {
    throw new Error(`${label} must not be negative, got ${cents}`);
  }
}
