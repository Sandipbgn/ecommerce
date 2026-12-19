import type { StockReason } from '@prisma/client';
import { Prisma } from '../lib/prisma';
import { HttpError } from '../lib/http-error';

export interface AdjustStockInput {
  productId: string;
  variantId?: string | null;
  delta: number;
  reason: StockReason;
  refId?: string;
  actorId?: string;
  note?: string;
}

/**
 * Atomically adjusts product or variant stock using conditional updates (WHERE stock >= -delta)
 * and records a StockMovement audit row within the provided transaction.
 */
export async function adjustStock(
  tx: Prisma.TransactionClient,
  p: AdjustStockInput,
): Promise<void> {
  if (!Number.isInteger(p.delta) || p.delta === 0) {
    throw new HttpError(400, 'Stock delta must be a non-zero integer');
  }

  if (p.variantId !== undefined && p.variantId !== null) {
    const variant = await tx.productVariant.findUnique({
      where: { id: p.variantId },
      select: {
        id: true,
        productId: true,
        name: true,
        product: { select: { name: true } },
      },
    });

    if (!variant || variant.productId !== p.productId) {
      throw new HttpError(404, 'Product variant not found');
    }

    if (p.delta < 0) {
      const updated = await tx.productVariant.updateMany({
        where: { id: p.variantId, stock: { gte: -p.delta } },
        data: { stock: { increment: p.delta } },
      });
      if (updated.count === 0) {
        throw new HttpError(
          409,
          `Insufficient stock for ${variant.product.name} (${variant.name})`,
        );
      }
    } else {
      await tx.productVariant.update({
        where: { id: p.variantId },
        data: { stock: { increment: p.delta } },
      });
    }
  } else {
    const product = await tx.product.findUnique({
      where: { id: p.productId },
      select: { id: true, name: true },
    });

    if (!product) {
      throw new HttpError(404, 'Product not found');
    }

    if (p.delta < 0) {
      const updated = await tx.product.updateMany({
        where: { id: p.productId, stock: { gte: -p.delta } },
        data: { stock: { increment: p.delta } },
      });
      if (updated.count === 0) {
        throw new HttpError(409, `Insufficient stock for ${product.name}`);
      }
    } else {
      await tx.product.update({
        where: { id: p.productId },
        data: { stock: { increment: p.delta } },
      });
    }
  }

  await tx.stockMovement.create({
    data: {
      productId: p.productId,
      variantId: p.variantId ?? null,
      delta: p.delta,
      reason: p.reason,
      refId: p.refId ?? null,
      actorId: p.actorId ?? null,
      note: p.note ?? null,
    },
  });
}
