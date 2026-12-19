import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import request from 'supertest';
import { prisma, resetDb, createUser, createProduct } from './helpers';
import app from '../src/app';

describe('Wishlist API', () => {
  beforeEach(async () => {
    await resetDb();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('requires authentication (401)', async () => {
    const fakeId = '11111111-1111-4111-8111-111111111111';

    expect((await request(app).get('/api/wishlist')).status).toBe(401);
    expect((await request(app).post('/api/wishlist').send({ productId: fakeId })).status).toBe(401);
    expect((await request(app).delete(`/api/wishlist/${fakeId}`)).status).toBe(401);
  });

  it('wishlist add twice -> one row, 200', async () => {
    const { user, token } = await createUser();
    const product = await createProduct({ name: 'Wishlist Watch', price: 99.5 });

    const first = await request(app)
      .post('/api/wishlist')
      .set('Authorization', `Bearer ${token}`)
      .send({ productId: product.id });

    expect(first.status).toBe(200);
    expect(first.body.data).toMatchObject({
      productId: product.id,
    });
    expect(first.body.data.product).toMatchObject({
      id: product.id,
      name: 'Wishlist Watch',
      price: 99.5,
    });

    const second = await request(app)
      .post('/api/wishlist')
      .set('Authorization', `Bearer ${token}`)
      .send({ productId: product.id });

    expect(second.status).toBe(200);
    expect(second.body.data.id).toBe(first.body.data.id);

    const rows = await prisma.wishlistItem.findMany({
      where: { userId: user.id, productId: product.id },
    });
    expect(rows).toHaveLength(1);

    const listRes = await request(app)
      .get('/api/wishlist')
      .set('Authorization', `Bearer ${token}`);

    expect(listRes.status).toBe(200);
    expect(listRes.body.data).toHaveLength(1);
    expect(listRes.body.data[0]).toMatchObject({
      id: first.body.data.id,
      productId: product.id,
      product: {
        id: product.id,
        name: 'Wishlist Watch',
      },
    });
    expect(typeof listRes.body.data[0].createdAt).toBe('string');
  });

  it('wishlist remove removes existing and wishlist remove missing -> 200', async () => {
    const { user, token } = await createUser();
    const product = await createProduct();
    const missingId = '22222222-2222-4222-8222-222222222222';

    await request(app)
      .post('/api/wishlist')
      .set('Authorization', `Bearer ${token}`)
      .send({ productId: product.id });

    const removeExisting = await request(app)
      .delete(`/api/wishlist/${product.id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(removeExisting.status).toBe(200);

    const remaining = await prisma.wishlistItem.findMany({ where: { userId: user.id } });
    expect(remaining).toHaveLength(0);

    const removeMissing = await request(app)
      .delete(`/api/wishlist/${missingId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(removeMissing.status).toBe(200);
  });

  it('returns 404 when adding unknown or inactive product, and 400 on invalid id', async () => {
    const { token } = await createUser();
    const missingProductId = '33333333-3333-4333-8333-333333333333';
    const inactiveProduct = await createProduct({ isActive: false });

    const notFound = await request(app)
      .post('/api/wishlist')
      .set('Authorization', `Bearer ${token}`)
      .send({ productId: missingProductId });
    expect(notFound.status).toBe(404);

    const inactiveRes = await request(app)
      .post('/api/wishlist')
      .set('Authorization', `Bearer ${token}`)
      .send({ productId: inactiveProduct.id });
    expect(inactiveRes.status).toBe(404);

    const badId = await request(app)
      .post('/api/wishlist')
      .set('Authorization', `Bearer ${token}`)
      .send({ productId: 'not-a-uuid' });
    expect(badId.status).toBe(400);
  });
});
