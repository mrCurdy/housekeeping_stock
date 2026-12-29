export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code = 'ERROR',
    public readonly details?: unknown,
  ) {
    super(message);
  }

  static badRequest = (msg = 'Bad request', details?: unknown) =>
    new HttpError(400, msg, 'BAD_REQUEST', details);
  static unauthorized = (msg = 'Unauthorized') => new HttpError(401, msg, 'UNAUTHORIZED');
  static forbidden = (msg = 'Forbidden') => new HttpError(403, msg, 'FORBIDDEN');
  static notFound = (msg = 'Not found') => new HttpError(404, msg, 'NOT_FOUND');
  static unsupportedMediaType = (msg = 'Unsupported media type') =>
    new HttpError(415, msg, 'UNSUPPORTED_MEDIA_TYPE');
  static tooManyRequests = (msg = 'Too many requests') =>
    new HttpError(429, msg, 'TOO_MANY_REQUESTS');
  static conflict = (msg = 'Conflict') => new HttpError(409, msg, 'CONFLICT');
}
