import crypto from 'node:crypto';
import type { Address, Category, ProductVariant } from '@prisma/client';
import { prisma, Prisma, resetDb, createUser, createProduct } from './helpers';

export { prisma, Prisma, resetDb, createUser, createProduct };

export async function createCategory(
  overrides: {
    name?: string;
    slug?: string;
    parentId?: string | null;
    isActive?: boolean;
  } = {},
): Promise<Category> {
  const suffix = crypto.randomUUID().slice(0, 8);
  const name = overrides.name ?? `Category ${suffix}`;
  const slug = overrides.slug ?? `category-${suffix}`;
  return prisma.category.create({
    data: {
      name,
      slug,
      parentId: overrides.parentId ?? null,
      ...(overrides.isActive !== undefined ? { isActive: overrides.isActive } : {}),
    },
  });
}

export async function createVariant(
  productId: string,
  overrides: {
    name?: string;
    sku?: string | null;
    price?: number | string | Prisma.Decimal | null;
    stock?: number;
    attributes?: Prisma.InputJsonValue;
    isActive?: boolean;
  } = {},
): Promise<ProductVariant> {
  const suffix = crypto.randomUUID().slice(0, 8);
  return prisma.productVariant.create({
    data: {
      productId,
      name: overrides.name ?? `Variant ${suffix}`,
      sku: overrides.sku !== undefined ? overrides.sku : `SKU-V-${suffix}`,
      price:
        overrides.price === undefined
          ? null
          : overrides.price === null
            ? null
            : new Prisma.Decimal(overrides.price),
      stock: overrides.stock ?? 5,
      attributes: overrides.attributes ?? { size: 'M' },
      ...(overrides.isActive !== undefined ? { isActive: overrides.isActive } : {}),
    },
  });
}

export async function createAddress(
  userId: string,
  overrides: {
    fullName?: string;
    phone?: string;
    line1?: string;
    line2?: string | null;
    city?: string;
    state?: string;
    postalCode?: string;
    country?: string;
    isDefault?: boolean;
  } = {},
): Promise<Address> {
  return prisma.address.create({
    data: {
      userId,
      fullName: overrides.fullName ?? 'John Doe',
      phone: overrides.phone ?? '+1-555-0101',
      line1: overrides.line1 ?? '123 Main St',
      line2: overrides.line2 ?? null,
      city: overrides.city ?? 'Austin',
      state: overrides.state ?? 'TX',
      postalCode: overrides.postalCode ?? '78701',
      country: overrides.country ?? 'US',
      isDefault: overrides.isDefault ?? true,
    },
  });
}
