import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import type { Request } from 'express';
import request from 'supertest';
import { prisma, Prisma, resetDb, createUser, createProduct } from './helpers';
import app from '../src/app';
import { audit } from '../src/lib/audit';

describe('Task B4 schema, Decimal toJSON, audit, and product categoryId', () => {
  beforeEach(async () => {
    await resetDb();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('duplicate cart row violates partial unique index', async () => {
    const { user } = await createUser();
    const product = await createProduct();

    // First NULL-variant cart item succeeds
    await prisma.cartItem.create({
      data: {
        userId: user.id,
        productId: product.id,
        variantId: null,
        quantity: 1,
      },
    });

    // Duplicate (userId, productId, NULL variantId) violates partial unique index
    await expect(
      prisma.cartItem.create({
        data: {
          userId: user.id,
          productId: product.id,
          variantId: null,
          quantity: 2,
        },
      }),
    ).rejects.toThrow();

    // Non-NULL variant row coexists with NULL-variant row, but its duplicate also fails
    const variant = await prisma.productVariant.create({
      data: {
        productId: product.id,
        name: 'Black',
        stock: 5,
      },
    });

    await prisma.cartItem.create({
      data: {
        userId: user.id,
        productId: product.id,
        variantId: variant.id,
        quantity: 1,
      },
    });

    await expect(
      prisma.cartItem.create({
        data: {
          userId: user.id,
          productId: product.id,
          variantId: variant.id,
          quantity: 3,
        },
      }),
    ).rejects.toThrow();
  });

  it('rating 6 violates CHECK constraint', async () => {
    const { user } = await createUser();
    const product = await createProduct();

    await expect(
      prisma.review.create({
        data: {
          productId: product.id,
          userId: user.id,
          rating: 6,
        },
      }),
    ).rejects.toThrow(/Review_rating_check|check/i);

    await expect(
      prisma.review.create({
        data: {
          productId: product.id,
          userId: user.id,
          rating: 0,
        },
      }),
    ).rejects.toThrow(/Review_rating_check|check/i);

    const valid = await prisma.review.create({
      data: {
        productId: product.id,
        userId: user.id,
        rating: 5,
      },
    });
    expect(valid.rating).toBe(5);
  });

  it('Decimal price serialises as JSON number', async () => {
    const product = await createProduct({ price: 19.99 });
    const found = await prisma.product.findUniqueOrThrow({ where: { id: product.id } });

    expect(found.price).toBeInstanceOf(Prisma.Decimal);
    const serialized = JSON.parse(JSON.stringify({ price: found.price })) as { price: unknown };
    expect(typeof serialized.price).toBe('number');
    expect(serialized.price).toBe(19.99);

    const res = await request(app).get(`/api/products/${product.id}`);
    expect(res.status).toBe(200);
    expect(typeof res.body.data.price).toBe('number');
    expect(res.body.data.price).toBe(19.99);
  });

  it('deleting a category with products is blocked', async () => {
    const category = await prisma.category.create({
      data: { name: 'Books', slug: 'books' },
    });
    await createProduct({ categoryId: category.id });

    await expect(
      prisma.category.delete({ where: { id: category.id } }),
    ).rejects.toThrow();

    // Deleting a parent category that still has child categories is also blocked
    const parent = await prisma.category.create({
      data: { name: 'Parent Cat', slug: 'parent-cat' },
    });
    await prisma.category.create({
      data: { name: 'Child Cat', slug: 'child-cat', parentId: parent.id },
    });

    await expect(
      prisma.category.delete({ where: { id: parent.id } }),
    ).rejects.toThrow();
  });

  it('audit() writes a row (with and without tx)', async () => {
    const { user } = await createUser({ role: 'admin' });
    const mockReq = {
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
    } as unknown as Request;

    await audit(mockReq, 'create', 'product', 'prod-123', { price: 19.99 });

    const rows = await prisma.auditLog.findMany({
      where: { entity: 'product', entityId: 'prod-123' },
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      actorId: user.id,
      action: 'create',
      entity: 'product',
      entityId: 'prod-123',
      meta: { price: 19.99 },
    });

    await prisma.$transaction(async (tx) => {
      await audit(mockReq, 'update', 'order', 'ord-456', { status: 'paid' }, tx);
    });

    const txRows = await prisma.auditLog.findMany({
      where: { entity: 'order', entityId: 'ord-456' },
    });
    expect(txRows).toHaveLength(1);
    expect(txRows[0]).toMatchObject({
      actorId: user.id,
      action: 'update',
      entity: 'order',
      entityId: 'ord-456',
      meta: { status: 'paid' },
    });
  });

  it('product create/update endpoints accept categoryId and preserve category filtering', async () => {
    const { token } = await createUser({ role: 'admin' });
    const catA = await prisma.category.create({ data: { name: 'Gadgets', slug: 'gadgets' } });
    const catB = await prisma.category.create({ data: { name: 'Apparel', slug: 'apparel' } });

    const createRes = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Smart Speaker',
        description: 'Voice controlled speaker',
        price: 79.5,
        stock: 12,
        categoryId: catA.id,
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data.categoryId).toBe(catA.id);
    expect(createRes.body.data.price).toBe(79.5);
    expect(createRes.body.data.slug).toBe('smart-speaker');

    const productId = createRes.body.data.id as string;

    const updateRes = await request(app)
      .put(`/api/products/${productId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ categoryId: catB.id, price: 69.95 });

    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.categoryId).toBe(catB.id);
    expect(updateRes.body.data.price).toBe(69.95);

    const filterRes = await request(app).get('/api/products?category=apparel');
    expect(filterRes.status).toBe(200);
    expect(filterRes.body.data).toHaveLength(1);
    expect(filterRes.body.data[0].id).toBe(productId);
  });
});
