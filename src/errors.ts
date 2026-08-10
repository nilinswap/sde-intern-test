/**
 * Errors that carry an HTTP status and a stable machine-readable code.
 *
 * Anything thrown from a route that is an `AppError` gets rendered by
 * `middleware/core.ts` into one consistent shape:
 *
 *   { "error": { "code": "VALIDATION_FAILED", "message": "...", "details": [...] } }
 *
 * Anything else is treated as a bug: logged in full server-side, returned as a
 * generic 500 so internals do not leak to the client.
 */

export class AppError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = new.target.name;
    this.status = status;
    this.code = code;
    this.details = details;
    Error.captureStackTrace?.(this, new.target);
  }
}

/** One field-level problem found while validating a request body. */
export interface FieldIssue {
  path: string;
  message: string;
}

export class ValidationError extends AppError {
  readonly issues: FieldIssue[];

  constructor(issues: FieldIssue[], message = 'Request failed validation') {
    super(400, 'VALIDATION_FAILED', message, issues);
    this.issues = issues;
  }
}

export class NotFoundError extends AppError {
  constructor(what: string, id: string) {
    super(404, 'NOT_FOUND', `${what} ${id} does not exist`);
  }
}

/** The request was well-formed but the store cannot do it right now. */
export class ConflictError extends AppError {
  constructor(message: string, details?: unknown) {
    super(409, 'CONFLICT', message, details);
  }
}

/** Not used yet — see the rate-limiting task in TEST.md. */
export class RateLimitError extends AppError {
  constructor(retryAfterSeconds: number) {
    super(429, 'RATE_LIMITED', 'Too many requests, slow down', { retryAfterSeconds });
  }
}

export function isAppError(value: unknown): value is AppError {
  return value instanceof AppError;
}

export function messageOf(value: unknown): string {
  if (value instanceof Error) return value.message;
  if (typeof value === 'string') return value;
  return String(value);
}
