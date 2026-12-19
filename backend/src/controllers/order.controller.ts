import type { RequestHandler } from 'express';
import prisma, { Prisma } from '../lib/prisma';
import { HttpError } from '../lib/http-error';
import { parsePagination, pageMeta } from '../lib/pagination';
import { audit } from '../lib/audit';
import {
  cancelOrder,
  cancelOrderInTx,
  createOrderFromCart,
  transitionOrder,
} from '../services/orders';
import type {
  AdminOrdersQuery,
  CreateOrderBody,
  OrderIdParams,
  UpdateOrderStatusBody,
  UserOrdersQuery,
} from '../schemas/order.schema';

const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const PG_INT4_MAX = 2147483647;

const orderDetailInclude = {
  user: {
    select: {
      id: true,
      name: true,
      email: true,
    },
  },
  items: true,
  payments: true,
  statusHistory: {
    orderBy: { createdAt: 'asc' as const },
  },
} satisfies Prisma.OrderInclude;

function requireAuthUser(req: Parameters<RequestHandler>[0]): NonNullable<Express.Request['user']> {
  if (!req.user) {
    throw new HttpError(401, 'Not authorized');
  }
  return req.user;
}

export const createOrder: RequestHandler = async (req, res) => {
  const user = requireAuthUser(req);
  const { addressId, couponCode } = (req.valid?.body ?? req.body) as CreateOrderBody;

  const order = await createOrderFromCart(user.id, { addressId, couponCode });

  res.status(201).json({
    message: 'Order created successfully',
    data: order,
  });
};

export const getOrders: RequestHandler = async (req, res) => {
  const query = (req.valid?.query ?? req.query) as AdminOrdersQuery;
  const { page, limit, skip, take } = parsePagination(query);

  const filter: Prisma.OrderWhereInput = {};
  if (query.status) {
    filter.status = query.status;
  }

  if (query.search) {
    const orFilters: Prisma.OrderWhereInput[] = [
      { user: { email: { contains: query.search, mode: 'insensitive' } } },
    ];
    const numericCandidate = query.search.startsWith('#')
      ? query.search.slice(1)
      : query.search;
    if (/^\d+$/.test(numericCandidate)) {
      const num = Number(numericCandidate);
      if (Number.isSafeInteger(num) && num >= 1 && num <= PG_INT4_MAX) {
        orFilters.push({ orderNumber: num });
      }
    }
    filter.OR = orFilters;
  }

  if (query.from || query.to) {
    const createdAt: Prisma.DateTimeFilter = {};
    if (query.from) {
      createdAt.gte = new Date(query.from);
    }
    if (query.to) {
      createdAt.lte = DATE_ONLY_REGEX.test(query.to)
        ? new Date(`${query.to}T23:59:59.999Z`)
        : new Date(query.to);
    }
    filter.createdAt = createdAt;
  }

  const [total, orders] = await Promise.all([
    prisma.order.count({ where: filter }),
    prisma.order.findMany({
      where: filter,
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        items: true,
        payments: true,
      },
      skip,
      take,
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  res.status(200).json({
    message: 'Orders fetched successfully',
    data: orders,
    meta: pageMeta(total, page, limit),
  });
};

export const getUserOrders: RequestHandler = async (req, res) => {
  const user = requireAuthUser(req);
  const query = (req.valid?.query ?? req.query) as UserOrdersQuery;
  const { page, limit, skip, take } = parsePagination(query);

  const filter: Prisma.OrderWhereInput = { userId: user.id };
  if (query.status) {
    filter.status = query.status;
  }

  const [total, orders] = await Promise.all([
    prisma.order.count({ where: filter }),
    prisma.order.findMany({
      where: filter,
      include: {
        items: true,
        payments: true,
      },
      skip,
      take,
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  res.status(200).json({
    message: 'User orders fetched successfully',
    data: orders,
    meta: pageMeta(total, page, limit),
  });
};

export const getOrderById: RequestHandler = async (req, res) => {
  const user = requireAuthUser(req);
  const { id } = (req.valid?.params ?? req.params) as OrderIdParams;

  const where: Prisma.OrderWhereInput =
    user.role === 'admin' ? { id } : { id, userId: user.id };

  const order = await prisma.order.findFirst({
    where,
    include: orderDetailInclude,
  });

  if (!order) {
    throw new HttpError(404, 'Order not found');
  }

  res.status(200).json({
    message: 'Order details fetched successfully',
    data: order,
  });
};

export const cancelUserOrder: RequestHandler = async (req, res) => {
  const user = requireAuthUser(req);
  const { id } = (req.valid?.params ?? req.params) as OrderIdParams;

  await cancelOrder(id, { id: user.id, role: 'user' });

  const order = await prisma.order.findUniqueOrThrow({
    where: { id },
    include: orderDetailInclude,
  });

  res.status(200).json({
    message: 'Order cancelled successfully',
    data: order,
  });
};

export const updateOrderStatus: RequestHandler = async (req, res) => {
  const user = requireAuthUser(req);
  const { id } = (req.valid?.params ?? req.params) as OrderIdParams;
  const { status, note } = (req.valid?.body ?? req.body) as UpdateOrderStatusBody;

  const order = await prisma.$transaction(async (tx) => {
    const existing = await tx.order.findUnique({
      where: { id },
      select: { status: true },
    });
    if (!existing) {
      throw new HttpError(404, 'Order not found');
    }

    if (status === 'cancelled') {
      await cancelOrderInTx(tx, id, { id: user.id, role: 'admin' }, note);
    } else {
      await transitionOrder(tx, id, status, { actorId: user.id, note });
    }

    await audit(
      req,
      'order.status.update',
      'order',
      id,
      {
        fromStatus: existing.status,
        toStatus: status,
        ...(note ? { note } : {}),
      },
      tx,
    );

    return tx.order.findUniqueOrThrow({
      where: { id },
      include: orderDetailInclude,
    });
  });

  res.status(200).json({
    message: 'Order status updated successfully',
    data: order,
  });
};
