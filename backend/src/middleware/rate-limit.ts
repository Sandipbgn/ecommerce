import { rateLimit, type RateLimitRequestHandler } from 'express-rate-limit';

const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;
const DEFAULT_AUTH_RATE_LIMIT_MAX = 10;

function getAuthRateLimitMax(): number {
  const raw = process.env.AUTH_RATE_LIMIT_MAX;
  if (!raw) return DEFAULT_AUTH_RATE_LIMIT_MAX;
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : DEFAULT_AUTH_RATE_LIMIT_MAX;
}

/**
 * Creates a rate limiter for auth endpoints (10 req / 15 min / IP by default,
 * overridable via AUTH_RATE_LIMIT_MAX in tests).
 */
export function createAuthRateLimiter(): RateLimitRequestHandler {
  return rateLimit({
    windowMs: FIFTEEN_MINUTES_MS,
    limit: () => getAuthRateLimitMax(),
    skipSuccessfulRequests: true, // only failed attempts count, so shared IPs (offices, NAT) are not locked out by normal logins
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { message: 'Too many requests, please try again later.' },
  });
}

export const authRateLimiter = createAuthRateLimiter();
