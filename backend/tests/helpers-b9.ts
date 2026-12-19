import crypto from 'node:crypto';
import type { OrderStatus, PaymentStatus } from '@prisma/client';
import { prisma, Prisma, resetDb, createUser, createProduct } from './helpers';

export { prisma, Prisma, resetDb, createUser, createProduct };

export interface SeedOrderItemInput {
  productId: string;
  variantId?: string | null;
  name?: string;
  variantName?: string | null;
  sku?: string | null;
  unitPrice?: number | string | Prisma.Decimal;
  quantity?: number;
}

/**
 * Creates an order with line items, optional initial status event, and optional payment
 * directly via Prisma so payment tests stay independent of order-creation endpoints.
 */
export async function createTestOrder({
  userId,
  status = 'pending',
  items,
  payment,
}: {
  userId: string;
  status?: OrderStatus;
  items?: SeedOrderItemInput[];
  payment?: {
    status?: PaymentStatus;
    transactionId?: string | null;
    paypalOrderId?: string | null;
    captureId?: string | null;
    amount?: number | string | Prisma.Decimal;
  };
} = { userId: '' }) {
  const resolvedItems: SeedOrderItemInput[] =
    items && items.length > 0
      ? items
      : [
          {
            productId: (await createProduct({ price: 25, stock: 10 })).id,
            name: 'Default Product',
            unitPrice: 25,
            quantity: 2,
          },
        ];

  const builtItems = resolvedItems.map((item) => {
    const unitPrice = new Prisma.Decimal(item.unitPrice ?? 25);
    const quantity = item.quantity ?? 1;
    return {
      productId: item.productId,
      variantId: item.variantId ?? null,
      name: item.name ?? 'Test Product',
      variantName: item.variantName ?? null,
      sku: item.sku ?? null,
      unitPrice,
      quantity,
      lineTotal: unitPrice.mul(quantity),
    };
  });

  const subtotal = builtItems.reduce(
    (sum, item) => sum.add(item.lineTotal),
    new Prisma.Decimal(0),
  );

  const order = await prisma.order.create({
    data: {
      userId,
      subtotal,
      discountTotal: new Prisma.Decimal(0),
      totalPrice: subtotal,
      shippingAddress: {
        fullName: 'Test Buyer',
        phone: '555-0100',
        line1: '123 Main St',
        city: 'Austin',
        state: 'TX',
        postalCode: '78701',
        country: 'US',
      },
      status,
      items: {
        create: builtItems,
      },
      statusHistory: {
        create:
          status === 'pending'
            ? [{ fromStatus: null, toStatus: 'pending', actorId: userId }]
            : [
                { fromStatus: null, toStatus: 'pending', actorId: userId },
                { fromStatus: 'pending', toStatus: status, actorId: userId },
              ],
      },
    },
    include: {
      items: true,
      statusHistory: true,
    },
  });

  const createdPayment = payment
    ? await prisma.payment.create({
        data: {
          orderId: order.id,
          userId,
          amount: payment.amount !== undefined ? new Prisma.Decimal(payment.amount) : subtotal,
          status: payment.status ?? 'pending',
          transactionId: payment.transactionId ?? null,
          paypalOrderId: payment.paypalOrderId ?? null,
          captureId: payment.captureId ?? null,
        },
      })
    : null;

  return { order, payment: createdPayment };
}

export function buildPayPalWebhookHeaders(overrides: Record<string, string> = {}): Record<string, string> {
  return {
    'paypal-auth-algo': 'SHA256withRSA',
    'paypal-cert-url': 'https://api.sandbox.paypal.com/v1/notifications/certs/CERT-123',
    'paypal-transmission-id': `tx-${crypto.randomUUID()}`,
    'paypal-transmission-sig': 'valid-signature-base64',
    'paypal-transmission-time': new Date().toISOString(),
    ...overrides,
  };
}

export function buildWebhookPayload({
  id = `WH-${crypto.randomUUID()}`,
  eventType,
  resource,
}: {
  id?: string;
  eventType: string;
  resource: Record<string, unknown>;
}): { id: string; event_type: string; resource: Record<string, unknown> } {
  return {
    id,
    event_type: eventType,
    resource,
  };
}
