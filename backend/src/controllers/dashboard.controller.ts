import type { RequestHandler } from 'express';
import prisma, { Prisma } from '../lib/prisma';

const REVENUE_WINDOW_DAYS = 30;

interface RevenueByDayEntry {
  date: string;
  revenue: number;
  orders: number;
}

interface TopSellingProductEntry {
  productId: string;
  name: string;
  imageUrl: string | null;
  unitsSold: number;
  revenue: number;
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Fetches dashboard sales, inventory, revenue-by-day, top-selling products,
 * ordersToday, and newUsers30d analytics for admins.
 */
export const getSalesAnalytics: RequestHandler = async (_req, res) => {
  const now = new Date();
  const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const revenueStartUtc = new Date(todayUtc);
  revenueStartUtc.setUTCDate(revenueStartUtc.getUTCDate() - (REVENUE_WINDOW_DAYS - 1));
  const thirtyDaysAgo = new Date(now.getTime() - REVENUE_WINDOW_DAYS * 24 * 60 * 60 * 1000);

  const [
    totalSales,
    salesByStatus,
    recentOrders,
    productsCount,
    lowStockProducts,
    revenueRows,
    topSellingRows,
    ordersToday,
    newUsers30d,
  ] = await Promise.all([
    prisma.payment.aggregate({
      where: { status: 'completed' },
      _sum: { amount: true },
    }),
    prisma.order.groupBy({
      by: ['status'],
      _count: { _all: true },
      _sum: { totalPrice: true },
    }),
    prisma.order.findMany({
      take: 5,
      orderBy: { createdAt: 'desc' },
      include: {
        user: {
          select: {
            name: true,
            email: true,
          },
        },
        payments: true,
      },
    }),
    prisma.product.count(),
    prisma.product.findMany({
      where: {
        isActive: true,
        stock: { lte: 5 },
      },
      orderBy: { stock: 'asc' },
      take: 10,
    }),
    prisma.$queryRaw<Array<{ date: string; revenue: number; orders: number }>>(Prisma.sql`
      SELECT
        TO_CHAR(DATE_TRUNC('day', p."createdAt" AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS "date",
        COALESCE(SUM(p.amount), 0)::float8 AS "revenue",
        COUNT(*)::int AS "orders"
      FROM "Payment" p
      JOIN "Order" o ON o.id = p."orderId"
      WHERE p.status = 'completed'
        AND o.status NOT IN ('cancelled', 'refunded')
        AND p."createdAt" >= ${revenueStartUtc}
      GROUP BY 1
    `),
    prisma.$queryRaw<TopSellingProductEntry[]>(Prisma.sql`
      SELECT
        oi."productId" AS "productId",
        p.name AS "name",
        p."imageUrl" AS "imageUrl",
        COALESCE(SUM(oi.quantity), 0)::int AS "unitsSold",
        COALESCE(SUM(oi."lineTotal"), 0)::float8 AS "revenue"
      FROM "OrderItem" oi
      JOIN "Order" o ON o.id = oi."orderId"
      JOIN "Product" p ON p.id = oi."productId"
      WHERE o.status NOT IN ('cancelled', 'refunded')
      GROUP BY oi."productId", p.name, p."imageUrl"
      ORDER BY "unitsSold" DESC, "revenue" DESC
      LIMIT 5
    `),
    prisma.order.count({
      where: { createdAt: { gte: todayUtc } },
    }),
    prisma.user.count({
      where: { createdAt: { gte: thirtyDaysAgo } },
    }),
  ]);

  const revenueMap = new Map(
    revenueRows.map((row) => [
      row.date,
      { revenue: roundMoney(Number(row.revenue)), orders: Number(row.orders) },
    ]),
  );

  const revenueByDay: RevenueByDayEntry[] = [];
  for (let offset = 0; offset < REVENUE_WINDOW_DAYS; offset++) {
    const day = new Date(revenueStartUtc);
    day.setUTCDate(revenueStartUtc.getUTCDate() + offset);
    const dateKey = day.toISOString().slice(0, 10);
    const entry = revenueMap.get(dateKey);
    revenueByDay.push({
      date: dateKey,
      revenue: entry?.revenue ?? 0,
      orders: entry?.orders ?? 0,
    });
  }

  const topSellingProducts: TopSellingProductEntry[] = topSellingRows.map((row) => ({
    productId: row.productId,
    name: row.name,
    imageUrl: row.imageUrl ?? null,
    unitsSold: Number(row.unitsSold),
    revenue: roundMoney(Number(row.revenue)),
  }));

  res.status(200).json({
    message: 'Dashboard analytics fetched successfully',
    data: {
      totalSales: totalSales._sum.amount || 0,
      salesByStatus,
      recentOrders,
      inventory: {
        totalProducts: productsCount,
        lowStockProducts,
      },
      topSellingProducts,
      revenueByDay,
      ordersToday,
      newUsers30d,
    },
  });
};
