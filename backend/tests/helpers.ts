import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import type { Product, Role } from '@prisma/client';
import { applyTestEnv } from './setup';

applyTestEnv();

import prisma, { Prisma } from '../src/lib/prisma';
import generateToken from '../src/lib/jwt';

export interface TestUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  createdAt: Date;
}

export async function resetDb(): Promise<void> {
  const tables = await prisma.$queryRawUnsafe<Array<{ tablename: string }>>(`
    SELECT tablename
    FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'
  `);

  if (tables.length === 0) return;

  const quoted = tables.map((t) => `"public"."${t.tablename}"`).join(', ');
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${quoted} RESTART IDENTITY CASCADE;`);
}

export async function createUser({
  role = 'user',
  name,
  email,
  password = 'password123',
}: {
  role?: Role;
  name?: string;
  email?: string;
  password?: string;
} = {}): Promise<{ user: TestUser; token: string }> {
  const suffix = crypto.randomUUID().slice(0, 8);
  const hashedPassword = await bcrypt.hash(password, 10);

  const user = await prisma.user.create({
    data: {
      name: name || `Test User ${suffix}`,
      email: email || `user-${suffix}@example.com`,
      password: hashedPassword,
      role,
    },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      createdAt: true,
    },
  });

  const token = generateToken(user.id);
  return { user, token };
}

export async function createProduct(
  overrides: {
    name?: string;
    slug?: string;
    description?: string;
    price?: number | string | Prisma.Decimal;
    stock?: number;
    category?: string;
    categoryId?: string;
    imageUrl?: string | null;
    isActive?: boolean;
  } = {},
): Promise<Product> {
  const suffix = crypto.randomUUID().slice(0, 8);
  const name = overrides.name ?? `Test Product ${suffix}`;
  const slugBase =
    (overrides.slug ?? name)
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'product';
  const slug = overrides.slug ?? `${slugBase}-${suffix}`;

  let categoryId = overrides.categoryId;
  if (!categoryId) {
    const categoryName = overrides.category ?? 'Electronics';
    const catSlugBase =
      categoryName
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'category';

    const existing = await prisma.category.findUnique({
      where: { name: categoryName },
    });
    if (existing) {
      categoryId = existing.id;
    } else {
      try {
        const created = await prisma.category.create({
          data: {
            name: categoryName,
            slug: `${catSlugBase}-${suffix}`,
          },
        });
        categoryId = created.id;
      } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
          const raced = await prisma.category.findUniqueOrThrow({
            where: { name: categoryName },
          });
          categoryId = raced.id;
        } else {
          throw err;
        }
      }
    }
  }

  return prisma.product.create({
    data: {
      name,
      slug,
      description: overrides.description ?? 'Test product description',
      price: new Prisma.Decimal(overrides.price ?? 29.99),
      stock: overrides.stock ?? 10,
      categoryId,
      imageUrl: overrides.imageUrl ?? null,
      ...(overrides.isActive !== undefined ? { isActive: overrides.isActive } : {}),
    },
  });
}

export { prisma, Prisma };
