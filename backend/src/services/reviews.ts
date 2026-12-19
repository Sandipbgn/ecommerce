import { Prisma } from '../lib/prisma';

/**
 * Recomputes ratingAvg (rounded to 2 decimal places half-up) and ratingCount
 * for a product from its visible reviews within the given transaction.
 */
export async function recomputeRating(
  tx: Prisma.TransactionClient,
  productId: string,
): Promise<void> {
  const agg = await tx.review.aggregate({
    where: { productId, status: 'visible' },
    _sum: { rating: true },
    _count: { _all: true },
  });

  const ratingCount = agg._count._all;
  const sumRating = agg._sum.rating ?? 0;
  const ratingAvg =
    ratingCount > 0
      ? new Prisma.Decimal(sumRating)
          .div(ratingCount)
          .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP)
      : new Prisma.Decimal(0);

  await tx.product.update({
    where: { id: productId },
    data: { ratingAvg, ratingCount },
  });
}
