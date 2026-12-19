import { Prisma, PrismaClient } from '@prisma/client';

// 3rd-party boundary: Decimal.js types toJSON() as string, but JSON serialization must emit numbers.
(Prisma.Decimal.prototype as unknown as { toJSON: (this: Prisma.Decimal) => number }).toJSON =
  function (this: Prisma.Decimal): number {
    return this.toNumber();
  };

export const prisma = new PrismaClient();
export { Prisma };
export default prisma;
