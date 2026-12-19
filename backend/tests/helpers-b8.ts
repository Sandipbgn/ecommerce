import crypto from 'node:crypto';
import type { Address, Coupon, CouponType, Order, OrderStatus } from '@prisma/client';
import { prisma, Prisma, resetDb, createUser, createProduct } from './helpers';

export { prisma, Prisma, resetDb, createUser, createProduct };

export interface CreateCouponOverrides {
  code?: string;
  type?: CouponType;
  value?: number | string | Prisma.Decimal;
  minSubtotal?: number | string | Prisma.Decimal | null;
  maxDiscount?: number | string | Prisma.Decimal | null;
  startsAt?: Date | null;
  expiresAt?: Date | null;
  usageLimit?: number | null;
  perUserLimit?: number | null;
  usedCount?: number;
  isActive?: boolean;
}

export async function createCoupon(overrides: CreateCouponOverrides = {}): Promise<Coupon> {
  const suffix = crypto.randomUUID().slice(0, 8).toUpperCase();
  return prisma.coupon.create({
    data: {
      code: (overrides.code ?? `CODE${suffix}`).trim().toUpperCase(),
      type: overrides.type ?? 'percent',
      value: new Prisma.Decimal(overrides.value ?? '10.00'),
      minSubtotal:
        overrides.minSubtotal === undefined || overrides.minSubtotal === null
          ? null
          : new Prisma.Decimal(overrides.minSubtotal),
      maxDiscount:
        overrides.maxDiscount === undefined || overrides.maxDiscount === null
          ? null
          : new Prisma.Decimal(overrides.maxDiscount),
      startsAt: overrides.startsAt ?? null,
      expiresAt: overrides.expiresAt ?? null,
      usageLimit: overrides.usageLimit ?? null,
      perUserLimit: overrides.perUserLimit ?? null,
      usedCount: overrides.usedCount ?? 0,
      isActive: overrides.isActive ?? true,
    },
  });
}

export async function createAddress(
  userId: string,
  overrides: Partial<{
    fullName: string;
    phone: string;
    line1: string;
    line2: string | null;
    city: string;
    state: string;
    postalCode: string;
    country: string;
    isDefault: boolean;
  }> = {},
): Promise<Address> {
  return prisma.address.create({
    data: {
      userId,
      fullName: overrides.fullName ?? 'Test Recipient',
      phone: overrides.phone ?? '+1-555-0199',
      line1: overrides.line1 ?? '100 Test Blvd',
      line2: overrides.line2 ?? null,
      city: overrides.city ?? 'Austin',
      state: overrides.state ?? 'TX',
      postalCode: overrides.postalCode ?? '78701',
      country: overrides.country ?? 'US',
      isDefault: overrides.isDefault ?? true,
    },
  });
}

export async function createOrderDirect(
  userId: string,
  overrides: Partial<{
    subtotal: number | string | Prisma.Decimal;
    discountTotal: number | string | Prisma.Decimal;
    totalPrice: number | string | Prisma.Decimal;
    couponCode: string | null;
    status: OrderStatus;
  }> = {},
): Promise<Order> {
  const subtotal = new Prisma.Decimal(overrides.subtotal ?? '100.00');
  const discountTotal = new Prisma.Decimal(overrides.discountTotal ?? '0.00');
  const totalPrice =
    overrides.totalPrice !== undefined
      ? new Prisma.Decimal(overrides.totalPrice)
      : subtotal.sub(discountTotal);

  return prisma.order.create({
    data: {
      userId,
      subtotal,
      discountTotal,
      totalPrice,
      couponCode: overrides.couponCode ?? null,
      shippingAddress: {
        fullName: 'Test User',
        phone: '+1-555-0100',
        line1: '100 Test St',
        city: 'Austin',
        state: 'TX',
        postalCode: '78701',
        country: 'US',
      },
      status: overrides.status ?? 'pending',
    },
  });
}

export async function addToCartDirect(
  userId: string,
  productId: string,
  quantity = 1,
  variantId: string | null = null,
) {
  return prisma.cartItem.create({
    data: {
      userId,
      productId,
      variantId,
      quantity,
    },
  });
}
