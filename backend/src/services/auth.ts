import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import type { Role } from '@prisma/client';
import prisma, { Prisma } from '../lib/prisma';
import { env } from '../config/env';
import { generateAccessToken } from '../lib/jwt';
import { HttpError } from '../lib/http-error';

const BCRYPT_ROUNDS = 10;
const REFRESH_TOKEN_BYTES = 48;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  phone: string | null;
  isActive: boolean;
  createdAt: Date;
}

export interface AuthSession {
  user: PublicUser;
  accessToken: string;
  refreshToken: string;
}

/** Window in which re-presenting a just-rotated refresh token is treated as a race, not a replay. */
const REFRESH_REUSE_GRACE_MS = 30_000;
/** revokedAt marker for explicit revocations (logout, password change, deactivation, replay response): never in grace. */
const EXPLICIT_REVOKE = new Date(0);

export const PUBLIC_USER_SELECT = {
  id: true,
  name: true,
  email: true,
  role: true,
  phone: true,
  isActive: true,
  createdAt: true,
} as const;

type DbClient = Prisma.TransactionClient | typeof prisma;

function hashRefreshToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function generateRawRefreshToken(): string {
  return crypto.randomBytes(REFRESH_TOKEN_BYTES).toString('hex');
}

function getRefreshExpiry(now: Date): Date {
  return new Date(now.getTime() + env.REFRESH_TOKEN_TTL_DAYS * MS_PER_DAY);
}

function toPublicUser(user: PublicUser): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    phone: user.phone,
    isActive: user.isActive,
    createdAt: user.createdAt,
  };
}

async function issueSession(
  db: DbClient,
  user: PublicUser,
  ua?: string,
  now = new Date(),
): Promise<AuthSession> {
  const refreshToken = generateRawRefreshToken();
  await db.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash: hashRefreshToken(refreshToken),
      expiresAt: getRefreshExpiry(now),
      userAgent: ua ? ua.slice(0, 512) : null,
    },
  });

  return {
    user: toPublicUser(user),
    accessToken: generateAccessToken(user.id),
    refreshToken,
  };
}

async function findUserByEmailInsensitive(email: string) {
  const normalized = email.trim().toLowerCase();
  const exact = await prisma.user.findUnique({ where: { email: normalized } });
  if (exact) return exact;
  return prisma.user.findFirst({
    where: { email: { equals: email.trim(), mode: 'insensitive' } },
  });
}

/**
 * Registers a new user account and issues an initial access + refresh session.
 */
export async function register(
  input: { name: string; email: string; password: string },
  ua?: string,
): Promise<AuthSession> {
  const email = input.email.trim().toLowerCase();
  const existing = await findUserByEmailInsensitive(email);
  if (existing) {
    throw new HttpError(409, 'User with this email already exists');
  }

  const hashedPassword = await bcrypt.hash(input.password, BCRYPT_ROUNDS);

  try {
    return await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          name: input.name.trim(),
          email,
          password: hashedPassword,
        },
        select: PUBLIC_USER_SELECT,
      });

      return issueSession(tx, user, ua);
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new HttpError(409, 'User with this email already exists');
    }
    throw error;
  }
}

/**
 * Authenticates an active user by email and password and issues a new session.
 */
export async function login(
  email: string,
  password: string,
  ua?: string,
): Promise<AuthSession> {
  const user = await findUserByEmailInsensitive(email);
  if (!user) {
    throw new HttpError(401, 'Invalid credentials');
  }

  const isMatch = await bcrypt.compare(password, user.password);
  if (!isMatch) {
    throw new HttpError(401, 'Invalid credentials');
  }

  if (!user.isActive) {
    throw new HttpError(403, 'Account is deactivated');
  }

  return issueSession(prisma, user, ua);
}

/**
 * Rotates a refresh token. Replaying an already-revoked token revokes all tokens for that user.
 */
export async function refresh(rawToken: string, ua?: string): Promise<AuthSession> {
  if (!rawToken) {
    throw new HttpError(401, 'Refresh token missing');
  }

  const tokenHash = hashRefreshToken(rawToken);
  const record = await prisma.refreshToken.findUnique({
    where: { tokenHash },
    include: {
      user: {
        select: PUBLIC_USER_SELECT,
      },
    },
  });

  if (!record) {
    throw new HttpError(401, 'Invalid refresh token');
  }

  const now = new Date();

  if (record.revokedAt !== null) {
    // A token rotated moments ago is almost always a benign race (two tabs, an aborted navigation that never
    // received the new cookie), not theft: hand out a fresh session without killing the family.
    // Explicit revocations (logout, password change, deactivation) use EXPLICIT_REVOKE and never qualify.
    const rotatedRecently = now.getTime() - record.revokedAt.getTime() <= REFRESH_REUSE_GRACE_MS;
    if (!rotatedRecently || record.expiresAt <= now || !record.user.isActive) {
      await revokeAllForUser(record.userId);
      throw new HttpError(401, 'Refresh token reuse detected');
    }
    return prisma.$transaction((tx) => issueSession(tx, record.user, ua, now));
  }

  if (record.expiresAt <= now) {
    throw new HttpError(401, 'Refresh token expired');
  }

  if (!record.user.isActive) {
    await revokeAllForUser(record.userId);
    throw new HttpError(403, 'Account is deactivated');
  }

  // Rotate atomically; returning null on count === 0 lets us revoke the whole family outside a rolled-back tx.
  const rotated = await prisma.$transaction(async (tx) => {
    const revoked = await tx.refreshToken.updateMany({
      where: { id: record.id, revokedAt: null },
      data: { revokedAt: now },
    });
    if (revoked.count === 0) {
      return null;
    }
    return issueSession(tx, record.user, ua, now);
  });

  if (!rotated) {
    // Lost a rotation race to a parallel request for the same token: same benign case as above.
    return prisma.$transaction((tx) => issueSession(tx, record.user, ua, now));
  }

  return rotated;
}

/**
 * Revokes the presented refresh token if present.
 */
export async function logout(rawToken?: string): Promise<void> {
  if (!rawToken) return;

  await prisma.refreshToken.updateMany({
    where: { tokenHash: hashRefreshToken(rawToken), revokedAt: null },
    data: { revokedAt: EXPLICIT_REVOKE },
  });
}

/**
 * Revokes all active refresh tokens belonging to a user.
 */
export async function revokeAllForUser(
  userId: string,
  tx?: Prisma.TransactionClient,
): Promise<void> {
  const db = tx ?? prisma;
  await db.refreshToken.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: EXPLICIT_REVOKE },
  });
}

/**
 * Verifies the user's current password, updates it, and revokes all active refresh sessions.
 */
export async function changePassword(
  userId: string,
  current: string,
  next: string,
): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, password: true, isActive: true },
  });

  if (!user) {
    throw new HttpError(401, 'Not authorized, user not found');
  }

  if (!user.isActive) {
    throw new HttpError(403, 'Account is deactivated');
  }

  const isMatch = await bcrypt.compare(current, user.password);
  if (!isMatch) {
    // Use 400 rather than 401 so authenticated clients do not interpret this as an expired access token.
    throw new HttpError(400, 'Current password is incorrect');
  }

  const hashedPassword = await bcrypt.hash(next, BCRYPT_ROUNDS);

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: userId },
      data: { password: hashedPassword },
    });
    await revokeAllForUser(userId, tx);
  });
}
