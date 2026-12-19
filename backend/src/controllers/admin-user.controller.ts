import type { RequestHandler } from 'express';
import bcrypt from 'bcryptjs';
import prisma, { Prisma } from '../lib/prisma';
import { HttpError } from '../lib/http-error';
import { audit } from '../lib/audit';
import { pageMeta, parsePagination } from '../lib/pagination';
import { revokeAllForUser } from '../services/auth';
import type {
  ListUsersQuery,
  ResetPasswordBody,
  UpdateUserBody,
  UserIdParams,
} from '../schemas/admin-user.schema';

const PUBLIC_USER_SELECT = {
  id: true,
  name: true,
  email: true,
  role: true,
  phone: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} as const;

/**
 * Lists users with optional search, role, and isActive filters and pagination.
 */
export const listUsers: RequestHandler = async (req, res) => {
  const { page, limit, skip, take } = parsePagination(req.query);
  const { search, role, isActive } = (req.valid?.query ?? {}) as ListUsersQuery;

  const where: Prisma.UserWhereInput = {
    ...(role ? { role } : {}),
    ...(isActive !== undefined ? { isActive } : {}),
    ...(search && search.length > 0
      ? {
          OR: [
            { name: { contains: search, mode: 'insensitive' } },
            { email: { contains: search, mode: 'insensitive' } },
          ],
        }
      : {}),
  };

  const [total, users] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      select: PUBLIC_USER_SELECT,
      orderBy: { createdAt: 'desc' },
      skip,
      take,
    }),
  ]);

  res.status(200).json({
    message: 'Users fetched successfully',
    data: users,
    meta: pageMeta(total, page, limit),
  });
};

/**
 * Fetches a single user's profile along with orderCount and totalSpent from completed payments.
 */
export const getUserById: RequestHandler = async (req, res) => {
  const { id } = req.valid?.params as UserIdParams;

  const [user, orderCount, paymentAgg] = await Promise.all([
    prisma.user.findUnique({
      where: { id },
      select: PUBLIC_USER_SELECT,
    }),
    prisma.order.count({
      where: { userId: id },
    }),
    prisma.payment.aggregate({
      where: { userId: id, status: 'completed' },
      _sum: { amount: true },
    }),
  ]);

  if (!user) {
    throw new HttpError(404, 'User not found');
  }

  res.status(200).json({
    message: 'User fetched successfully',
    data: {
      ...user,
      orderCount,
      totalSpent: paymentAgg._sum.amount ?? 0,
    },
  });
};

/**
 * Updates a user's role or isActive flag while enforcing self-protection and last-admin guards.
 */
export const updateUser: RequestHandler = async (req, res) => {
  const { id } = req.valid?.params as UserIdParams;
  const { role, isActive } = (req.valid?.body ?? {}) as UpdateUserBody;

  const updated = await prisma.$transaction(async (tx) => {
    const target = await tx.user.findUnique({
      where: { id },
      select: { id: true, role: true, isActive: true },
    });

    if (!target) {
      throw new HttpError(404, 'User not found');
    }

    if (id === req.user?.id) {
      if (role !== undefined && role !== 'admin') {
        throw new HttpError(409, 'Cannot demote yourself');
      }
      if (isActive === false) {
        throw new HttpError(409, 'Cannot deactivate yourself');
      }
    }

    const wasActiveAdmin = target.role === 'admin' && target.isActive;
    const nextRole = role ?? target.role;
    const nextActive = isActive ?? target.isActive;
    const willRemainActiveAdmin = nextRole === 'admin' && nextActive;

    if (wasActiveAdmin && !willRemainActiveAdmin) {
      const otherActiveAdmins = await tx.user.count({
        where: {
          role: 'admin',
          isActive: true,
          id: { not: id },
        },
      });
      if (otherActiveAdmins === 0) {
        throw new HttpError(409, 'Cannot demote or deactivate the last active admin');
      }
    }

    const saved = await tx.user.update({
      where: { id },
      data: {
        ...(role !== undefined ? { role } : {}),
        ...(isActive !== undefined ? { isActive } : {}),
      },
      select: PUBLIC_USER_SELECT,
    });

    if (isActive === false) {
      await revokeAllForUser(id, tx);
    }

    await audit(
      req,
      'user.update',
      'User',
      id,
      {
        ...(role !== undefined ? { role } : {}),
        ...(isActive !== undefined ? { isActive } : {}),
      },
      tx,
    );

    return saved;
  });

  res.status(200).json({
    message: 'User updated successfully',
    data: updated,
  });
};

/**
 * Resets a user's password, revokes all their refresh tokens, and records an audit log.
 */
export const resetUserPassword: RequestHandler = async (req, res) => {
  const { id } = req.valid?.params as UserIdParams;
  const { newPassword } = (req.valid?.body ?? {}) as ResetPasswordBody;

  const hashedPassword = await bcrypt.hash(newPassword, 10);

  await prisma.$transaction(async (tx) => {
    const existing = await tx.user.findUnique({
      where: { id },
      select: { id: true },
    });

    if (!existing) {
      throw new HttpError(404, 'User not found');
    }

    await tx.user.update({
      where: { id },
      data: { password: hashedPassword },
    });

    await revokeAllForUser(id, tx);
    await audit(req, 'user.reset_password', 'User', id, {}, tx);
  });

  res.status(200).json({
    message: 'Password reset successfully',
    data: null,
  });
};
