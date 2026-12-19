import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import request from 'supertest';
import {
  prisma,
  Prisma,
  resetDb,
  createUser,
  createProduct,
  createCoupon,
  createOrderDirect,
  addToCartDirect,
} from './helpers-b8';
import app from '../src/app';
import { HttpError } from '../src/lib/http-error';
import {
  computeDiscount,
  validateCoupon,
  redeemCoupon,
  releaseCoupon,
} from '../src/services/coupons';

describe('Task B8 coupons service and endpoints', () => {
  beforeEach(async () => {
    await resetDb();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  describe('computeDiscount (pure)', () => {
    it('computes percentage discount without cap', () => {
      const discount = computeDiscount(
        { type: 'percent', value: new Prisma.Decimal('10.00'), maxDiscount: null },
        new Prisma.Decimal('100.00'),
      );
      expect(discount.toString()).toBe('10');
      expect(discount.toFixed(2)).toBe('10.00');
    });

    it('caps percentage discount by maxDiscount', () => {
      const discount = computeDiscount(
        {
          type: 'percent',
          value: new Prisma.Decimal('50.00'),
          maxDiscount: new Prisma.Decimal('20.00'),
        },
        new Prisma.Decimal('100.00'),
      );
      expect(discount.toFixed(2)).toBe('20.00');
    });

    it('clamps fixed discount larger than subtotal to subtotal', () => {
      const discount = computeDiscount(
        { type: 'fixed', value: new Prisma.Decimal('50.00'), maxDiscount: null },
        new Prisma.Decimal('30.00'),
      );
      expect(discount.toFixed(2)).toBe('30.00');
    });

    it('computes fixed discount smaller than subtotal', () => {
      const discount = computeDiscount(
        { type: 'fixed', value: new Prisma.Decimal('5.00'), maxDiscount: null },
        new Prisma.Decimal('30.00'),
      );
      expect(discount.toFixed(2)).toBe('5.00');
    });

    it('rounds 2dp half-up including 33.33% and half-cent cases', () => {
      const third = computeDiscount(
        { type: 'percent', value: new Prisma.Decimal('33.33'), maxDiscount: null },
        new Prisma.Decimal('100.00'),
      );
      expect(third.toFixed(2)).toBe('33.33');

      const fromOddSubtotal = computeDiscount(
        { type: 'percent', value: new Prisma.Decimal('33.33'), maxDiscount: null },
        new Prisma.Decimal('99.99'),
      );
      // 99.99 * 33.33 / 100 = 33.326667 -> 33.33
      expect(fromOddSubtotal.toFixed(2)).toBe('33.33');

      const halfCent = computeDiscount(
        { type: 'percent', value: new Prisma.Decimal('50.00'), maxDiscount: null },
        new Prisma.Decimal('33.33'),
      );
      // 33.33 * 50 / 100 = 16.665 -> 16.67 (ROUND_HALF_UP)
      expect(halfCent.toFixed(2)).toBe('16.67');
    });
  });

  describe('validateCoupon service', () => {
    it('matches coupon code case-insensitively and trims whitespace', async () => {
      const { user } = await createUser();
      await createCoupon({ code: 'WELCOME10', type: 'percent', value: '10.00' });

      const res = await validateCoupon(
        prisma,
        '  wElCoMe10 ',
        user.id,
        new Prisma.Decimal('100.00'),
      );
      expect(res.coupon.code).toBe('WELCOME10');
      expect(res.discount.toFixed(2)).toBe('10.00');
    });

    it('rejects unknown, inactive, before startsAt, expired, below minSubtotal, usageLimit reached, and perUserLimit reached with distinct 400 messages', async () => {
      const { user } = await createUser();
      const now = Date.now();
      const hour = 3600_000;

      await createCoupon({ code: 'INACTIVE', isActive: false });
      await createCoupon({
        code: 'FUTURE',
        startsAt: new Date(now + 24 * hour),
        expiresAt: new Date(now + 48 * hour),
      });
      await createCoupon({
        code: 'EXPIRED',
        startsAt: new Date(now - 48 * hour),
        expiresAt: new Date(now - hour),
      });
      await createCoupon({ code: 'MIN50', minSubtotal: '50.00' });
      await createCoupon({ code: 'MAXED', usageLimit: 2, usedCount: 2 });
      const perUserCoupon = await createCoupon({ code: 'ONCE', perUserLimit: 1 });
      const existingOrder = await createOrderDirect(user.id);
      await prisma.couponRedemption.create({
        data: {
          couponId: perUserCoupon.id,
          userId: user.id,
          orderId: existingOrder.id,
          amount: new Prisma.Decimal('5.00'),
        },
      });

      const cases: Array<{ label: string; code: string; subtotal: string }> = [
        { label: 'unknown', code: 'DOESNOTEXIST', subtotal: '100.00' },
        { label: 'inactive', code: 'INACTIVE', subtotal: '100.00' },
        { label: 'before startsAt', code: 'FUTURE', subtotal: '100.00' },
        { label: 'expired', code: 'EXPIRED', subtotal: '100.00' },
        { label: 'below minSubtotal', code: 'MIN50', subtotal: '49.99' },
        { label: 'usageLimit reached', code: 'MAXED', subtotal: '100.00' },
        { label: 'perUserLimit reached', code: 'ONCE', subtotal: '100.00' },
      ];

      const messages: string[] = [];
      for (const c of cases) {
        let caught: unknown;
        try {
          await validateCoupon(prisma, c.code, user.id, new Prisma.Decimal(c.subtotal));
        } catch (err) {
          caught = err;
        }
        expect(caught, `Expected ${c.label} to throw`).toBeInstanceOf(HttpError);
        const httpErr = caught as HttpError;
        expect(httpErr.status, `Expected 400 for ${c.label}`).toBe(400);
        expect(httpErr.message.length).toBeGreaterThan(0);
        messages.push(httpErr.message);
      }

      expect(new Set(messages).size).toBe(cases.length);
    });
  });

  describe('redeemCoupon & releaseCoupon service', () => {
    it('redeems atomically with usageLimit=1 under concurrent transactions (only one succeeds)', async () => {
      const { user: user1 } = await createUser();
      const { user: user2 } = await createUser();
      const coupon = await createCoupon({ code: 'SINGLE1', type: 'fixed', value: '10.00', usageLimit: 1 });

      const order1 = await createOrderDirect(user1.id, { subtotal: '50.00' });
      const order2 = await createOrderDirect(user2.id, { subtotal: '50.00' });

      const results = await Promise.allSettled([
        prisma.$transaction((tx) =>
          redeemCoupon(tx, {
            code: 'single1',
            userId: user1.id,
            subtotal: new Prisma.Decimal('50.00'),
            orderId: order1.id,
          }),
        ),
        prisma.$transaction((tx) =>
          redeemCoupon(tx, {
            code: 'SINGLE1',
            userId: user2.id,
            subtotal: new Prisma.Decimal('50.00'),
            orderId: order2.id,
          }),
        ),
      ]);

      const fulfilled = results.filter((r) => r.status === 'fulfilled');
      const rejected = results.filter((r) => r.status === 'rejected');

      expect(fulfilled).toHaveLength(1);
      expect(rejected).toHaveLength(1);

      const err = (rejected[0] as PromiseRejectedResult).reason as HttpError;
      expect(err).toBeInstanceOf(HttpError);
      expect([400, 409]).toContain(err.status);

      const updatedCoupon = await prisma.coupon.findUniqueOrThrow({ where: { id: coupon.id } });
      expect(updatedCoupon.usedCount).toBe(1);

      const redemptions = await prisma.couponRedemption.findMany({ where: { couponId: coupon.id } });
      expect(redemptions).toHaveLength(1);
    });

    it('enforces perUserLimit=1 under concurrent transactions for same user', async () => {
      const { user } = await createUser();
      const coupon = await createCoupon({
        code: 'PERUSER1',
        type: 'fixed',
        value: '5.00',
        perUserLimit: 1,
      });

      const order1 = await createOrderDirect(user.id, { subtotal: '40.00' });
      const order2 = await createOrderDirect(user.id, { subtotal: '40.00' });

      const results = await Promise.allSettled([
        prisma.$transaction((tx) =>
          redeemCoupon(tx, {
            code: 'PERUSER1',
            userId: user.id,
            subtotal: new Prisma.Decimal('40.00'),
            orderId: order1.id,
          }),
        ),
        prisma.$transaction((tx) =>
          redeemCoupon(tx, {
            code: 'PERUSER1',
            userId: user.id,
            subtotal: new Prisma.Decimal('40.00'),
            orderId: order2.id,
          }),
        ),
      ]);

      const fulfilled = results.filter((r) => r.status === 'fulfilled');
      const rejected = results.filter((r) => r.status === 'rejected');
      expect(fulfilled).toHaveLength(1);
      expect(rejected).toHaveLength(1);

      const updatedCoupon = await prisma.coupon.findUniqueOrThrow({ where: { id: coupon.id } });
      expect(updatedCoupon.usedCount).toBe(1);

      const redemptions = await prisma.couponRedemption.findMany({
        where: { couponId: coupon.id, userId: user.id },
      });
      expect(redemptions).toHaveLength(1);
    });

    it('releaseCoupon deletes redemption and decrements usedCount idempotently', async () => {
      const { user } = await createUser();
      const coupon = await createCoupon({ code: 'RELEASEME', type: 'fixed', value: '5.00', usageLimit: 1 });
      const order = await createOrderDirect(user.id, { subtotal: '25.00' });

      await prisma.$transaction((tx) =>
        redeemCoupon(tx, {
          code: 'RELEASEME',
          userId: user.id,
          subtotal: new Prisma.Decimal('25.00'),
          orderId: order.id,
        }),
      );

      let dbCoupon = await prisma.coupon.findUniqueOrThrow({ where: { id: coupon.id } });
      expect(dbCoupon.usedCount).toBe(1);

      await prisma.$transaction((tx) => releaseCoupon(tx, order.id));
      // Calling a second time is a safe no-op
      await prisma.$transaction((tx) => releaseCoupon(tx, order.id));

      dbCoupon = await prisma.coupon.findUniqueOrThrow({ where: { id: coupon.id } });
      expect(dbCoupon.usedCount).toBe(0);

      const redemptions = await prisma.couponRedemption.findMany({ where: { orderId: order.id } });
      expect(redemptions).toHaveLength(0);
    });
  });

  describe('POST /api/coupons/validate endpoint', () => {
    it('requires authentication (401 without token)', async () => {
      const res = await request(app).post('/api/coupons/validate').send({ code: 'WELCOME10' });
      expect(res.status).toBe(401);
    });

    it('validates body and returns 400 when code is missing/empty', async () => {
      const { token } = await createUser();
      const res = await request(app)
        .post('/api/coupons/validate')
        .set('Authorization', `Bearer ${token}`)
        .send({ code: '   ' });

      expect(res.status).toBe(400);
      expect(Array.isArray(res.body.errors)).toBe(true);
    });

    it('returns {code, type, value, subtotal, discount, total} for valid coupon against cart subtotal', async () => {
      const { user, token } = await createUser();
      const product = await createProduct({ price: '50.00', stock: 10 });
      await addToCartDirect(user.id, product.id, 2); // subtotal = 100.00
      await createCoupon({
        code: 'WELCOME10',
        type: 'percent',
        value: '10.00',
        minSubtotal: '20.00',
      });

      const res = await request(app)
        .post('/api/coupons/validate')
        .set('Authorization', `Bearer ${token}`)
        .send({ code: 'welcome10' });

      expect(res.status).toBe(200);
      expect(res.body.data).toEqual({
        code: 'WELCOME10',
        type: 'percent',
        value: 10,
        subtotal: 100,
        discount: 10,
        total: 90,
      });
    });

    it('returns 400 with reason when coupon is invalid or below minSubtotal', async () => {
      const { user, token } = await createUser();
      const product = await createProduct({ price: '15.00', stock: 10 });
      await addToCartDirect(user.id, product.id, 1); // subtotal = 15.00
      await createCoupon({
        code: 'MIN20',
        type: 'fixed',
        value: '5.00',
        minSubtotal: '20.00',
      });

      const res = await request(app)
        .post('/api/coupons/validate')
        .set('Authorization', `Bearer ${token}`)
        .send({ code: 'MIN20' });

      expect(res.status).toBe(400);
      expect(typeof res.body.message).toBe('string');
      expect(res.body.message.length).toBeGreaterThan(0);
    });

    it('clamps fixed discount to cart subtotal (total = 0) and uses variant price override', async () => {
      const { user, token } = await createUser();
      const product = await createProduct({ price: '50.00', stock: 0 });
      const variant = await prisma.productVariant.create({
        data: {
          productId: product.id,
          name: 'Mini',
          price: new Prisma.Decimal('12.50'),
          stock: 5,
        },
      });
      await addToCartDirect(user.id, product.id, 2, variant.id); // subtotal = 25.00
      await createCoupon({
        code: 'BIGFIXED',
        type: 'fixed',
        value: '40.00',
      });

      const res = await request(app)
        .post('/api/coupons/validate')
        .set('Authorization', `Bearer ${token}`)
        .send({ code: 'BIGFIXED' });

      expect(res.status).toBe(200);
      expect(res.body.data).toEqual({
        code: 'BIGFIXED',
        type: 'fixed',
        value: 40,
        subtotal: 25,
        discount: 25,
        total: 0,
      });
    });
  });

  describe('Admin coupons CRUD (/api/admin/coupons)', () => {
    it('blocks anonymous (401) and non-admin user (403) on all admin coupon endpoints', async () => {
      const { token: userToken } = await createUser({ role: 'user' });
      const coupon = await createCoupon();

      const calls = [
        () => request(app).get('/api/admin/coupons'),
        () => request(app).post('/api/admin/coupons').send({ code: 'TEST10', type: 'percent', value: 10 }),
        () => request(app).put(`/api/admin/coupons/${coupon.id}`).send({ value: 15 }),
        () => request(app).delete(`/api/admin/coupons/${coupon.id}`),
      ];

      for (const call of calls) {
        const anonRes = await call();
        expect(anonRes.status).toBe(401);
      }

      const authCalls = [
        request(app).get('/api/admin/coupons').set('Authorization', `Bearer ${userToken}`),
        request(app)
          .post('/api/admin/coupons')
          .set('Authorization', `Bearer ${userToken}`)
          .send({ code: 'TEST10', type: 'percent', value: 10 }),
        request(app)
          .put(`/api/admin/coupons/${coupon.id}`)
          .set('Authorization', `Bearer ${userToken}`)
          .send({ value: 15 }),
        request(app)
          .delete(`/api/admin/coupons/${coupon.id}`)
          .set('Authorization', `Bearer ${userToken}`),
      ];

      for (const reqPromise of authCalls) {
        const res = await reqPromise;
        expect(res.status).toBe(403);
      }
    });

    it('creates coupon with uppercase code and writes AuditLog; rejects percent>100 (400) and duplicate code (409)', async () => {
      const { user: adminUser, token: adminToken } = await createUser({ role: 'admin' });

      const createRes = await request(app)
        .post('/api/admin/coupons')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          code: ' save20 ',
          type: 'percent',
          value: 20,
          minSubtotal: 50,
          maxDiscount: 30,
          usageLimit: 100,
          perUserLimit: 2,
        });

      expect(createRes.status).toBe(201);
      expect(createRes.body.data).toMatchObject({
        code: 'SAVE20',
        type: 'percent',
        value: 20,
        minSubtotal: 50,
        maxDiscount: 30,
        usageLimit: 100,
        perUserLimit: 2,
        usedCount: 0,
        isActive: true,
      });

      const auditRows = await prisma.auditLog.findMany({
        where: { entity: 'coupon', entityId: createRes.body.data.id },
      });
      expect(auditRows).toHaveLength(1);
      expect(auditRows[0].actorId).toBe(adminUser.id);

      const over100Res = await request(app)
        .post('/api/admin/coupons')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          code: 'OVER100',
          type: 'percent',
          value: 101,
        });
      expect(over100Res.status).toBe(400);

      const dupRes = await request(app)
        .post('/api/admin/coupons')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          code: 'save20',
          type: 'fixed',
          value: 5,
        });
      expect(dupRes.status).toBe(409);
    });

    it('lists coupons with pagination and usedCount', async () => {
      const { token: adminToken } = await createUser({ role: 'admin' });
      await createCoupon({ code: 'C1', usedCount: 3 });
      await createCoupon({ code: 'C2', usedCount: 1 });
      await createCoupon({ code: 'C3', usedCount: 0 });

      const res = await request(app)
        .get('/api/admin/coupons?page=1&limit=2')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(2);
      expect(typeof res.body.data[0].usedCount).toBe('number');
      expect(res.body.meta).toEqual({
        total: 3,
        page: 1,
        limit: 2,
        pages: 2,
      });
    });

    it('updates coupon, validates cross-field constraints, rejects duplicate code (409), and writes AuditLog', async () => {
      const { token: adminToken } = await createUser({ role: 'admin' });
      const c1 = await createCoupon({ code: 'ALPHA10', type: 'percent', value: '10.00' });
      await createCoupon({ code: 'BETA20', type: 'fixed', value: '20.00' });

      const badPercentRes = await request(app)
        .put(`/api/admin/coupons/${c1.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ value: 120 });
      expect(badPercentRes.status).toBe(400);

      const dupCodeRes = await request(app)
        .put(`/api/admin/coupons/${c1.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ code: 'beta20' });
      expect(dupCodeRes.status).toBe(409);

      const updateRes = await request(app)
        .put(`/api/admin/coupons/${c1.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          value: 15,
          maxDiscount: 25,
          minSubtotal: null,
        });
      expect(updateRes.status).toBe(200);
      expect(updateRes.body.data).toMatchObject({
        id: c1.id,
        code: 'ALPHA10',
        value: 15,
        maxDiscount: 25,
        minSubtotal: null,
      });

      const auditRows = await prisma.auditLog.findMany({
        where: { entity: 'coupon', entityId: c1.id },
      });
      expect(auditRows.length).toBeGreaterThanOrEqual(1);
    });

    it('DELETE /api/admin/coupons/:id deactivates coupon (isActive=false), writes AuditLog, and validate then returns 400', async () => {
      const { user, token: userToken } = await createUser({ role: 'user' });
      const { token: adminToken } = await createUser({ role: 'admin' });
      const coupon = await createCoupon({ code: 'DEACTIVATE10', type: 'percent', value: '10.00' });
      const product = await createProduct({ price: '50.00', stock: 5 });
      await addToCartDirect(user.id, product.id, 1);

      const delRes = await request(app)
        .delete(`/api/admin/coupons/${coupon.id}`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(delRes.status).toBe(200);
      expect(delRes.body.data.isActive).toBe(false);

      const dbCoupon = await prisma.coupon.findUniqueOrThrow({ where: { id: coupon.id } });
      expect(dbCoupon.isActive).toBe(false);

      const auditRows = await prisma.auditLog.findMany({
        where: { entity: 'coupon', entityId: coupon.id },
      });
      expect(auditRows).toHaveLength(1);

      // Service-level validateCoupon rejects with 400
      await expect(
        validateCoupon(prisma, 'DEACTIVATE10', user.id, new Prisma.Decimal('50.00')),
      ).rejects.toMatchObject({ status: 400 });

      // Endpoint POST /api/coupons/validate also rejects with 400
      const valRes = await request(app)
        .post('/api/coupons/validate')
        .set('Authorization', `Bearer ${userToken}`)
        .send({ code: 'DEACTIVATE10' });
      expect(valRes.status).toBe(400);
      expect(typeof valRes.body.message).toBe('string');
    });

    it('handles admin validation edge cases, filters, 400 invalid UUID, and 404 not found', async () => {
      const { token: adminToken } = await createUser({ role: 'admin' });
      const missingUuid = '00000000-0000-4000-8000-000000000000';

      // Invalid date range & non-positive value rejected; fixed > 100 allowed
      const badDatesRes = await request(app)
        .post('/api/admin/coupons')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          code: 'BADDATES',
          type: 'percent',
          value: 10,
          startsAt: '2026-12-10T00:00:00.000Z',
          expiresAt: '2026-12-01T00:00:00.000Z',
        });
      expect(badDatesRes.status).toBe(400);

      const zeroValRes = await request(app)
        .post('/api/admin/coupons')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          code: 'ZEROVAL',
          type: 'fixed',
          value: 0,
        });
      expect(zeroValRes.status).toBe(400);

      const bigFixedRes = await request(app)
        .post('/api/admin/coupons')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          code: 'BIG150',
          type: 'fixed',
          value: 150,
          startsAt: '2026-12-01T00:00:00.000Z',
          expiresAt: '2026-12-31T00:00:00.000Z',
        });
      expect(bigFixedRes.status).toBe(201);
      const couponId = bigFixedRes.body.data.id as string;

      // Cross-field checks on PUT: switching fixed(150) -> percent without changing value fails 400
      const toPercentRes = await request(app)
        .put(`/api/admin/coupons/${couponId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ type: 'percent' });
      expect(toPercentRes.status).toBe(400);

      // Setting expiresAt before existing startsAt fails 400
      const badPutDateRes = await request(app)
        .put(`/api/admin/coupons/${couponId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ expiresAt: '2026-11-01T00:00:00.000Z' });
      expect(badPutDateRes.status).toBe(400);

      // Updating same coupon keeping its own code succeeds (no self-409)
      const sameCodeRes = await request(app)
        .put(`/api/admin/coupons/${couponId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ code: 'big150', isActive: false });
      expect(sameCodeRes.status).toBe(200);
      expect(sameCodeRes.body.data.isActive).toBe(false);

      // Filters on GET /api/admin/coupons
      await createCoupon({ code: 'ACTIVE99', isActive: true });
      const activeList = await request(app)
        .get('/api/admin/coupons?isActive=true&search=active')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(activeList.status).toBe(200);
      expect(activeList.body.data).toHaveLength(1);
      expect(activeList.body.data[0].code).toBe('ACTIVE99');

      // 400 on malformed UUID and 404 on non-existent UUID
      const invalidIdRes = await request(app)
        .put('/api/admin/coupons/not-a-uuid')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ value: 10 });
      expect(invalidIdRes.status).toBe(400);

      const missingPutRes = await request(app)
        .put(`/api/admin/coupons/${missingUuid}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ value: 10 });
      expect(missingPutRes.status).toBe(404);

      const missingDelRes = await request(app)
        .delete(`/api/admin/coupons/${missingUuid}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(missingDelRes.status).toBe(404);
    });
  });
});
