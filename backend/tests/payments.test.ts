import { describe, it, expect, beforeEach, afterAll, vi } from 'vitest';
import request from 'supertest';
import crypto from 'node:crypto';
import {
  prisma,
  resetDb,
  createUser,
  createTestOrder,
  buildPayPalWebhookHeaders,
  buildWebhookPayload,
} from './helpers-b9';

vi.mock('../src/lib/paypal', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/lib/paypal')>();
  return {
    ...actual,
    client: {
      execute: vi.fn(),
    },
  };
});

import app from '../src/app';
import { client as paypalClient } from '../src/lib/paypal';

const executeMock = vi.mocked(paypalClient.execute);

describe('Task B9 payments (standalone endpoints, webhook verification, admin/user listings)', () => {
  beforeEach(async () => {
    await resetDb();
    executeMock.mockReset();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  describe('POST /api/checkout/payment', () => {
    it('initiates payment and saves paypalOrderId and transactionId', async () => {
      const { user, token } = await createUser();
      const { order } = await createTestOrder({ userId: user.id, status: 'pending' });

      executeMock.mockResolvedValueOnce({
        result: {
          id: 'PP-ORD-100',
          links: [
            { rel: 'approve', href: 'https://www.sandbox.paypal.com/checkoutnow?token=PP-ORD-100' },
          ],
        },
      });

      const res = await request(app)
        .post('/api/checkout/payment')
        .set('Authorization', `Bearer ${token}`)
        .send({ orderId: order.id });

      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({
        transactionId: 'PP-ORD-100',
        paypalOrderId: 'PP-ORD-100',
        approvalUrl: 'https://www.sandbox.paypal.com/checkoutnow?token=PP-ORD-100',
      });

      const payment = await prisma.payment.findUnique({ where: { orderId: order.id } });
      expect(payment).toMatchObject({
        orderId: order.id,
        userId: user.id,
        status: 'pending',
        transactionId: 'PP-ORD-100',
        paypalOrderId: 'PP-ORD-100',
        captureId: null,
      });
    });

    it('rejects non-pending order, other user order (404), and existing completed payment', async () => {
      const { user, token } = await createUser();
      const other = await createUser();

      const { order: paidOrder } = await createTestOrder({
        userId: user.id,
        status: 'paid',
      });
      const paidRes = await request(app)
        .post('/api/checkout/payment')
        .set('Authorization', `Bearer ${token}`)
        .send({ orderId: paidOrder.id });
      expect(paidRes.status).toBe(400);

      const { order: otherOrder } = await createTestOrder({
        userId: other.user.id,
        status: 'pending',
      });
      const otherRes = await request(app)
        .post('/api/checkout/payment')
        .set('Authorization', `Bearer ${token}`)
        .send({ orderId: otherOrder.id });
      expect(otherRes.status).toBe(404);

      const { order: orderWithPayment } = await createTestOrder({
        userId: user.id,
        status: 'pending',
        payment: {
          status: 'completed',
          transactionId: 'PP-EXIST',
          paypalOrderId: 'PP-EXIST',
          captureId: 'CAP-EXIST',
        },
      });
      const existingRes = await request(app)
        .post('/api/checkout/payment')
        .set('Authorization', `Bearer ${token}`)
        .send({ orderId: orderWithPayment.id });
      expect(existingRes.status).toBe(400);
      expect(executeMock).not.toHaveBeenCalled();
    });

    it('allows retrying initiation when previous payment attempt failed', async () => {
      const { user, token } = await createUser();
      const { order } = await createTestOrder({
        userId: user.id,
        status: 'pending',
        payment: {
          status: 'failed',
          transactionId: 'PP-OLD-FAILED',
          paypalOrderId: 'PP-OLD-FAILED',
        },
      });

      executeMock.mockResolvedValueOnce({
        result: {
          id: 'PP-NEW-RETRY',
          links: [
            { rel: 'approve', href: 'https://www.sandbox.paypal.com/checkoutnow?token=PP-NEW-RETRY' },
          ],
        },
      });

      const res = await request(app)
        .post('/api/checkout/payment')
        .set('Authorization', `Bearer ${token}`)
        .send({ orderId: order.id });

      expect(res.status).toBe(200);
      expect(res.body.data.paypalOrderId).toBe('PP-NEW-RETRY');

      const payment = await prisma.payment.findUnique({ where: { orderId: order.id } });
      expect(payment).toMatchObject({
        status: 'pending',
        transactionId: 'PP-NEW-RETRY',
        paypalOrderId: 'PP-NEW-RETRY',
      });
    });

    it('returns 502 if PayPal initiate fails and writes no payment row', async () => {
      const { user, token } = await createUser();
      const { order } = await createTestOrder({ userId: user.id, status: 'pending' });

      executeMock.mockRejectedValueOnce(new Error('PayPal outage'));

      const res = await request(app)
        .post('/api/checkout/payment')
        .set('Authorization', `Bearer ${token}`)
        .send({ orderId: order.id });

      expect(res.status).toBe(502);
      const payment = await prisma.payment.findUnique({ where: { orderId: order.id } });
      expect(payment).toBeNull();
    });
  });

  describe('GET /api/checkout/payment/status', () => {
    it('supports ?token= query param and marks failed when PayPal reports VOIDED', async () => {
      const { user } = await createUser();
      const { order } = await createTestOrder({
        userId: user.id,
        status: 'pending',
        payment: {
          status: 'pending',
          transactionId: 'PP-TOKEN-1',
          paypalOrderId: 'PP-TOKEN-1',
        },
      });

      executeMock.mockResolvedValueOnce({
        result: { id: 'PP-TOKEN-1', status: 'VOIDED' },
      });

      const res = await request(app).get('/api/checkout/payment/status?token=PP-TOKEN-1');
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({
        orderId: order.id,
        status: 'failed',
        paypalStatus: 'VOIDED',
      });

      const updated = await prisma.payment.findUnique({ where: { orderId: order.id } });
      expect(updated?.status).toBe('failed');
    });

    it('returns 400 without token or transactionId and 404 for unknown token', async () => {
      const missingRes = await request(app).get('/api/checkout/payment/status');
      expect(missingRes.status).toBe(400);

      const unknownRes = await request(app).get('/api/checkout/payment/status?token=UNKNOWN');
      expect(unknownRes.status).toBe(404);
    });
  });

  describe('POST /api/checkout/payment/capture (standalone idempotency & error cases)', () => {
    it('returns 200 without calling PayPal when payment is already completed', async () => {
      const { user, token } = await createUser();
      const { order } = await createTestOrder({
        userId: user.id,
        status: 'paid',
        payment: {
          status: 'completed',
          transactionId: 'PP-DONE-1',
          paypalOrderId: 'PP-DONE-1',
          captureId: 'CAP-DONE-1',
        },
      });

      const res = await request(app)
        .post('/api/checkout/payment/capture')
        .set('Authorization', `Bearer ${token}`)
        .send({ orderId: order.id });

      expect(res.status).toBe(200);
      expect(res.body.message).toBe('Payment already completed');
      expect(res.body.data).toMatchObject({
        orderId: order.id,
        status: 'completed',
        captureId: 'CAP-DONE-1',
      });
      expect(executeMock).not.toHaveBeenCalled();

      const events = await prisma.orderStatusEvent.findMany({ where: { orderId: order.id } });
      expect(events).toHaveLength(2);
    });

    it('returns 409 when order is cancelled and 404 for another user order', async () => {
      const { user, token } = await createUser();
      const other = await createUser();

      const { order: cancelledOrder } = await createTestOrder({
        userId: user.id,
        status: 'cancelled',
        payment: {
          status: 'pending',
          transactionId: 'PP-CAN-1',
          paypalOrderId: 'PP-CAN-1',
        },
      });

      const cancelledRes = await request(app)
        .post('/api/checkout/payment/capture')
        .set('Authorization', `Bearer ${token}`)
        .send({ orderId: cancelledOrder.id });
      expect(cancelledRes.status).toBe(409);

      const { order: otherOrder } = await createTestOrder({
        userId: other.user.id,
        status: 'pending',
        payment: {
          status: 'pending',
          transactionId: 'PP-OTH-1',
          paypalOrderId: 'PP-OTH-1',
        },
      });

      const otherRes = await request(app)
        .post('/api/checkout/payment/capture')
        .set('Authorization', `Bearer ${token}`)
        .send({ orderId: otherOrder.id });
      expect(otherRes.status).toBe(404);
      expect(executeMock).not.toHaveBeenCalled();
    });

    it('marks payment failed and returns 502 when PayPal capture fails', async () => {
      const { user, token } = await createUser();
      const { order } = await createTestOrder({
        userId: user.id,
        status: 'pending',
        payment: {
          status: 'pending',
          transactionId: 'PP-CAP-FAIL',
          paypalOrderId: 'PP-CAP-FAIL',
        },
      });

      executeMock.mockRejectedValueOnce(new Error('PayPal capture error'));

      const res = await request(app)
        .post('/api/checkout/payment/capture')
        .set('Authorization', `Bearer ${token}`)
        .send({ orderId: order.id });

      expect(res.status).toBe(502);
      const updatedPayment = await prisma.payment.findUnique({ where: { orderId: order.id } });
      expect(updatedPayment?.status).toBe('failed');
      const updatedOrder = await prisma.order.findUnique({ where: { id: order.id } });
      expect(updatedOrder?.status).toBe('pending');
    });
  });

  describe('POST /api/webhooks/paypal', () => {
    it('rejects invalid signature with 400 and makes no DB writes (raw body preserved)', async () => {
      const { user } = await createUser();
      const { order } = await createTestOrder({
        userId: user.id,
        status: 'pending',
        payment: {
          status: 'pending',
          transactionId: 'PP-WH-BADSIG',
          paypalOrderId: 'PP-WH-BADSIG',
        },
      });

      const payload = buildWebhookPayload({
        id: 'WH-BADSIG-1',
        eventType: 'PAYMENT.CAPTURE.DENIED',
        resource: {
          id: 'CAP-BADSIG-1',
          supplementary_data: { related_ids: { order_id: 'PP-WH-BADSIG' } },
        },
      });
      const rawJson = JSON.stringify(payload, null, 2);

      executeMock.mockResolvedValueOnce({
        result: { verification_status: 'FAILURE' },
      });

      const res = await request(app)
        .post('/api/webhooks/paypal')
        .set('Content-Type', 'application/json')
        .set(buildPayPalWebhookHeaders())
        .send(rawJson);

      expect(res.status).toBe(400);
      expect(executeMock).toHaveBeenCalledTimes(1);
      const verifyReq = executeMock.mock.calls[0][0] as {
        path?: string;
        body?: { webhook_id?: string; webhook_event?: unknown };
      };
      expect(verifyReq.path).toBe('/v1/notifications/verify-webhook-signature');
      expect(verifyReq.body?.webhook_event).toEqual(payload);

      const events = await prisma.webhookEvent.findMany();
      expect(events).toHaveLength(0);
      const payment = await prisma.payment.findUnique({ where: { orderId: order.id } });
      expect(payment?.status).toBe('pending');
    });

    it('mounts raw body parser before express.json so malformed JSON hits webhook verification and returns 400 HttpError', async () => {
      const res = await request(app)
        .post('/api/webhooks/paypal')
        .set('Content-Type', 'application/json')
        .set(buildPayPalWebhookHeaders())
        .send('{not-valid-json');

      expect(res.status).toBe(400);
      expect(res.body.message).toBe('Invalid PayPal webhook signature');
      expect(executeMock).not.toHaveBeenCalled();
    });

    it('rejects missing PayPal signature headers with 400 without calling PayPal or writing DB', async () => {
      const payload = buildWebhookPayload({
        id: 'WH-NOHDR-1',
        eventType: 'PAYMENT.CAPTURE.DENIED',
        resource: { id: 'CAP-1' },
      });

      const res = await request(app)
        .post('/api/webhooks/paypal')
        .set('Content-Type', 'application/json')
        .send(JSON.stringify(payload));

      expect(res.status).toBe(400);
      expect(executeMock).not.toHaveBeenCalled();
      expect(await prisma.webhookEvent.count()).toBe(0);
    });

    it('PAYMENT.CAPTURE.DENIED sets payment failed and keeps order pending; duplicate event is 200 no-op', async () => {
      const { user } = await createUser();
      const { order } = await createTestOrder({
        userId: user.id,
        status: 'pending',
        payment: {
          status: 'pending',
          transactionId: 'PP-WH-DENIED',
          paypalOrderId: 'PP-WH-DENIED',
        },
      });

      const payload = buildWebhookPayload({
        id: 'WH-DENIED-1',
        eventType: 'PAYMENT.CAPTURE.DENIED',
        resource: {
          id: 'CAP-DENIED-1',
          supplementary_data: { related_ids: { order_id: 'PP-WH-DENIED' } },
        },
      });

      executeMock.mockResolvedValue({
        result: { verification_status: 'SUCCESS' },
      });

      const firstRes = await request(app)
        .post('/api/webhooks/paypal')
        .set('Content-Type', 'application/json')
        .set(buildPayPalWebhookHeaders())
        .send(JSON.stringify(payload));

      expect(firstRes.status).toBe(200);

      const paymentAfterFirst = await prisma.payment.findUnique({ where: { orderId: order.id } });
      expect(paymentAfterFirst?.status).toBe('failed');
      const orderAfterFirst = await prisma.order.findUnique({ where: { id: order.id } });
      expect(orderAfterFirst?.status).toBe('pending');
      expect(await prisma.webhookEvent.count()).toBe(1);

      // Re-deliver same webhook event id even if payment was manually flipped back to pending
      await prisma.payment.update({
        where: { orderId: order.id },
        data: { status: 'pending' },
      });

      const secondRes = await request(app)
        .post('/api/webhooks/paypal')
        .set('Content-Type', 'application/json')
        .set(buildPayPalWebhookHeaders())
        .send(JSON.stringify(payload));

      expect(secondRes.status).toBe(200);
      expect(await prisma.webhookEvent.count()).toBe(1);
      const paymentAfterSecond = await prisma.payment.findUnique({ where: { orderId: order.id } });
      expect(paymentAfterSecond?.status).toBe('pending');
    });

    it('PAYMENT.CAPTURE.REFUNDED for an already refunded order is a no-op', async () => {
      const { user } = await createUser();
      const { order } = await createTestOrder({
        userId: user.id,
        status: 'refunded',
        payment: {
          status: 'refunded',
          transactionId: 'PP-WH-REF-1',
          paypalOrderId: 'PP-WH-REF-1',
          captureId: 'CAP-REF-1',
        },
      });

      const payload = buildWebhookPayload({
        id: 'WH-REFUNDED-ALREADY',
        eventType: 'PAYMENT.CAPTURE.REFUNDED',
        resource: {
          id: 'REFUND-ID-99',
          capture_id: 'CAP-REF-1',
          supplementary_data: { related_ids: { order_id: 'PP-WH-REF-1' } },
        },
      });

      executeMock.mockResolvedValueOnce({
        result: { verification_status: 'SUCCESS' },
      });

      const res = await request(app)
        .post('/api/webhooks/paypal')
        .set('Content-Type', 'application/json')
        .set(buildPayPalWebhookHeaders())
        .send(JSON.stringify(payload));

      expect(res.status).toBe(200);
      const events = await prisma.orderStatusEvent.findMany({ where: { orderId: order.id } });
      expect(events).toHaveLength(2);
    });
  });

  describe('POST /api/admin/orders/:id/refund (auth, validation, and error cases)', () => {
    it('rejects non-admin (403), unauthenticated (401), and unknown order (404)', async () => {
      const { token: userToken } = await createUser({ role: 'user' });
      const { token: adminToken } = await createUser({ role: 'admin' });
      const missingId = crypto.randomUUID();

      const anonRes = await request(app).post(`/api/admin/orders/${missingId}/refund`).send({});
      expect(anonRes.status).toBe(401);

      const userRes = await request(app)
        .post(`/api/admin/orders/${missingId}/refund`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({});
      expect(userRes.status).toBe(403);

      const notFoundRes = await request(app)
        .post(`/api/admin/orders/${missingId}/refund`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({});
      expect(notFoundRes.status).toBe(404);
    });

    it('rejects refund of pending, cancelled, or already refunded order with 409 without calling PayPal', async () => {
      const { user, token: adminToken } = await createUser({ role: 'admin' });

      for (const status of ['pending', 'cancelled', 'refunded'] as const) {
        const { order } = await createTestOrder({
          userId: user.id,
          status,
          payment: {
            status: status === 'refunded' ? 'refunded' : 'completed',
            transactionId: `PP-${status}`,
            paypalOrderId: `PP-${status}`,
            captureId: `CAP-${status}`,
          },
        });

        const res = await request(app)
          .post(`/api/admin/orders/${order.id}/refund`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ reason: 'Test', restock: true });

        expect(res.status).toBe(409);
      }
      expect(executeMock).not.toHaveBeenCalled();
    });

    it('returns 502 and leaves order/payment/stock unchanged when PayPal refund fails', async () => {
      const { user } = await createUser();
      const { token: adminToken } = await createUser({ role: 'admin' });
      const { order } = await createTestOrder({
        userId: user.id,
        status: 'paid',
        payment: {
          status: 'completed',
          transactionId: 'PP-REF-FAIL',
          paypalOrderId: 'PP-REF-FAIL',
          captureId: 'CAP-REF-FAIL',
        },
      });

      executeMock.mockRejectedValueOnce(new Error('PayPal refund error'));

      const res = await request(app)
        .post(`/api/admin/orders/${order.id}/refund`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ reason: 'Damaged', restock: true });

      expect(res.status).toBe(502);
      const dbOrder = await prisma.order.findUnique({ where: { id: order.id } });
      expect(dbOrder?.status).toBe('paid');
      const dbPayment = await prisma.payment.findUnique({ where: { orderId: order.id } });
      expect(dbPayment?.status).toBe('completed');
      expect(await prisma.stockMovement.count()).toBe(0);
      expect(await prisma.auditLog.count()).toBe(0);
    });
  });

  describe('GET /api/payments/user, GET /api/payments/:id, and GET /api/admin/payments', () => {
    it('GET /api/payments/user reaches its handler and returns only own payments with pagination & status filter', async () => {
      const alice = await createUser();
      const bob = await createUser();

      await createTestOrder({
        userId: alice.user.id,
        status: 'paid',
        payment: { status: 'completed', transactionId: 'PP-A1', paypalOrderId: 'PP-A1', captureId: 'CAP-A1' },
      });
      await createTestOrder({
        userId: alice.user.id,
        status: 'pending',
        payment: { status: 'failed', transactionId: 'PP-A2', paypalOrderId: 'PP-A2' },
      });
      await createTestOrder({
        userId: bob.user.id,
        status: 'paid',
        payment: { status: 'completed', transactionId: 'PP-B1', paypalOrderId: 'PP-B1', captureId: 'CAP-B1' },
      });

      const allAlice = await request(app)
        .get('/api/payments/user?page=1&limit=10')
        .set('Authorization', `Bearer ${alice.token}`);

      expect(allAlice.status).toBe(200);
      expect(allAlice.body.data).toHaveLength(2);
      expect(allAlice.body.meta).toEqual({ total: 2, page: 1, limit: 10, pages: 1 });
      for (const p of allAlice.body.data) {
        expect(p.userId).toBe(alice.user.id);
      }

      const completedAlice = await request(app)
        .get('/api/payments/user?status=completed')
        .set('Authorization', `Bearer ${alice.token}`);

      expect(completedAlice.status).toBe(200);
      expect(completedAlice.body.data).toHaveLength(1);
      expect(completedAlice.body.data[0].status).toBe('completed');
    });

    it('GET /api/payments/:id enforces admin auth and returns payment with user and order', async () => {
      const buyer = await createUser();
      const admin = await createUser({ role: 'admin' });

      const { payment } = await createTestOrder({
        userId: buyer.user.id,
        status: 'paid',
        payment: { status: 'completed', transactionId: 'PP-DETAIL', paypalOrderId: 'PP-DETAIL' },
      });

      const userRes = await request(app)
        .get(`/api/payments/${payment!.id}`)
        .set('Authorization', `Bearer ${buyer.token}`);
      expect(userRes.status).toBe(403);

      const adminRes = await request(app)
        .get(`/api/payments/${payment!.id}`)
        .set('Authorization', `Bearer ${admin.token}`);
      expect(adminRes.status).toBe(200);
      expect(adminRes.body.data).toMatchObject({
        id: payment!.id,
        status: 'completed',
        user: { id: buyer.user.id, email: buyer.user.email },
      });
      expect(adminRes.body.data.order).toBeDefined();

      const missingRes = await request(app)
        .get(`/api/payments/${crypto.randomUUID()}`)
        .set('Authorization', `Bearer ${admin.token}`);
      expect(missingRes.status).toBe(404);
    });

    it('GET /api/admin/payments filters by status and date range and rejects non-admin with 403', async () => {
      const buyer = await createUser();
      const admin = await createUser({ role: 'admin' });

      const userRes = await request(app)
        .get('/api/admin/payments')
        .set('Authorization', `Bearer ${buyer.token}`);
      expect(userRes.status).toBe(403);

      const oldOrder = await createTestOrder({
        userId: buyer.user.id,
        status: 'paid',
        payment: { status: 'completed', transactionId: 'PP-OLD', paypalOrderId: 'PP-OLD' },
      });
      await prisma.payment.update({
        where: { id: oldOrder.payment!.id },
        data: { createdAt: new Date('2026-11-01T10:00:00.000Z') },
      });

      const recentOrder = await createTestOrder({
        userId: buyer.user.id,
        status: 'refunded',
        payment: { status: 'refunded', transactionId: 'PP-NEW', paypalOrderId: 'PP-NEW' },
      });
      await prisma.payment.update({
        where: { id: recentOrder.payment!.id },
        data: { createdAt: new Date('2026-12-15T15:30:00.000Z') },
      });

      const statusRes = await request(app)
        .get('/api/admin/payments?status=refunded')
        .set('Authorization', `Bearer ${admin.token}`);
      expect(statusRes.status).toBe(200);
      expect(statusRes.body.data).toHaveLength(1);
      expect(statusRes.body.data[0].id).toBe(recentOrder.payment!.id);
      expect(statusRes.body.data[0].order.user.email).toBe(buyer.user.email);

      const dateRes = await request(app)
        .get('/api/admin/payments?from=2026-12-01&to=2026-12-15')
        .set('Authorization', `Bearer ${admin.token}`);
      expect(dateRes.status).toBe(200);
      expect(dateRes.body.data).toHaveLength(1);
      expect(dateRes.body.data[0].id).toBe(recentOrder.payment!.id);
      expect(dateRes.body.meta).toEqual({ total: 1, page: 1, limit: 10, pages: 1 });
    });
  });
});
