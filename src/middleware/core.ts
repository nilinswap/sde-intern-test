/**
 * Cross-cutting middleware: access logging, 404s, and the error renderer.
 */

import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { Logger } from '../logger.js';
import { isAppError, messageOf } from '../errors.js';

/** One log line per request, written when the response finishes. */
export function accessLog(logger: Logger): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    const startedAt = Date.now();

    res.on('finish', () => {
      const line = `${req.method} ${req.originalUrl} ${res.statusCode} ${Date.now() - startedAt}ms`;
      if (res.statusCode >= 500) logger.error(line);
      else if (res.statusCode >= 400) logger.warn(line);
      else logger.info(line);
    });

    next();
  };
}

/** Terminal 404 for anything no route matched. */
export function notFoundHandler(): RequestHandler {
  return (req: Request, res: Response) => {
    res.status(404).json({
      error: { code: 'ROUTE_NOT_FOUND', message: `Cannot ${req.method} ${req.path}` },
    });
  };
}

/**
 * Renders errors into the standard envelope.
 *
 * `AppError`s carry their own status and are safe to show the client. Anything
 * else is a bug: log it fully, return a generic 500.
 */
export function errorHandler(logger: Logger) {
  return (error: unknown, req: Request, res: Response, next: NextFunction): void => {
    if (res.headersSent) {
      next(error);
      return;
    }

    // A malformed JSON body arrives as a SyntaxError from express.json().
    if (error instanceof SyntaxError && 'body' in (error as unknown as Record<string, unknown>)) {
      res.status(400).json({
        error: { code: 'MALFORMED_JSON', message: 'Request body is not valid JSON' },
      });
      return;
    }

    if (isAppError(error)) {
      res.status(error.status).json({
        error: {
          code: error.code,
          message: error.message,
          ...(error.details !== undefined ? { details: error.details } : {}),
        },
      });
      return;
    }

    logger.error(`Unhandled error on ${req.method} ${req.path}: ${messageOf(error)}`);
    if (error instanceof Error && error.stack) logger.debug(error.stack);

    res.status(500).json({
      error: { code: 'INTERNAL_ERROR', message: 'Something went wrong' },
    });
  };
}
