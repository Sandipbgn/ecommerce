import type { RequestHandler } from 'express';
import prisma, { Prisma } from '../lib/prisma';
import { HttpError } from '../lib/http-error';
import { audit } from '../lib/audit';
import { pageMeta, parsePagination } from '../lib/pagination';
import { adjustStock } from '../services/inventory';
import type {
  AdjustInventoryBody,
  ListInventoryQuery,
  ListMovementsQuery,
} from '../schemas/admin-inventory.schema';

const LOW_STOCK_THRESHOLD = 5;

interface InventoryRow {
  productId: string;
  variantId: string | null;
  name: string;
  variantName: string | null;
  sku: string | null;
  stock: number;
}

/**
 * Lists current inventory rows (active variants as separate rows; products without
 * active variants as single rows), supporting search, lowStock (<= 5), and pagination.
 */
export const listInventory: RequestHandler = async (req, res) => {
  const { page, limit, skip, take } = parsePagination(req.query);
  const { search, lowStock } = (req.valid?.query ?? {}) as ListInventoryQuery;

  const conditions: Prisma.Sql[] = [Prisma.sql`TRUE`];

  if (search && search.length > 0) {
    const pattern = `%${search}%`;
    conditions.push(
      Prisma.sql`(inv.name ILIKE ${pattern} OR inv."variantName" ILIKE ${pattern} OR inv.sku ILIKE ${pattern} OR inv."productSku" ILIKE ${pattern})`,
    );
  }

  if (lowStock) {
    conditions.push(Prisma.sql`inv.stock <= ${LOW_STOCK_THRESHOLD}`);
  }

  const whereClause = Prisma.join(conditions, ' AND ');

  const baseCte = Prisma.sql`
    WITH inv AS (
      SELECT
        p.id AS "productId",
        NULL::text AS "variantId",
        p.name AS "name",
        NULL::text AS "variantName",
        p.sku AS "sku",
        p.sku AS "productSku",
        p.stock AS "stock"
      FROM "Product" p
      WHERE p."isActive" = true
        AND NOT EXISTS (
          SELECT 1 FROM "ProductVariant" pv
          WHERE pv."productId" = p.id AND pv."isActive" = true
        )
      UNION ALL
      SELECT
        p.id AS "productId",
        pv.id AS "variantId",
        p.name AS "name",
        pv.name AS "variantName",
        pv.sku AS "sku",
        p.sku AS "productSku",
        pv.stock AS "stock"
      FROM "ProductVariant" pv
      JOIN "Product" p ON p.id = pv."productId"
      WHERE p."isActive" = true AND pv."isActive" = true
    )
  `;

  const [countRows, rows] = await Promise.all([
    prisma.$queryRaw<Array<{ total: number }>>(Prisma.sql`
      ${baseCte}
      SELECT COUNT(*)::int AS total
      FROM inv
      WHERE ${whereClause}
    `),
    prisma.$queryRaw<InventoryRow[]>(Prisma.sql`
      ${baseCte}
      SELECT
        inv."productId",
        inv."variantId",
        inv."name",
        inv."variantName",
        inv."sku",
        inv."stock"
      FROM inv
      WHERE ${whereClause}
      ORDER BY inv."stock" ASC, inv."name" ASC, inv."variantName" ASC NULLS FIRST
      LIMIT ${take} OFFSET ${skip}
    `),
  ]);

  const total = countRows[0]?.total ?? 0;

  res.status(200).json({
    message: 'Inventory fetched successfully',
    data: rows,
    meta: pageMeta(total, page, limit),
  });
};

/**
 * Adjusts stock for a product or variant via the shared inventory service and records an audit log.
 */
export const adjustInventory: RequestHandler = async (req, res) => {
  const { productId, variantId, delta, reason, note } = (req.valid?.body ??
    {}) as AdjustInventoryBody;

  const result = await prisma.$transaction(async (tx) => {
    const product = await tx.product.findUnique({
      where: { id: productId },
      select: { id: true },
    });
    if (!product) {
      throw new HttpError(404, 'Product not found');
    }

    if (variantId) {
      const variant = await tx.productVariant.findFirst({
        where: { id: variantId, productId },
        select: { id: true },
      });
      if (!variant) {
        throw new HttpError(404, 'Variant not found');
      }
    } else {
      const activeVariantCount = await tx.productVariant.count({
        where: { productId, isActive: true },
      });
      if (activeVariantCount > 0) {
        throw new HttpError(400, 'variantId is required for products with variants');
      }
    }

    await adjustStock(tx, {
      productId,
      variantId: variantId ?? null,
      delta,
      reason,
      actorId: req.user?.id,
      note,
    });

    await audit(
      req,
      'inventory.adjust',
      variantId ? 'ProductVariant' : 'Product',
      variantId ?? productId,
      { productId, variantId: variantId ?? null, delta, reason, note },
      tx,
    );

    const updated = variantId
      ? await tx.productVariant.findUniqueOrThrow({
          where: { id: variantId },
          select: { stock: true },
        })
      : await tx.product.findUniqueOrThrow({
          where: { id: productId },
          select: { stock: true },
        });

    return {
      productId,
      variantId: variantId ?? null,
      stock: updated.stock,
    };
  });

  res.status(200).json({
    message: 'Inventory adjusted successfully',
    data: result,
  });
};

/**
 * Lists stock movements with optional productId / variantId filters and pagination.
 */
export const listMovements: RequestHandler = async (req, res) => {
  const { page, limit, skip, take } = parsePagination(req.query);
  const { productId, variantId } = (req.valid?.query ?? {}) as ListMovementsQuery;

  const where: Prisma.StockMovementWhereInput = {
    ...(productId ? { productId } : {}),
    ...(variantId ? { variantId } : {}),
  };

  const [total, movements] = await Promise.all([
    prisma.stockMovement.count({ where }),
    prisma.stockMovement.findMany({
      where,
      include: {
        product: {
          select: { id: true, name: true, sku: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take,
    }),
  ]);

  res.status(200).json({
    message: 'Stock movements fetched successfully',
    data: movements,
    meta: pageMeta(total, page, limit),
  });
};
