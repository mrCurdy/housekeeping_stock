import type { RequestHandler } from 'express';
import { HttpError } from '../lib/errors';

/**
 * CSRF (#131): SameSite=Lax counts another port of this host, or a sibling subdomain, as the same
 * site, so a page there could post with the session cookie. A form or a no-CORS fetch can't say
 * `application/json`, so every POST must (bodyless ones too). PUT, PATCH and DELETE can't be sent
 * cross-origin without a preflight. The message is what a tab left open across the update shows.
 */
export const requireJsonPost: RequestHandler = (req, _res, next) => {
  const type = req.headers['content-type']?.split(';')[0]?.trim().toLowerCase();
  if (req.method === 'POST' && type !== 'application/json')
    throw HttpError.unsupportedMediaType('This page is out of date. Reload it and try again.');
  next();
};
