import crypto from 'node:crypto';
import type { RequestHandler } from 'express';

/**
 * Assigns a request ID from the incoming X-Request-Id header or generates a UUID,
 * attaches it to req.id, and echoes it on the X-Request-Id response header.
 */
export const requestId: RequestHandler = (req, res, next) => {
  const headerId = req.headers['x-request-id'];
  const id = typeof headerId === 'string' && headerId.trim() !== '' ? headerId : crypto.randomUUID();
  req.id = id;
  res.setHeader('x-request-id', id);
  next();
};
