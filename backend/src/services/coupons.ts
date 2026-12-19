import type { Coupon, CouponType, PrismaClient } from '@prisma/client';
import prisma, { Prisma } from '../lib/prisma';
import { HttpError } from '../lib/http-error';
import { pageMeta } from '../lib/pagination';

export type CouponDb = PrismaClient | Prisma.TransactionClient;

const MAX_DECIMAL_VALUE = new Prisma.Decimal('99999999.99');

function toMoneyDecimal(val: number | string | Prisma.Decimal): Prisma.Decimal {
  return new Prisma.Decimal(val).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
}

function isUniqueConstraintError(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';
}

function assertCouponInvariants(
  type: CouponType,
  value: Prisma.Decimal,
  startsAt: Date | null,
  expiresAt: Date | null,
): void {
  if (value.lte(0) || value.gt(MAX_DECIMAL_VALUE)) {
    throw new HttpError(400, 'Coupon value must be greater than 0');
  }
  if (type === 'percent' && value.gt(100)) {
    throw new HttpError(400, 'Percentage discount cannot exceed 100');
  }
  if (startsAt && expiresAt && expiresAt <= startsAt) {
    throw new HttpError(400, 'Expiration date must be after start date');
  }
}

/**
 * Computes the monetary discount for a coupon against a given subtotal,
 * rounded to 2 decimal places using half-up rounding and clamped to [0, subtotal].
 */
export function computeDiscount(
  c: Pick<Coupon, 'type' | 'value' | 'maxDiscount'>,
  subtotal: Prisma.Decimal,
): Prisma.Decimal {
  if (subtotal.lte(0)) {
    return new Prisma.Decimal('0.00');
  }

  let discount: Prisma.Decimal;
  if (c.type === 'percent') {
    discount = subtotal.mul(c.value).div(100);
    if (c.maxDiscount !== null && discount.gt(c.maxDiscount)) {
      discount = new Prisma.Decimal(c.maxDiscount);
    }
  } else {
    discount = new Prisma.Decimal(c.value);
  }

  if (discount.gt(subtotal)) {
    discount = new Prisma.Decimal(subtotal);
  }
  if (discount.lt(0)) {
    discount = new Prisma.Decimal(0);
  }

  return discount.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
}

/**
 * Validates a coupon code for a user and subtotal, returning the coupon and computed discount
 * or throwing HttpError(400, reason) with a distinct message for each failure condition.
 */
export async function validateCoupon(
  db: CouponDb,
  code: string,
  userId: string,
  subtotal: Prisma.Decimal,
): Promise<{ coupon: Coupon; discount: Prisma.Decimal }> {
  const trimmed = code.trim();
  if (!trimmed) {
    throw new HttpError(400, 'Coupon code is required');
  }

  const coupon = await db.coupon.findFirst({
    where: {
      code: {
        equals: trimmed,
        mode: 'insensitive',
      },
    },
  });

  if (!coupon) {
    throw new HttpError(400, 'Coupon not found');
  }
  if (!coupon.isActive) {
    throw new HttpError(400, 'Coupon is inactive');
  }

  const now = new Date();
  if (coupon.startsAt && now < coupon.startsAt) {
    throw new HttpError(400, 'Coupon is not active yet');
  }
  if (coupon.expiresAt && now > coupon.expiresAt) {
    throw new HttpError(400, 'Coupon has expired');
  }
  if (coupon.minSubtotal !== null && subtotal.lt(coupon.minSubtotal)) {
    throw new HttpError(
      400,
      `Minimum order subtotal of ${coupon.minSubtotal.toFixed(2)} is required for this coupon`,
    );
  }
  if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) {
    throw new HttpError(400, 'Coupon usage limit reached');
  }

  if (coupon.perUserLimit !== null) {
    const userRedemptions = await db.couponRedemption.count({
      where: {
        couponId: coupon.id,
        userId,
      },
    });
    if (userRedemptions >= coupon.perUserLimit) {
      throw new HttpError(400, 'Per-user coupon usage limit reached');
    }
  }

  const discount = computeDiscount(coupon, subtotal);
  return { coupon, discount };
}

