import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import {
  prisma,
  Prisma,
  resetDb,
  createUser,
  createProduct,
  createVariant,
  createCategory,
} from './helpers-b7';
import { adjustStock } from '../src/services/inventory';
import { priceCart } from '../src/services/pricing';
import { HttpError } from '../src/lib/http-error';

describe('Task B7 inventory & pricing services', () => {
  beforeEach(async () => {
    await resetDb();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('adjustStock updates product stock and writes StockMovement row', async () => {
    const { user } = await createUser({ role: 'admin' });
    const product = await createProduct({ stock: 10 });

    await prisma.$transaction(async (tx) => {
      await adjustStock(tx, {
        productId: product.id,
        delta: -3,
        reason: 'order',
        refId: 'order-1',
        actorId: user.id,
        note: 'Order deduction',
      });
      await adjustStock(tx, {
        productId: product.id,
        delta: 5,
        reason: 'restock',
        actorId: user.id,
      });
    });

    const updated = await prisma.product.findUniqueOrThrow({ where: { id: product.id } });
    expect(updated.stock).toBe(12);

    const movements = await prisma.stockMovement.findMany({
      where: { productId: product.id },
      orderBy: { createdAt: 'asc' },
    });
    expect(movements).toHaveLength(2);
    expect(movements[0]).toMatchObject({
      productId: product.id,
      variantId: null,
      delta: -3,
      reason: 'order',
      refId: 'order-1',
      actorId: user.id,
      note: 'Order deduction',
    });
    expect(movements[1]).toMatchObject({
      productId: product.id,
      variantId: null,
      delta: 5,
      reason: 'restock',
      actorId: user.id,
    });
  });

  it('adjustStock updates variant stock and writes StockMovement with variantId', async () => {
    const product = await createProduct({ stock: 0 });
    const variant = await createVariant(product.id, { name: 'Blue / L', stock: 4 });

    await prisma.$transaction(async (tx) => {
      await adjustStock(tx, {
        productId: product.id,
        variantId: variant.id,
        delta: -2,
        reason: 'order',
        refId: 'order-v-1',
      });
    });

    const updatedVariant = await prisma.productVariant.findUniqueOrThrow({
      where: { id: variant.id },
    });
    expect(updatedVariant.stock).toBe(2);

    const movements = await prisma.stockMovement.findMany({
      where: { productId: product.id, variantId: variant.id },
    });
    expect(movements).toHaveLength(1);
    expect(movements[0]).toMatchObject({
      productId: product.id,
      variantId: variant.id,
      delta: -2,
      reason: 'order',
      refId: 'order-v-1',
    });
  });

  it('adjustStock with delta making stock negative → 409 and no movement row', async () => {
    const product = await createProduct({ name: 'Limited Gadget', stock: 2 });
    const variant = await createVariant(product.id, { name: 'Red', stock: 1 });

    await expect(
      prisma.$transaction((tx) =>
        adjustStock(tx, {
          productId: product.id,
          delta: -3,
          reason: 'order',
        }),
      ),
    ).rejects.toMatchObject({
      status: 409,
      message: expect.stringContaining('Limited Gadget'),
    });

    await expect(
      prisma.$transaction((tx) =>
        adjustStock(tx, {
          productId: product.id,
          variantId: variant.id,
          delta: -2,
          reason: 'adjustment',
        }),
      ),
    ).rejects.toMatchObject({
      status: 409,
      message: expect.stringContaining('Limited Gadget'),
    });

    const dbProduct = await prisma.product.findUniqueOrThrow({ where: { id: product.id } });
    const dbVariant = await prisma.productVariant.findUniqueOrThrow({ where: { id: variant.id } });
    expect(dbProduct.stock).toBe(2);
    expect(dbVariant.stock).toBe(1);

    const movements = await prisma.stockMovement.findMany({ where: { productId: product.id } });
    expect(movements).toHaveLength(0);
  });

  it('adjustStock rejects delta 0 and mismatched variantId', async () => {
    const productA = await createProduct({ stock: 5 });
    const productB = await createProduct({ stock: 5 });
    const variantB = await createVariant(productB.id, { stock: 5 });

    await expect(
      prisma.$transaction((tx) =>
        adjustStock(tx, {
          productId: productA.id,
          delta: 0,
          reason: 'adjustment',
        }),
      ),
    ).rejects.toBeInstanceOf(HttpError);

    await expect(
      prisma.$transaction((tx) =>
        adjustStock(tx, {
          productId: productA.id,
          variantId: variantB.id,
          delta: -1,
          reason: 'order',
        }),
      ),
    ).rejects.toMatchObject({ status: 404 });
  });

  it('priceCart uses variant price override and throws 409 naming unavailable items', async () => {
    const { user } = await createUser();
    const activeCat = await createCategory({ isActive: true });
    const inactiveCat = await createCategory({ isActive: false });

    const productWithVariants = await createProduct({
      name: 'Sneakers',
      price: 100,
      stock: 0,
      categoryId: activeCat.id,
    });
    const variantOverride = await createVariant(productWithVariants.id, {
      name: 'Size 10',
      price: 120.5,
      stock: 5,
    });
    const variantFallback = await createVariant(productWithVariants.id, {
      name: 'Size 9',
      price: null,
      stock: 5,
    });

    await prisma.cartItem.create({
      data: {
        userId: user.id,
        productId: productWithVariants.id,
        variantId: variantOverride.id,
        quantity: 2,
      },
    });
    await prisma.cartItem.create({
      data: {
        userId: user.id,
        productId: productWithVariants.id,
        variantId: variantFallback.id,
        quantity: 1,
      },
    });

    const priced = await priceCart(prisma, user.id);
    expect(priced.subtotal.equals(new Prisma.Decimal('341.00'))).toBe(true);
    expect(priced.lines).toHaveLength(2);

    // Deactivating the category triggers 409 naming the product
    await prisma.product.update({
      where: { id: productWithVariants.id },
      data: { categoryId: inactiveCat.id },
    });
    await expect(priceCart(prisma, user.id)).rejects.toMatchObject({
      status: 409,
      message: expect.stringContaining('Sneakers'),
    });

    // Reactivate category, deactivate variant -> 409 naming product
    await prisma.product.update({
      where: { id: productWithVariants.id },
      data: { categoryId: activeCat.id },
    });
    await prisma.productVariant.update({
      where: { id: variantOverride.id },
      data: { isActive: false },
    });
    await expect(priceCart(prisma, user.id)).rejects.toMatchObject({
      status: 409,
      message: expect.stringContaining('Sneakers'),
    });
  });
});
