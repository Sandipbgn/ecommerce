import type { OrderStatus } from '@prisma/client';
import { prisma, Prisma } from './helpers';

export async function createOrderWithItem({
  userId,
  productId,
  status,
  quantity = 1,
  unitPrice = 25,
}: {
  userId: string;
  productId: string;
  status: OrderStatus;
  quantity?: number;
  unitPrice?: number;
}) {
  const unit = new Prisma.Decimal(unitPrice);
  const lineTotal = unit.mul(quantity);

  return prisma.order.create({
    data: {
      userId,
      subtotal: lineTotal,
      discountTotal: new Prisma.Decimal(0),
      totalPrice: lineTotal,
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
        create: {
          productId,
          name: 'Test Product',
          unitPrice: unit,
          quantity,
          lineTotal,
        },
      },
    },
    include: { items: true },
  });
}