/**
 * Atomically redeems a coupon inside an order transaction, enforcing usageLimit and perUserLimit
 * under concurrent execution.
 */
export async function redeemCoupon(
  tx: Prisma.TransactionClient,
  p: { code: string; userId: string; subtotal: Prisma.Decimal; orderId: string },
): Promise<{ couponId: string; discount: Prisma.Decimal; code: string }> {
  const { coupon, discount } = await validateCoupon(tx, p.code, p.userId, p.subtotal);

  // Acquires row lock on Coupon and guards usageLimit atomically under READ COMMITTED.
  const updated = await tx.coupon.updateMany({
    where: {
      id: coupon.id,
      isActive: true,
      ...(coupon.usageLimit !== null ? { usedCount: { lt: coupon.usageLimit } } : {}),
    },
    data: {
      usedCount: { increment: 1 },
    },
  });

  if (updated.count === 0) {
    throw new HttpError(409, 'Coupon limit reached');
  }

  // Re-check perUserLimit after acquiring the Coupon row lock so same-user races serialize cleanly.
  if (coupon.perUserLimit !== null) {
    const redemptionsCount = await tx.couponRedemption.count({
      where: {
        couponId: coupon.id,
        userId: p.userId,
      },
    });
    if (redemptionsCount >= coupon.perUserLimit) {
      throw new HttpError(409, 'Coupon per-user limit reached');
    }
  }

  await tx.couponRedemption.create({
    data: {
      couponId: coupon.id,
      userId: p.userId,
      orderId: p.orderId,
      amount: discount,
    },
  });

  return {
    couponId: coupon.id,
    discount,
    code: coupon.code,
  };
}

/**
 * Releases a coupon redemption when a pending order is cancelled, decrementing usedCount once.
 */
export async function releaseCoupon(
  tx: Prisma.TransactionClient,
  orderId: string,
): Promise<void> {
  const redemption = await tx.couponRedemption.findUnique({
    where: { orderId },
    select: { id: true, couponId: true },
  });

  if (!redemption) {
    return;
  }

  const deleted = await tx.couponRedemption.deleteMany({
    where: { id: redemption.id },
  });

  if (deleted.count > 0) {
    await tx.coupon.updateMany({
      where: {
        id: redemption.couponId,
        usedCount: { gt: 0 },
      },
      data: {
        usedCount: { decrement: 1 },
      },
    });
  }
}

export interface ListCouponsParams {
  skip: number;
  take: number;
  page: number;
  limit: number;
  search?: string;
  isActive?: boolean;
}

export async function listAdminCoupons(params: ListCouponsParams) {
  const where: Prisma.CouponWhereInput = {
    ...(params.search
      ? { code: { contains: params.search, mode: 'insensitive' } }
      : {}),
    ...(params.isActive !== undefined ? { isActive: params.isActive } : {}),
  };

  const [total, coupons] = await Promise.all([
    prisma.coupon.count({ where }),
    prisma.coupon.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: params.skip,
      take: params.take,
    }),
  ]);

  return {
    coupons,
    meta: pageMeta(total, params.page, params.limit),
  };
}

export interface CreateCouponServiceInput {
  code: string;
  type: CouponType;
  value: number;
  minSubtotal?: number | null;
  maxDiscount?: number | null;
  startsAt?: Date | null;
  expiresAt?: Date | null;
  usageLimit?: number | null;
  perUserLimit?: number | null;
  isActive?: boolean;
}

