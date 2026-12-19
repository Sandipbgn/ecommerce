import type { RequestHandler } from 'express';
import type { ZodTypeAny } from 'zod';
import { HttpError, type HttpErrorDetail } from '../lib/http-error';

export interface ValidateSchemas {
  body?: ZodTypeAny;
  query?: ZodTypeAny;
  params?: ZodTypeAny;
}

const TARGETS = ['params', 'query', 'body'] as const;

/**
 * Validates req.params, req.query, and/or req.body with zod schemas,
 * storing parsed outputs in req.valid (since req.query is read-only in Express 5).
 */
export function validate(schemas: ValidateSchemas): RequestHandler {
  return (req, _res, next) => {
    const errors: HttpErrorDetail[] = [];
    const valid: NonNullable<Express.Request['valid']> = { ...req.valid };

    for (const target of TARGETS) {
      const schema = schemas[target];
      if (!schema) continue;

      const raw = target === 'body' ? (req.body ?? {}) : req[target];
      const parsed = schema.safeParse(raw);
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          errors.push({
            path: issue.path.length > 0 ? issue.path.map(String).join('.') : target,
            message: issue.message,
          });
        }
      } else {
        valid[target] = parsed.data;
      }
    }

    if (errors.length > 0) {
      throw new HttpError(400, 'Validation failed', errors);
    }

    req.valid = valid;
    next();
  };
}
