import type { RequestHandler } from 'express';
import prisma, { Prisma } from '../lib/prisma';
import { formatCsvHeader, formatCsvRows } from '../lib/csv';
import type { ExportOrdersQuery } from '../schemas/admin-order.schema';

const ORDER_EXPORT_HEADERS = [
  'orderNumber',
  'id',
  'status',
  'customerName',
  'customerEmail',
  'subtotal',
  'discountTotal',
  'totalPrice',
  'couponCode',
  'itemCount',
  'createdAt',
];

const BATCH_SIZE = 500;
const MAX_PG_INT4 = 2_147_483_647;

function parseEndDate(raw: string): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return new Date(`${raw}T23:59:59.999Z`);
  }
  return new Date(raw);
}

/**
 * Streams filtered orders as a formula-safe CSV download for admins.
 */
export const exportOrdersCsv: RequestHandler = async (req, res) => {
  const { status, search, from, to } = (req.valid?.query ?? {}) as ExportOrdersQuery;

  const where: Prisma.OrderWhereInput = {};

  if (status) {
    where.status = status;
  }

  if (from || to) {
    where.createdAt = {
      ...(from ? { gte: new Date(from) } : {}),
      ...(to ? { lte: parseEndDate(to) } : {}),
    };
  }

  if (search && search.length > 0) {
    const emailFilter: Prisma.OrderWhereInput = {
      user: { email: { contains: search, mode: 'insensitive' } },
    };
    if (/^\d+$/.test(search)) {
      const parsedNum = Number(search);
      if (Number.isSafeInteger(parsedNum) && parsedNum <= MAX_PG_INT4) {
        where.OR = [{ orderNumber: parsedNum }, emailFilter];
      } else {
        Object.assign(where, emailFilter);
      }
    } else {
      Object.assign(where, emailFilter);
    }
  }

  res.status(200);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="orders.csv"');
  res.write(formatCsvHeader(ORDER_EXPORT_HEADERS));

  let cursorId: string | undefined;

  while (true) {
    const batch = await prisma.order.findMany({
      where,
      include: {
        user: { select: { name: true, email: true } },
        items: { select: { quantity: true } },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: BATCH_SIZE,
      ...(cursorId ? { skip: 1, cursor: { id: cursorId } } : {}),
    });

    if (batch.length === 0) {
      break;
    }

    const rows = batch.map((order) => ({
      orderNumber: order.orderNumber,
      id: order.id,
      status: order.status,
      customerName: order.user.name,
      customerEmail: order.user.email,
      subtotal: order.subtotal,
      discountTotal: order.discountTotal,
      totalPrice: order.totalPrice,
      couponCode: order.couponCode ?? '',
      itemCount: order.items.reduce((sum, item) => sum + item.quantity, 0),
      createdAt: order.createdAt,
    }));

    res.write(`\n${formatCsvRows(rows, ORDER_EXPORT_HEADERS)}`);

    if (batch.length < BATCH_SIZE) {
      break;
    }
    cursorId = batch[batch.length - 1].id;
  }

  res.end();
};