export async function createAdminCoupon(
  tx: Prisma.TransactionClient,
  input: CreateCouponServiceInput,
): Promise<Coupon> {
  const code = input.code.trim().toUpperCase();
  const value = toMoneyDecimal(input.value);
  const startsAt = input.startsAt ?? null;
  const expiresAt = input.expiresAt ?? null;

  assertCouponInvariants(input.type, value, startsAt, expiresAt);

  const existing = await tx.coupon.findFirst({
    where: { code: { equals: code, mode: 'insensitive' } },
  });
  if (existing) {
    throw new HttpError(409, 'Coupon code already exists');
  }

  try {
    return await tx.coupon.create({
      data: {
        code,
        type: input.type,
        value,
        minSubtotal:
          input.minSubtotal === undefined || input.minSubtotal === null
            ? null
            : toMoneyDecimal(input.minSubtotal),
        maxDiscount:
          input.maxDiscount === undefined || input.maxDiscount === null
            ? null
            : toMoneyDecimal(input.maxDiscount),
        startsAt,
        expiresAt,
        usageLimit: input.usageLimit ?? null,
        perUserLimit: input.perUserLimit ?? null,
        isActive: input.isActive ?? true,
      },
    });
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      throw new HttpError(409, 'Coupon code already exists');
    }
    throw err;
  }
}

export interface UpdateCouponServiceInput {
  code?: string;
  type?: CouponType;
  value?: number;
  minSubtotal?: number | null;
  maxDiscount?: number | null;
  startsAt?: Date | null;
  expiresAt?: Date | null;
  usageLimit?: number | null;
  perUserLimit?: number | null;
  isActive?: boolean;
}

export async function updateAdminCoupon(
  tx: Prisma.TransactionClient,
  id: string,
  input: UpdateCouponServiceInput,
): Promise<Coupon> {
  const existing = await tx.coupon.findUnique({ where: { id } });
  if (!existing) {
    throw new HttpError(404, 'Coupon not found');
  }

  const nextCode = input.code !== undefined ? input.code.trim().toUpperCase() : existing.code;
  const nextType = input.type ?? existing.type;
  const nextValue = input.value !== undefined ? toMoneyDecimal(input.value) : existing.value;
  const nextStartsAt = input.startsAt !== undefined ? input.startsAt : existing.startsAt;
  const nextExpiresAt = input.expiresAt !== undefined ? input.expiresAt : existing.expiresAt;

  assertCouponInvariants(nextType, nextValue, nextStartsAt, nextExpiresAt);

  if (nextCode.toUpperCase() !== existing.code.toUpperCase()) {
    const duplicate = await tx.coupon.findFirst({
      where: {
        code: { equals: nextCode, mode: 'insensitive' },
        id: { not: id },
      },
    });
    if (duplicate) {
      throw new HttpError(409, 'Coupon code already exists');
    }
  }

  const updateData: Prisma.CouponUpdateInput = {
    ...(input.code !== undefined ? { code: nextCode } : {}),
    ...(input.type !== undefined ? { type: input.type } : {}),
    ...(input.value !== undefined ? { value: nextValue } : {}),
    ...(input.minSubtotal !== undefined
      ? {
          minSubtotal:
            input.minSubtotal === null ? null : toMoneyDecimal(input.minSubtotal),
        }
      : {}),
    ...(input.maxDiscount !== undefined
      ? {
          maxDiscount:
            input.maxDiscount === null ? null : toMoneyDecimal(input.maxDiscount),
        }
      : {}),
    ...(input.startsAt !== undefined ? { startsAt: input.startsAt } : {}),
    ...(input.expiresAt !== undefined ? { expiresAt: input.expiresAt } : {}),
    ...(input.usageLimit !== undefined ? { usageLimit: input.usageLimit } : {}),
    ...(input.perUserLimit !== undefined ? { perUserLimit: input.perUserLimit } : {}),
    ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
  };

  if (Object.keys(updateData).length === 0) {
    return existing;
  }

  try {
    return await tx.coupon.update({
      where: { id },
      data: updateData,
    });
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      throw new HttpError(409, 'Coupon code already exists');
    }
    throw err;
  }
}

export async function deactivateAdminCoupon(
  tx: Prisma.TransactionClient,
  id: string,
): Promise<Coupon> {
  const existing = await tx.coupon.findUnique({ where: { id } });
  if (!existing) {
    throw new HttpError(404, 'Coupon not found');
  }

  return tx.coupon.update({
    where: { id },
    data: { isActive: false },
  });
}
