import type { RequestHandler } from 'express';
import type { Prisma } from '@prisma/client';
import prisma from '../lib/prisma';
import { pageMeta, parsePagination } from '../lib/pagination';
import type { AdminPaymentsQuery } from '../schemas/admin-payment.schema';

function parseEndDate(raw: string): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return new Date(`${raw}T23:59:59.999Z`);
  }
  return new Date(raw);
}

/**
 * Lists all payments for admins with pagination, status, and date-range filters.
 */
export const getAdminPayments: RequestHandler = async (req, res) => {
  const { status, from, to } = (req.valid?.query ?? {}) as AdminPaymentsQuery;
  const { page, limit, skip, take } = parsePagination(req.valid?.query);

  const where: Prisma.PaymentWhereInput = {};

  if (status) {
    where.status = status;
  }

  if (from || to) {
    where.createdAt = {
      ...(from ? { gte: new Date(from) } : {}),
      ...(to ? { lte: parseEndDate(to) } : {}),
    };
  }

  const [total, payments] = await Promise.all([
    prisma.payment.count({ where }),
    prisma.payment.findMany({
      where,
      include: {
        order: {
          select: {
            id: true,
            orderNumber: true,
            status: true,
            totalPrice: true,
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
      skip,
      take,
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  res.status(200).json({
    message: 'Payments fetched successfully',
    data: payments,
    meta: pageMeta(total, page, limit),
  });
};
