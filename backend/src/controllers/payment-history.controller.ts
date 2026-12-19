import type { RequestHandler } from 'express';
import type { Prisma } from '@prisma/client';
import prisma from '../lib/prisma';
import { HttpError } from '../lib/http-error';
import { pageMeta, parsePagination } from '../lib/pagination';
import type { PaymentIdParams, UserPaymentsQuery } from '../schemas/payment-history.schema';

/**
 * Lists the authenticated user's payments with pagination and optional status filter.
 */
export const getUserPayments: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw new HttpError(401, 'Not authorized');
  }

  const userId = req.user.id;
  const { status } = (req.valid?.query ?? {}) as UserPaymentsQuery;
  const { page, limit, skip, take } = parsePagination(req.valid?.query);

  const where: Prisma.PaymentWhereInput = { userId };
  if (status) {
    where.status = status;
  }

  const [total, payments] = await Promise.all([
    prisma.payment.count({ where }),
    prisma.payment.findMany({
      where,
      include: { order: true },
      skip,
      take,
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  res.status(200).json({
    message: 'User payments fetched successfully',
    data: payments,
    meta: pageMeta(total, page, limit),
  });
};

/**
 * Fetches full payment details by ID (Admin only).
 */
export const getPaymentById: RequestHandler = async (req, res) => {
  const { id } = req.valid?.params as PaymentIdParams;

  const payment = await prisma.payment.findUnique({
    where: { id },
    include: {
      order: {
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
      },
      user: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
    },
  });

  if (!payment) {
    throw new HttpError(404, 'Payment not found');
  }

  res.status(200).json({
    message: 'Payment details fetched successfully',
    data: payment,
  });
};
