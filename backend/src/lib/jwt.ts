import jwt, { type SignOptions } from 'jsonwebtoken';
import { env } from '../config/env';

function parseExpiresIn(raw: string): SignOptions['expiresIn'] {
  if (/^\d+$/.test(raw)) {
    return Number(raw);
  }
  // 3rd-party boundary: @types/jsonwebtoken restricts expiresIn to ms StringValue template literals, while env supplies a validated string.
  return raw as SignOptions['expiresIn'];
}

/**
 * Signs a short-lived access JWT for the given user ID.
 */
export function generateAccessToken(id: string): string {
  return jwt.sign({ id }, env.JWT_SECRET, {
    expiresIn: parseExpiresIn(env.ACCESS_TOKEN_TTL),
  });
}

/**
 * Verifies an access JWT and returns the embedded user ID.
 */
export function verifyAccessToken(token: string): { id: string } {
  const decoded = jwt.verify(token, env.JWT_SECRET);
  if (typeof decoded !== 'object' || decoded === null || typeof decoded.id !== 'string') {
    throw new Error('Invalid token payload');
  }
  return { id: decoded.id };
}

export default generateAccessToken;
