import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import request from 'supertest';
import { prisma, resetDb, createUser, createProduct } from './helpers';
import { createOrderWithItem } from './helpers-b10';
import app from '../src/app';

describe('Reviews & Admin Review Moderation API', () => {
  beforeEach(async () => {
    await resetDb();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('review requires a purchased item in paid/shipped/delivered order (403 otherwise; pending order does not count)', async () => {
    const product = await createProduct();
    const noOrderUser = await createUser();
    const pendingUser = await createUser();
    const cancelledUser = await createUser();
    const paidUser = await createUser();
    const shippedUser = await createUser();
    const deliveredUser = await createUser();

    await createOrderWithItem({ userId: pendingUser.user.id, productId: product.id, status: 'pending' });
    await createOrderWithItem({ userId: cancelledUser.user.id, productId: product.id, status: 'cancelled' });
    await createOrderWithItem({ userId: paidUser.user.id, productId: product.id, status: 'paid' });
    await createOrderWithItem({ userId: shippedUser.user.id, productId: product.id, status: 'shipped' });
    await createOrderWithItem({ userId: deliveredUser.user.id, productId: product.id, status: 'delivered' });

    const rNoOrder = await request(app)
      .post(`/api/products/${product.id}/reviews`)
      .set('Authorization', `Bearer ${noOrderUser.token}`)
      .send({ rating: 5, title: 'Great', body: 'Nice' });
    expect(rNoOrder.status).toBe(403);

    const rPending = await request(app)
      .post(`/api/products/${product.id}/reviews`)
      .set('Authorization', `Bearer ${pendingUser.token}`)
      .send({ rating: 5 });
    expect(rPending.status).toBe(403);

    const rCancelled = await request(app)
      .post(`/api/products/${product.id}/reviews`)
      .set('Authorization', `Bearer ${cancelledUser.token}`)
      .send({ rating: 5 });
    expect(rCancelled.status).toBe(403);

    const rPaid = await request(app)
      .post(`/api/products/${product.id}/reviews`)
      .set('Authorization', `Bearer ${paidUser.token}`)
      .send({ rating: 5, title: 'Paid review' });
    expect(rPaid.status).toBe(201);

    const rShipped = await request(app)
      .post(`/api/products/${product.id}/reviews`)
      .set('Authorization', `Bearer ${shippedUser.token}`)
      .send({ rating: 4, title: 'Shipped review' });
    expect(rShipped.status).toBe(201);

    const rDelivered = await request(app)
      .post(`/api/products/${product.id}/reviews`)
      .set('Authorization', `Bearer ${deliveredUser.token}`)
      .send({ rating: 4, title: 'Delivered review' });
    expect(rDelivered.status).toBe(201);
  });

  it('second review by same user -> 409', async () => {
    const product = await createProduct();
    const buyer = await createUser();
    await createOrderWithItem({ userId: buyer.user.id, productId: product.id, status: 'delivered' });

    const first = await request(app)
      .post(`/api/products/${product.id}/reviews`)
      .set('Authorization', `Bearer ${buyer.token}`)
      .send({ rating: 5, title: 'First' });
    expect(first.status).toBe(201);

    const second = await request(app)
      .post(`/api/products/${product.id}/reviews`)
      .set('Authorization', `Bearer ${buyer.token}`)
      .send({ rating: 3, title: 'Duplicate' });
    expect(second.status).toBe(409);
  });

  it('rating 0 or 6 -> 400', async () => {
    const product = await createProduct();
    const buyer = await createUser();
    await createOrderWithItem({ userId: buyer.user.id, productId: product.id, status: 'paid' });

    const r0 = await request(app)
      .post(`/api/products/${product.id}/reviews`)
      .set('Authorization', `Bearer ${buyer.token}`)
      .send({ rating: 0 });
    expect(r0.status).toBe(400);

    const r6 = await request(app)
      .post(`/api/products/${product.id}/reviews`)
      .set('Authorization', `Bearer ${buyer.token}`)
      .send({ rating: 6 });
    expect(r6.status).toBe(400);

    const rFloat = await request(app)
      .post(`/api/products/${product.id}/reviews`)
      .set('Authorization', `Bearer ${buyer.token}`)
      .send({ rating: 4.5 });
    expect(rFloat.status).toBe(400);
  });

  it('ratingAvg/ratingCount update on create, edit, delete', async () => {
    const product = await createProduct();
    const u1 = await createUser({ name: 'Alice' });
    const u2 = await createUser({ name: 'Bob' });
    const u3 = await createUser({ name: 'Carol' });

    await createOrderWithItem({ userId: u1.user.id, productId: product.id, status: 'paid' });
    await createOrderWithItem({ userId: u2.user.id, productId: product.id, status: 'shipped' });
    await createOrderWithItem({ userId: u3.user.id, productId: product.id, status: 'delivered' });

    const c1 = await request(app)
      .post(`/api/products/${product.id}/reviews`)
      .set('Authorization', `Bearer ${u1.token}`)
      .send({ rating: 5, body: 'Awesome' });
    expect(c1.status).toBe(201);

    const c2 = await request(app)
      .post(`/api/products/${product.id}/reviews`)
      .set('Authorization', `Bearer ${u2.token}`)
      .send({ rating: 4 });
    expect(c2.status).toBe(201);

    const c3 = await request(app)
      .post(`/api/products/${product.id}/reviews`)
      .set('Authorization', `Bearer ${u3.token}`)
      .send({ rating: 4 });
    expect(c3.status).toBe(201);

    // (5 + 4 + 4) / 3 = 4.33
    let dbProd = await prisma.product.findUniqueOrThrow({ where: { id: product.id } });
    expect(dbProd.ratingCount).toBe(3);
    expect(dbProd.ratingAvg.toNumber()).toBe(4.33);

    // Edit u1's review from 5 -> 3 => (3 + 4 + 4) / 3 = 3.67
    const editRes = await request(app)
      .put(`/api/reviews/${c1.body.data.id}`)
      .set('Authorization', `Bearer ${u1.token}`)
      .send({ rating: 3, title: 'Updated' });
    expect(editRes.status).toBe(200);
    expect(editRes.body.data.rating).toBe(3);
    expect(editRes.body.data.title).toBe('Updated');

    dbProd = await prisma.product.findUniqueOrThrow({ where: { id: product.id } });
    expect(dbProd.ratingCount).toBe(3);
    expect(dbProd.ratingAvg.toNumber()).toBe(3.67);

    // Delete u2 and u3 reviews => only u1 (rating 3) remains
    await request(app)
      .delete(`/api/reviews/${c2.body.data.id}`)
      .set('Authorization', `Bearer ${u2.token}`)
      .expect(200);
    await request(app)
      .delete(`/api/reviews/${c3.body.data.id}`)
      .set('Authorization', `Bearer ${u3.token}`)
      .expect(200);

    dbProd = await prisma.product.findUniqueOrThrow({ where: { id: product.id } });
    expect(dbProd.ratingCount).toBe(1);
    expect(dbProd.ratingAvg.toNumber()).toBe(3);

    // Delete last review => ratingCount 0, ratingAvg 0
    await request(app)
      .delete(`/api/reviews/${c1.body.data.id}`)
      .set('Authorization', `Bearer ${u1.token}`)
      .expect(200);

    dbProd = await prisma.product.findUniqueOrThrow({ where: { id: product.id } });
    expect(dbProd.ratingCount).toBe(0);
    expect(dbProd.ratingAvg.toNumber()).toBe(0);
  });

  it('admin hide excludes review from public list and from the average; public list never shows hidden', async () => {
    const product = await createProduct();
    const adminUser = await createUser({ role: 'admin', name: 'Admin' });
    const u1 = await createUser({ name: 'Visible Reviewer' });
    const u2 = await createUser({ name: 'Hidden Reviewer' });

    await createOrderWithItem({ userId: u1.user.id, productId: product.id, status: 'delivered' });
    await createOrderWithItem({ userId: u2.user.id, productId: product.id, status: 'delivered' });

    const r1 = await request(app)
      .post(`/api/products/${product.id}/reviews`)
      .set('Authorization', `Bearer ${u1.token}`)
      .send({ rating: 5, title: 'Keep me' });
    const r2 = await request(app)
      .post(`/api/products/${product.id}/reviews`)
      .set('Authorization', `Bearer ${u2.token}`)
      .send({ rating: 1, title: 'Spam review' });

    expect(r1.status).toBe(201);
    expect(r2.status).toBe(201);
    const hiddenId = r2.body.data.id as string;

    // Average before hide: (5 + 1) / 2 = 3
    let dbProd = await prisma.product.findUniqueOrThrow({ where: { id: product.id } });
    expect(dbProd.ratingCount).toBe(2);
    expect(dbProd.ratingAvg.toNumber()).toBe(3);

    // Admin hides r2
    const hideRes = await request(app)
      .put(`/api/admin/reviews/${hiddenId}/status`)
      .set('Authorization', `Bearer ${adminUser.token}`)
      .send({ status: 'hidden' });
    expect(hideRes.status).toBe(200);
    expect(hideRes.body.data.status).toBe('hidden');

    // Average after hide: only r1 (5) => avg 5, count 1
    dbProd = await prisma.product.findUniqueOrThrow({ where: { id: product.id } });
    expect(dbProd.ratingCount).toBe(1);
    expect(dbProd.ratingAvg.toNumber()).toBe(5);

    // Public list excludes hidden and includes user{name}
    const pubList = await request(app).get(`/api/products/${product.id}/reviews`);
    expect(pubList.status).toBe(200);
    expect(pubList.body.data).toHaveLength(1);
    expect(pubList.body.data[0].id).toBe(r1.body.data.id);
    expect(pubList.body.data[0].user).toEqual({ name: 'Visible Reviewer' });
    expect(pubList.body.meta).toEqual({ total: 1, page: 1, limit: 10, pages: 1 });

    // Admin list shows both and filters by status & productId
    const adminAll = await request(app)
      .get('/api/admin/reviews')
      .set('Authorization', `Bearer ${adminUser.token}`);
    expect(adminAll.status).toBe(200);
    expect(adminAll.body.data).toHaveLength(2);

    const adminHidden = await request(app)
      .get(`/api/admin/reviews?status=hidden&productId=${product.id}`)
      .set('Authorization', `Bearer ${adminUser.token}`);
    expect(adminHidden.status).toBe(200);
    expect(adminHidden.body.data).toHaveLength(1);
    expect(adminHidden.body.data[0].id).toBe(hiddenId);

    // Admin delete also updates rating & writes audit log
    const adminDel = await request(app)
      .delete(`/api/admin/reviews/${r1.body.data.id}`)
      .set('Authorization', `Bearer ${adminUser.token}`);
    expect(adminDel.status).toBe(200);

    dbProd = await prisma.product.findUniqueOrThrow({ where: { id: product.id } });
    expect(dbProd.ratingCount).toBe(0);
    expect(dbProd.ratingAvg.toNumber()).toBe(0);

    const logs = await prisma.auditLog.findMany({ where: { entity: 'review' } });
    expect(logs.length).toBeGreaterThanOrEqual(2);
  });

  it("user cannot edit/delete someone else's review (404)", async () => {
    const product = await createProduct();
    const author = await createUser();
    const intruder = await createUser();

    await createOrderWithItem({ userId: author.user.id, productId: product.id, status: 'paid' });
    const created = await request(app)
      .post(`/api/products/${product.id}/reviews`)
      .set('Authorization', `Bearer ${author.token}`)
      .send({ rating: 5, title: 'Mine' });
    expect(created.status).toBe(201);
    const reviewId = created.body.data.id as string;

    const editRes = await request(app)
      .put(`/api/reviews/${reviewId}`)
      .set('Authorization', `Bearer ${intruder.token}`)
      .send({ rating: 1 });
    expect(editRes.status).toBe(404);

    const delRes = await request(app)
      .delete(`/api/reviews/${reviewId}`)
      .set('Authorization', `Bearer ${intruder.token}`);
    expect(delRes.status).toBe(404);

    const existing = await prisma.review.findUnique({ where: { id: reviewId } });
    expect(existing).not.toBeNull();
    expect(existing?.rating).toBe(5);
  });

  it('admin review moderation routes forbid regular users (403) and reject anonymous (401)', async () => {
    const regularUser = await createUser({ role: 'user' });
    const fakeId = '11111111-1111-4111-8111-111111111111';

    expect((await request(app).get('/api/admin/reviews')).status).toBe(401);
    expect(
      (
        await request(app)
          .get('/api/admin/reviews')
          .set('Authorization', `Bearer ${regularUser.token}`)
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .put(`/api/admin/reviews/${fakeId}/status`)
          .set('Authorization', `Bearer ${regularUser.token}`)
          .send({ status: 'hidden' })
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .delete(`/api/admin/reviews/${fakeId}`)
          .set('Authorization', `Bearer ${regularUser.token}`)
      ).status,
    ).toBe(403);
  });
});
