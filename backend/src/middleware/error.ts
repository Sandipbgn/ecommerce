import type { ErrorRequestHandler, RequestHandler } from 'express';
import { env } from '../config/env';
import { HttpError } from '../lib/http-error';

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  const statusCode = err instanceof HttpError ? err.status : 500;
  const message = err instanceof Error ? err.message : 'Internal Server Error';

  res.status(statusCode).json({
    message,
    ...(err instanceof HttpError && err.errors ? { errors: err.errors } : {}),
    ...(env.NODE_ENV === 'production'
      ? {}
      : { stack: err instanceof Error ? err.stack : undefined }),
  });
};

export const notFound: RequestHandler = (req, _res, next) => {
  next(new HttpError(404, `Not Found - ${req.originalUrl}`));
};
