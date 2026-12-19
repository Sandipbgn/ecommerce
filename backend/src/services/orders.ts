import type { Order, OrderStatus } from '@prisma/client';
import prisma, { Prisma } from '../lib/prisma';
import { HttpError } from '../lib/http-error';
import { env } from '../config/env';
import { logger } from '../lib/logger';
import { adjustStock } from './inventory';
import { priceCart } from './pricing';
import { redeemCoupon, releaseCoupon } from './coupons';

export const ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  pending: ['paid', 'cancelled'],
  paid: ['shipped', 'refunded'],
  shipped: ['delivered', 'refunded'],
  delivered: ['refunded'],
  cancelled: [],
  refunded: [],
};

export type OrderWithItems = Prisma.OrderGetPayload<{
  include: { items: true };
}>;

/**
 * Creates a pending order from the user's cart inside a single database transaction:
 * validates address ownership, prices current catalog state, snapshots items,
 * redeems any coupon, creates initial status event, decrements stock, and clears cart.
 */
export async function createOrderFromCart(
  userId: string,
  input: { addressId: string; couponCode?: string },
): Promise<OrderWithItems> {
  return prisma.$transaction(async (tx) => {
    const address = await tx.address.findFirst({
      where: { id: input.addressId, userId },
    });
    if (!address) {
      throw new HttpError(404, 'Address not found');
    }

    const { lines, subtotal } = await priceCart(tx, userId);
    if (lines.length === 0) {
      throw new HttpError(400, 'Your cart is empty');
    }

    const shippingAddress: Prisma.InputJsonValue = {
      fullName: address.fullName,
      phone: address.phone,
      line1: address.line1,
      line2: address.line2,
      city: address.city,
      state: address.state,
      postalCode: address.postalCode,
      country: address.country,
    };

    const createdOrder = await tx.order.create({
      data: {
        userId,
        subtotal,
        discountTotal: new Prisma.Decimal(0),
        totalPrice: subtotal,
        couponCode: null,
        shippingAddress,
        status: 'pending',
        items: {
          create: lines.map((line) => ({
            productId: line.productId,
            variantId: line.variantId,
            name: line.product.name,
            variantName: line.variantName,
            sku: line.sku,
            imageUrl: line.product.imageUrl,
            unitPrice: line.unitPrice,
            quantity: line.quantity,
            lineTotal: line.lineTotal,
          })),
        },
        statusHistory: {
          create: {
            fromStatus: null,
            toStatus: 'pending',
            actorId: userId,
          },
        },
      },
      include: { items: true },
    });

    let finalOrder = createdOrder;
    const trimmedCode = input.couponCode?.trim();
    if (trimmedCode) {
      const redeemed = await redeemCoupon(tx, {
        code: trimmedCode,
        userId,
        subtotal,
        orderId: createdOrder.id,
      });

      const discount = redeemed.discount.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
      const totalPrice = Prisma.Decimal.max(
        new Prisma.Decimal(0),
        subtotal.sub(discount),
      ).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

      finalOrder = await tx.order.update({
        where: { id: createdOrder.id },
        data: {
          couponCode: redeemed.code,
          discountTotal: discount,
          totalPrice,
        },
        include: { items: true },
      });
    }

    // Sort deterministically to prevent lock-order deadlocks on overlapping items
    const sortedLines = [...lines].sort((a, b) =>
      `${a.productId}:${a.variantId ?? ''}`.localeCompare(
        `${b.productId}:${b.variantId ?? ''}`,
      ),
    );
    for (const line of sortedLines) {
      await adjustStock(tx, {
        productId: line.productId,
        variantId: line.variantId,
        delta: -line.quantity,
        reason: 'order',
        refId: createdOrder.id,
        actorId: userId,
      });
    }

    await tx.cartItem.deleteMany({
      where: { userId },
    });

    return finalOrder;
  });
}

/**
 * Transitions an order along ORDER_TRANSITIONS using a conditional update
 * and records an OrderStatusEvent inside the provided transaction.
 */
