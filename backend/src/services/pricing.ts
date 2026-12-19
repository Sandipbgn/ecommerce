import type { PrismaClient } from '@prisma/client';
import { Prisma } from '../lib/prisma';
import { HttpError } from '../lib/http-error';

export interface CartItemSummary {
  id: string;
  productId: string;
  variantId: string | null;
  quantity: number;
  unitPrice: Prisma.Decimal;
  lineTotal: Prisma.Decimal;
  available: boolean;
  product: {
    id: string;
    name: string;
    imageUrl: string | null;
    slug: string;
  };
  variant: {
    id: string;
    name: string;
  } | null;
}

export interface PricedLine extends CartItemSummary {
  sku: string | null;
  variantName: string | null;
}

export interface CartView {
  items: CartItemSummary[];
  subtotal: Prisma.Decimal;
  itemCount: number;
}

export const cartItemInclude = {
  product: {
    select: {
      id: true,
      name: true,
      slug: true,
      imageUrl: true,
      price: true,
      sku: true,
      stock: true,
      isActive: true,
      category: {
        select: {
          id: true,
          isActive: true,
        },
      },
      variants: {
        where: { isActive: true },
        select: { id: true },
      },
    },
  },
  variant: {
    select: {
      id: true,
      productId: true,
      name: true,
      sku: true,
      price: true,
      stock: true,
      isActive: true,
    },
  },
} satisfies Prisma.CartItemInclude;

export type CartItemWithRelations = Prisma.CartItemGetPayload<{
  include: typeof cartItemInclude;
}>;

interface EvaluatedLine {
  line: PricedLine;
  unavailableReason: string | null;
}

function evaluateCartItem(item: CartItemWithRelations): EvaluatedLine {
  const itemName = item.variant
    ? `${item.product.name} (${item.variant.name})`
    : item.product.name;

  const hasActiveVariants = item.product.variants.length > 0;
  const variantValid =
    item.variantId === null
      ? !hasActiveVariants
      : item.variant !== null &&
        item.variant.productId === item.productId &&
        item.variant.isActive;

  const activeOk = item.product.isActive && item.product.category.isActive;
  const stock = item.variant ? item.variant.stock : item.product.stock;
  const stockOk = item.quantity >= 1 && stock >= item.quantity;

  let unavailableReason: string | null = null;
  if (!activeOk) {
    unavailableReason = `${itemName} is no longer available`;
  } else if (item.variantId === null && hasActiveVariants) {
    unavailableReason = `Variant selection is required for ${item.product.name}`;
  } else if (!variantValid) {
    unavailableReason = `${itemName} is no longer available`;
  } else if (!stockOk) {
    unavailableReason = `Insufficient stock for ${itemName}`;
  }

  const unitPrice = (item.variant?.price ?? item.product.price).toDecimalPlaces(
    2,
    Prisma.Decimal.ROUND_HALF_UP,
  );
  const lineTotal = unitPrice
    .mul(item.quantity)
    .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

  return {
    line: {
      id: item.id,
      productId: item.productId,
      variantId: item.variantId,
      quantity: item.quantity,
      unitPrice,
      lineTotal,
      available: unavailableReason === null,
      product: {
        id: item.product.id,
        name: item.product.name,
        imageUrl: item.product.imageUrl,
        slug: item.product.slug,
      },
      variant: item.variant
        ? {
            id: item.variant.id,
            name: item.variant.name,
          }
        : null,
      sku: item.variant ? (item.variant.sku ?? item.product.sku) : item.product.sku,
      variantName: item.variant?.name ?? null,
    },
    unavailableReason,
  };
}

export function toCartItemSummary(item: CartItemWithRelations): CartItemSummary {
  const { line } = evaluateCartItem(item);
  return {
    id: line.id,
    productId: line.productId,
    variantId: line.variantId,
    quantity: line.quantity,
    unitPrice: line.unitPrice,
    lineTotal: line.lineTotal,
    available: line.available,
    product: line.product,
    variant: line.variant,
  };
}

/**
 * Loads the cart view for GET /cart without throwing on unavailable items.
 */
export async function getCartView(
  db: Prisma.TransactionClient | PrismaClient,
  userId: string,
): Promise<CartView> {
  const rawItems = await db.cartItem.findMany({
    where: { userId },
    orderBy: { id: 'asc' },
    include: cartItemInclude,
  });

  const items: CartItemSummary[] = [];
  let subtotal = new Prisma.Decimal(0);
  let itemCount = 0;

  for (const raw of rawItems) {
    const summary = toCartItemSummary(raw);
    items.push(summary);
    subtotal = subtotal.add(summary.lineTotal);
    itemCount += summary.quantity;
  }

  return {
    items,
    subtotal: subtotal.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP),
    itemCount,
  };
}

/**
 * Prices all cart lines against current catalog prices and throws 409 naming
 * any inactive, missing-variant, or out-of-stock item.
 */
export async function priceCart(
  db: Prisma.TransactionClient | PrismaClient,
  userId: string,
): Promise<{ lines: PricedLine[]; subtotal: Prisma.Decimal }> {
  const rawItems = await db.cartItem.findMany({
    where: { userId },
    orderBy: { id: 'asc' },
    include: cartItemInclude,
  });

  const lines: PricedLine[] = [];
  let subtotal = new Prisma.Decimal(0);

  for (const raw of rawItems) {
    const { line, unavailableReason } = evaluateCartItem(raw);
    if (unavailableReason !== null) {
      throw new HttpError(409, unavailableReason);
    }
    lines.push(line);
    subtotal = subtotal.add(line.lineTotal);
  }

  return {
    lines,
    subtotal: subtotal.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP),
  };
}
