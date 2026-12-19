import type { RequestHandler } from 'express';
import prisma from '../lib/prisma';
import { verifyAccessToken } from '../lib/jwt';
import { HttpError } from '../lib/http-error';
import { logger } from '../lib/logger';

function extractBearerToken(authorization?: string): string | null {
  if (!authorization) return null;
  const match = /^Bearer\s+(.+)$/i.exec(authorization);
  const token = match?.[1]?.trim();
  return token ? token : null;
}

/**
 * Authenticates requests via Bearer access JWT and verifies the user is still active.
 */
export const auth: RequestHandler = async (req, _res, next) => {
  const token = extractBearerToken(req.headers.authorization);
  if (!token) {
    throw new HttpError(401, 'Not authorized, no token');
  }

  let userId: string;
  try {
    ({ id: userId } = verifyAccessToken(token));
  } catch (error) {
    (req.log ?? logger).warn({ err: error }, 'JWT verification failed');
    throw new HttpError(401, 'Not authorized, token failed');
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      isActive: true,
      createdAt: true,
    },
  });

  if (!user) {
    throw new HttpError(401, 'Not authorized, user not found');
  }

  if (!user.isActive) {
    throw new HttpError(403, 'Account is deactivated');
  }

  req.user = {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  };
  next();
};

/**
 * Restricts route access to users with the admin role.
 */
export const admin: RequestHandler = (req, _res, next) => {
  if (req.user && req.user.role === 'admin') {
    next();
  } else {
    throw new HttpError(403, 'Not authorized as an admin');
  }
};
