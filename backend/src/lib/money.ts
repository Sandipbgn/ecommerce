import { Prisma } from '@prisma/client';

/**
 * Converts a monetary amount (Prisma.Decimal or number) into integer cents
 * using half-up rounding to avoid floating-point drift.
 */
export const toCents = (d: Prisma.Decimal | number): number =>
  new Prisma.Decimal(d).mul(100).toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP).toNumber();
