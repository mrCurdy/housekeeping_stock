import type { ErrorRequestHandler, RequestHandler } from 'express';
import type { ApiErrorBody } from '@app/shared';
import { HttpError } from '../lib/errors';
import { logger } from '../lib/logger';

export const notFoundHandler: RequestHandler = (req) => {
  throw HttpError.notFound(`Route not found: ${req.method} ${req.path}`);
};

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof HttpError) {
    const body: ApiErrorBody = {
      error: { message: err.message, code: err.code, details: err.details },
    };
    res.status(err.status).json(body);
    return;
  }
  // Express and body-parser errors carry their own status; their messages may echo input.
  const status: unknown = err?.status ?? err?.statusCode;
  if (typeof status === 'number' && status >= 400 && status < 500) {
    const [message, code] =
      err.type === 'entity.parse.failed'
        ? ['Invalid JSON body', 'BAD_REQUEST']
        : status === 413
          ? ['Request is too large', 'PAYLOAD_TOO_LARGE']
          : ['Bad request', 'BAD_REQUEST'];
    res.status(status).json({ error: { message, code } });
    return;
  }
  logger.error({ err }, 'Unhandled error');
  res.status(500).json({ error: { message: 'Internal server error', code: 'INTERNAL' } });
};
