import crypto from 'node:crypto';
import type { OrderStatus, PaymentStatus, Prisma } from '@prisma/client';
import { prisma, Prisma as PrismaNs } from './helpers';

export async function createVariant(
  productId: string,
  overrides: {
    name?: string;
    sku?: string | null;
    price?: number | string | Prisma.Decimal | null;
    stock?: number;
    isActive?: boolean;
  } = {},
) {
  const suffix = crypto.randomUUID().slice(0, 8);
  return prisma.productVariant.create({
    data: {
      productId,
      name: overrides.name ?? `Variant ${suffix}`,
      sku: overrides.sku === undefined ? `VAR-${suffix}` : overrides.sku,
      price:
        overrides.price === undefined
          ? null
          : overrides.price === null
            ? null
            : new PrismaNs.Decimal(overrides.price),
      stock: overrides.stock ?? 10,
      isActive: overrides.isActive ?? true,
    },
  });
}

export async function createOrderWithItemsAndPayment(opts: {
  userId: string;
  status?: OrderStatus;
  paymentStatus?: PaymentStatus;
  createdAt?: Date;
  paymentCreatedAt?: Date;
  items: Array<{
    productId: string;
    variantId?: string | null;
    name: string;
    unitPrice: number;
    quantity: number;
  }>;
}) {
  const subtotalNum = opts.items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
  const subtotal = new PrismaNs.Decimal(subtotalNum.toFixed(2));
  const status = opts.status ?? 'paid';

  const order = await prisma.order.create({
    data: {
      userId: opts.userId,
      subtotal,
      discountTotal: new PrismaNs.Decimal(0),
      totalPrice: subtotal,
      shippingAddress: { fullName: 'Test User', line1: '123 Main St', city: 'NYC', country: 'US' },
      status,
      ...(opts.createdAt ? { createdAt: opts.createdAt } : {}),
      items: {
        create: opts.items.map((item) => ({
          productId: item.productId,
          variantId: item.variantId ?? null,
          name: item.name,
          unitPrice: new PrismaNs.Decimal(item.unitPrice.toFixed(2)),
          quantity: item.quantity,
          lineTotal: new PrismaNs.Decimal((item.unitPrice * item.quantity).toFixed(2)),
        })),
      },
    },
    include: { items: true },
  });

  const payment = opts.paymentStatus
    ? await prisma.payment.create({
        data: {
          orderId: order.id,
          userId: opts.userId,
          amount: subtotal,
          status: opts.paymentStatus,
          ...(opts.paymentCreatedAt ? { createdAt: opts.paymentCreatedAt } : {}),
        },
      })
    : null;

  return { order, payment };
}
