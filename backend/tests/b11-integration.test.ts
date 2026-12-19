import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import request from 'supertest';
import { prisma, resetDb, createUser, createProduct } from './helpers';
import { createVariant } from './helpers-b11';
import app from '../src/app';

describe('Task B11 integration tests (requires B5 auth & B7 inventory)', () => {
  beforeEach(async () => {
    await resetDb();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('adjust +10 restock writes movement and audit log; -999 returns 409 with no movement', async () => {
    const { user: adminUser, token: adminToken } = await createUser({ role: 'admin' });
    const product = await createProduct({ stock: 10 });
    const variantProduct = await createProduct({ name: 'Shirt', stock: 0 });
    const variant = await createVariant(variantProduct.id, { name: 'Red', stock: 4 });

    const restockRes = await request(app)
      .post('/api/admin/inventory/adjust')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        productId: product.id,
        delta: 10,
        reason: 'restock',
        note: 'Supplier delivery',
      });

    expect(restockRes.status).toBe(200);
    expect(restockRes.body.data.stock).toBe(20);

    const dbProd = await prisma.product.findUnique({ where: { id: product.id } });
    expect(dbProd?.stock).toBe(20);

    const movements = await prisma.stockMovement.findMany({ where: { productId: product.id } });
    expect(movements).toHaveLength(1);
    expect(movements[0]).toMatchObject({
      productId: product.id,
      variantId: null,
      delta: 10,
      reason: 'restock',
      note: 'Supplier delivery',
      actorId: adminUser.id,
    });

    const auditLogs = await prisma.auditLog.findMany({ where: { entity: 'Product', entityId: product.id } });
    expect(auditLogs).toHaveLength(1);

    // Variant adjustment
    const varAdjustRes = await request(app)
      .post('/api/admin/inventory/adjust')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        productId: variantProduct.id,
        variantId: variant.id,
        delta: -2,
        reason: 'adjustment',
      });
    expect(varAdjustRes.status).toBe(200);
    expect(varAdjustRes.body.data.stock).toBe(2);

    // Insufficient stock -> 409 and no new movement
    const overSubtractRes = await request(app)
      .post('/api/admin/inventory/adjust')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        productId: product.id,
        delta: -999,
        reason: 'adjustment',
      });
    expect(overSubtractRes.status).toBe(409);

    const movementsAfterFail = await prisma.stockMovement.findMany({ where: { productId: product.id } });
    expect(movementsAfterFail).toHaveLength(1);
  });

  it('deactivating a user revokes their refresh tokens and their next request is 403', async () => {
    const { token: adminToken } = await createUser({ role: 'admin' });
    const { user } = await createUser({
      role: 'user',
      email: 'victim@example.com',
      password: 'password123',
    });

    // Login via B5 /api/auth/login to obtain accessToken + rt cookie
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'victim@example.com', password: 'password123' });
    expect(loginRes.status).toBe(200);
    const accessToken = loginRes.body.data.accessToken as string;
    const cookies = loginRes.headers['set-cookie'];

    // Deactivate user via B11 admin endpoint
    const deactivateRes = await request(app)
      .put(`/api/admin/users/${user.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: false });
    expect(deactivateRes.status).toBe(200);
    expect(deactivateRes.body.data.isActive).toBe(false);

    // Refresh token must be revoked
    const activeTokens = await prisma.refreshToken.findMany({
      where: { userId: user.id, revokedAt: null },
    });
    expect(activeTokens).toHaveLength(0);

    // Existing access token must be rejected with 403 by B5 auth middleware
    const meRes = await request(app)
      .get('/api/user/me')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(meRes.status).toBe(403);

    // Refresh must also fail
    const refreshReq = request(app).post('/api/auth/refresh');
    if (cookies) {
      refreshReq.set('Cookie', cookies);
    }
    const refreshRes = await refreshReq;
    expect([401, 403]).toContain(refreshRes.status);
  });

  it('reset-password revokes sessions and new password works', async () => {
    const { token: adminToken } = await createUser({ role: 'admin' });
    const { user } = await createUser({
      role: 'user',
      email: 'resetme@example.com',
      password: 'oldpassword123',
    });

    const loginBefore = await request(app)
      .post('/api/auth/login')
      .send({ email: 'resetme@example.com', password: 'oldpassword123' });
    expect(loginBefore.status).toBe(200);

    const resetRes = await request(app)
      .post(`/api/admin/users/${user.id}/reset-password`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ newPassword: 'newpassword456' });
    expect(resetRes.status).toBe(200);

    // All refresh tokens revoked
    const activeTokens = await prisma.refreshToken.findMany({
      where: { userId: user.id, revokedAt: null },
    });
    expect(activeTokens).toHaveLength(0);

    // Old password rejected
    const oldLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'resetme@example.com', password: 'oldpassword123' });
    expect(oldLogin.status).toBe(401);

    // New password succeeds
    const newLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'resetme@example.com', password: 'newpassword456' });
    expect(newLogin.status).toBe(200);
  });
});
