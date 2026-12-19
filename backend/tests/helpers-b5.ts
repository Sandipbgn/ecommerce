import crypto from 'node:crypto';
import type { Response } from 'supertest';
import { prisma, Prisma, resetDb, createUser } from './helpers';

export { prisma, Prisma, resetDb, createUser };

export interface ParsedSetCookie {
  name: string;
  value: string;
  cookiePair: string;
  rawHeader: string;
  attributes: Record<string, string | true>;
}

/**
 * Extracts a named cookie and its attributes from a Supertest response's Set-Cookie header.
 */
export function extractSetCookie(res: Response, cookieName = 'rt'): ParsedSetCookie | null {
  const header: unknown = res.headers['set-cookie'];
  const list: string[] = Array.isArray(header)
    ? header.filter((item): item is string => typeof item === 'string')
    : typeof header === 'string'
      ? [header]
      : [];

  for (const rawHeader of list) {
    const parts = rawHeader.split(';').map((part: string) => part.trim());
    const [nameValue, ...attrParts] = parts;
    if (!nameValue) continue;

    const eqIdx = nameValue.indexOf('=');
    if (eqIdx === -1) continue;

    const name = nameValue.slice(0, eqIdx);
    if (name !== cookieName) continue;

    const value = decodeURIComponent(nameValue.slice(eqIdx + 1));
    const attributes: Record<string, string | true> = {};

    for (const attr of attrParts) {
      const attrEq = attr.indexOf('=');
      if (attrEq === -1) {
        attributes[attr.toLowerCase()] = true;
      } else {
        attributes[attr.slice(0, attrEq).toLowerCase()] = attr.slice(attrEq + 1);
      }
    }

    return {
      name,
      value,
      cookiePair: `${name}=${encodeURIComponent(value)}`,
      rawHeader,
      attributes,
    };
  }

  return null;
}

/**
 * Computes the hex-encoded SHA-256 hash of a raw token.
 */
export function sha256Hex(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}