export async function transitionOrder(
  tx: Prisma.TransactionClient,
  orderId: string,
  to: OrderStatus,
  ctx: { actorId?: string; note?: string } = {},
): Promise<Order> {
  const order = await tx.order.findUnique({ where: { id: orderId } });
  if (!order) {
    throw new HttpError(404, 'Order not found');
  }

  if (!ORDER_TRANSITIONS[order.status].includes(to)) {
    throw new HttpError(
      409,
      `Cannot transition order from ${order.status} to ${to}`,
    );
  }

  const updated = await tx.order.updateMany({
    where: { id: orderId, status: order.status },
    data: { status: to },
  });
  if (updated.count === 0) {
    throw new HttpError(409, 'Order status changed concurrently');
  }

  await tx.orderStatusEvent.create({
    data: {
      orderId,
      fromStatus: order.status,
      toStatus: to,
      note: ctx.note ?? null,
      actorId: ctx.actorId ?? null,
    },
  });

  return tx.order.findUniqueOrThrow({ where: { id: orderId } });
}

/**
 * Cancels a pending order within a transaction, restocking items and releasing any coupon.
 */
export async function cancelOrderInTx(
  tx: Prisma.TransactionClient,
  orderId: string,
  actor: { id?: string; role: 'user' | 'admin' | 'system' },
  note?: string,
): Promise<Order> {
  const order = await tx.order.findUnique({
    where: { id: orderId },
    include: { items: true },
  });
  if (!order) {
    throw new HttpError(404, 'Order not found');
  }

  if (actor.role === 'user' && order.userId !== actor.id) {
    throw new HttpError(404, 'Order not found');
  }

  const transitioned = await transitionOrder(tx, orderId, 'cancelled', {
    actorId: actor.id,
    note,
  });

  const sortedItems = [...order.items].sort((a, b) =>
    `${a.productId}:${a.variantId ?? ''}`.localeCompare(
      `${b.productId}:${b.variantId ?? ''}`,
    ),
  );
  for (const item of sortedItems) {
    await adjustStock(tx, {
      productId: item.productId,
      variantId: item.variantId,
      delta: item.quantity,
      reason: 'cancel',
      refId: orderId,
      actorId: actor.id,
      note,
    });
  }

  await releaseCoupon(tx, orderId);

  return transitioned;
}

/**
 * Cancels a pending order (owner or admin), restocking items and releasing any coupon.
 */
export async function cancelOrder(
  orderId: string,
  actor: { id: string; role: 'user' | 'admin' },
  opts?: { note?: string },
): Promise<Order> {
  return prisma.$transaction((tx) =>
    cancelOrderInTx(tx, orderId, actor, opts?.note),
  );
}

/**
 * Cancels pending orders older than PENDING_ORDER_TTL_MINUTES and restocks their items.
 */
export async function expirePendingOrders(now: Date = new Date()): Promise<number> {
  const cutoff = new Date(
    now.getTime() - env.PENDING_ORDER_TTL_MINUTES * 60_000,
  );
  const staleOrders = await prisma.order.findMany({
    where: {
      status: 'pending',
      createdAt: { lt: cutoff },
    },
    select: { id: true },
  });

  let cancelledCount = 0;
  for (const { id } of staleOrders) {
    try {
      await prisma.$transaction((tx) =>
        cancelOrderInTx(
          tx,
          id,
          { role: 'system' },
          'Expired pending order',
        ),
      );
      cancelledCount += 1;
    } catch (err) {
      if (err instanceof HttpError && err.status === 409) {
        continue;
      }
      logger.error({ err, orderId: id }, 'Failed to expire pending order');
    }
  }

  return cancelledCount;
}

const EXPIRY_INTERVAL_MS = 15 * 60 * 1000;

/**
 * Starts the background pending-order expiry timer (unref'd).
 */
export function startOrderExpiryJob(): NodeJS.Timeout {
  // ponytail: in-process timer, move to a queue if multiple instances run
  const timer = setInterval(() => {
    void expirePendingOrders().catch((err) => {
      logger.error({ err }, 'Order expiry job failed');
    });
  }, EXPIRY_INTERVAL_MS);
  timer.unref();
  return timer;
}
