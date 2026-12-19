import { describe, it, expect, beforeEach, afterAll, vi } from 'vitest';
import request from 'supertest';
import {
  prisma,
  resetDb,
  createUser,
  createProduct,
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

describe('Task B9 integration tests (depends on B7 transitionOrder & adjustStock)', () => {
  beforeEach(async () => {
    await resetDb();
    executeMock.mockReset();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('capture via { orderId } marks payment completed, stores captureId, transitions order pending->paid with one OrderStatusEvent', async () => {
    const { user, token } = await createUser();
    const { order } = await createTestOrder({
      userId: user.id,
      status: 'pending',
      payment: {
        status: 'pending',
        transactionId: 'PP-CAP-1',
        paypalOrderId: 'PP-CAP-1',
      },
    });

    executeMock.mockResolvedValueOnce({
      result: {
        id: 'PP-CAP-1',
        status: 'COMPLETED',
        purchase_units: [
          {
            payments: {
              captures: [{ id: 'CAP-ID-1', status: 'COMPLETED' }],
            },
          },
        ],
      },
    });

    const res = await request(app)
      .post('/api/checkout/payment/capture')
      .set('Authorization', `Bearer ${token}`)
      .send({ orderId: order.id });

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      orderId: order.id,
      status: 'completed',
      paypalOrderId: 'PP-CAP-1',
      captureId: 'CAP-ID-1',
    });

    const dbOrder = await prisma.order.findUnique({ where: { id: order.id } });
    expect(dbOrder?.status).toBe('paid');

    const events = await prisma.orderStatusEvent.findMany({
      where: { orderId: order.id },
      orderBy: { createdAt: 'asc' },
    });
    expect(events).toHaveLength(2);
    expect(events[1]).toMatchObject({
      fromStatus: 'pending',
      toStatus: 'paid',
    });
  });

  it('capture called twice produces one pending->paid status event and payment stays completed', async () => {
    const { user, token } = await createUser();
    const { order } = await createTestOrder({
      userId: user.id,
      status: 'pending',
      payment: {
        status: 'pending',
        transactionId: 'PP-CAP-TWICE',
        paypalOrderId: 'PP-CAP-TWICE',
      },
    });

    executeMock.mockResolvedValueOnce({
      result: {
        id: 'PP-CAP-TWICE',
        status: 'COMPLETED',
        purchase_units: [{ payments: { captures: [{ id: 'CAP-TWICE', status: 'COMPLETED' }] } }],
      },
    });

    const first = await request(app)
      .post('/api/checkout/payment/capture')
      .set('Authorization', `Bearer ${token}`)
      .send({ orderId: order.id });
    expect(first.status).toBe(200);

    const second = await request(app)
      .post('/api/checkout/payment/capture')
      .set('Authorization', `Bearer ${token}`)
      .send({ orderId: order.id });
    expect(second.status).toBe(200);
    expect(second.body.data.status).toBe('completed');
    expect(executeMock).toHaveBeenCalledTimes(1);

    const events = await prisma.orderStatusEvent.findMany({ where: { orderId: order.id } });
    expect(events.filter((e) => e.toStatus === 'paid')).toHaveLength(1);
  });

  it('GET /api/checkout/payment/status?token= marks order paid via markOrderPaid when PayPal returns COMPLETED', async () => {
    const { user } = await createUser();
    const { order } = await createTestOrder({
      userId: user.id,
      status: 'pending',
      payment: {
        status: 'pending',
        transactionId: 'PP-STAT-COMP',
        paypalOrderId: 'PP-STAT-COMP',
      },
    });

    executeMock.mockResolvedValueOnce({
      result: {
        id: 'PP-STAT-COMP',
        status: 'COMPLETED',
        purchase_units: [{ payments: { captures: [{ id: 'CAP-STAT-1', status: 'COMPLETED' }] } }],
      },
    });

    const res = await request(app).get('/api/checkout/payment/status?token=PP-STAT-COMP');
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      orderId: order.id,
      status: 'completed',
      paypalStatus: 'COMPLETED',
      captureId: 'CAP-STAT-1',
    });

    const dbOrder = await prisma.order.findUnique({ where: { id: order.id } });
    expect(dbOrder?.status).toBe('paid');
    const events = await prisma.orderStatusEvent.findMany({ where: { orderId: order.id } });
    expect(events.filter((e) => e.toStatus === 'paid')).toHaveLength(1);
  });

  it('webhook PAYMENT.CAPTURE.COMPLETED after capture already paid adds no new status event', async () => {
    const { user, token } = await createUser();
    const { order } = await createTestOrder({
      userId: user.id,
      status: 'pending',
      payment: {
        status: 'pending',
        transactionId: 'PP-WH-AFTER-CAP',
        paypalOrderId: 'PP-WH-AFTER-CAP',
      },
    });

    executeMock.mockResolvedValueOnce({
      result: {
        id: 'PP-WH-AFTER-CAP',
        status: 'COMPLETED',
        purchase_units: [{ payments: { captures: [{ id: 'CAP-SHARED-1', status: 'COMPLETED' }] } }],
      },
    });

    const capRes = await request(app)
      .post('/api/checkout/payment/capture')
      .set('Authorization', `Bearer ${token}`)
      .send({ orderId: order.id });
    expect(capRes.status).toBe(200);

    const payload = buildWebhookPayload({
      id: 'WH-COMP-AFTER-CAP',
      eventType: 'PAYMENT.CAPTURE.COMPLETED',
      resource: {
        id: 'CAP-SHARED-1',
        supplementary_data: { related_ids: { order_id: 'PP-WH-AFTER-CAP' } },
      },
    });

    executeMock.mockResolvedValueOnce({
      result: { verification_status: 'SUCCESS' },
    });

    const whRes = await request(app)
      .post('/api/webhooks/paypal')
      .set('Content-Type', 'application/json')
      .set(buildPayPalWebhookHeaders())
      .send(JSON.stringify(payload));
    expect(whRes.status).toBe(200);

    const paidEvents = await prisma.orderStatusEvent.findMany({
      where: { orderId: order.id, toStatus: 'paid' },
    });
    expect(paidEvents).toHaveLength(1);
  });

  it('concurrent capture and webhook COMPLETED result in exactly one pending->paid status event', async () => {
    const { user, token } = await createUser();
    const { order } = await createTestOrder({
      userId: user.id,
      status: 'pending',
      payment: {
        status: 'pending',
        transactionId: 'PP-RACE-1',
        paypalOrderId: 'PP-RACE-1',
      },
    });

    const payload = buildWebhookPayload({
      id: 'WH-RACE-1',
      eventType: 'PAYMENT.CAPTURE.COMPLETED',
      resource: {
        id: 'CAP-RACE-1',
        supplementary_data: { related_ids: { order_id: 'PP-RACE-1' } },
      },
    });

    executeMock.mockImplementation(async (req: unknown) => {
      const r = req as { path?: string };
      if (r.path?.includes('verify-webhook-signature')) {
        return { result: { verification_status: 'SUCCESS' } };
      }
      return {
        result: {
          id: 'PP-RACE-1',
          status: 'COMPLETED',
          purchase_units: [{ payments: { captures: [{ id: 'CAP-RACE-1', status: 'COMPLETED' }] } }],
        },
      };
    });

    const [capRes, whRes] = await Promise.all([
      request(app)
        .post('/api/checkout/payment/capture')
        .set('Authorization', `Bearer ${token}`)
        .send({ orderId: order.id }),
      request(app)
        .post('/api/webhooks/paypal')
        .set('Content-Type', 'application/json')
        .set(buildPayPalWebhookHeaders())
        .send(JSON.stringify(payload)),
    ]);

    expect(capRes.status).toBe(200);
    expect(whRes.status).toBe(200);

    const dbOrder = await prisma.order.findUnique({ where: { id: order.id } });
    expect(dbOrder?.status).toBe('paid');

    const paidEvents = await prisma.orderStatusEvent.findMany({
      where: { orderId: order.id, toStatus: 'paid' },
    });
    expect(paidEvents).toHaveLength(1);
  });

  it('same webhook COMPLETED event id delivered twice → second is 200 no-op', async () => {
    const { user } = await createUser();
    const { order } = await createTestOrder({
      userId: user.id,
      status: 'pending',
      payment: {
        status: 'pending',
        transactionId: 'PP-WH-DUP',
        paypalOrderId: 'PP-WH-DUP',
      },
    });

    const payload = buildWebhookPayload({
      id: 'WH-DUP-COMP-1',
      eventType: 'PAYMENT.CAPTURE.COMPLETED',
      resource: {
        id: 'CAP-DUP-1',
        supplementary_data: { related_ids: { order_id: 'PP-WH-DUP' } },
      },
    });

    executeMock.mockResolvedValue({
      result: { verification_status: 'SUCCESS' },
    });

    const res1 = await request(app)
      .post('/api/webhooks/paypal')
      .set('Content-Type', 'application/json')
      .set(buildPayPalWebhookHeaders())
      .send(JSON.stringify(payload));
    expect(res1.status).toBe(200);

    const res2 = await request(app)
      .post('/api/webhooks/paypal')
      .set('Content-Type', 'application/json')
      .set(buildPayPalWebhookHeaders())
      .send(JSON.stringify(payload));
    expect(res2.status).toBe(200);

    const dbOrder = await prisma.order.findUnique({ where: { id: order.id } });
    expect(dbOrder?.status).toBe('paid');
    expect(await prisma.orderStatusEvent.count({ where: { orderId: order.id, toStatus: 'paid' } })).toBe(1);
    expect(await prisma.webhookEvent.count({ where: { id: 'WH-DUP-COMP-1' } })).toBe(1);
  });

  it('webhook PAYMENT.CAPTURE.REFUNDED on paid order transitions order and payment to refunded', async () => {
    const { user } = await createUser();
    const { order } = await createTestOrder({
      userId: user.id,
      status: 'paid',
      payment: {
        status: 'completed',
        transactionId: 'PP-WH-REF-PAID',
        paypalOrderId: 'PP-WH-REF-PAID',
        captureId: 'CAP-WH-REF-PAID',
      },
    });

    const payload = buildWebhookPayload({
      id: 'WH-REF-PAID-1',
      eventType: 'PAYMENT.CAPTURE.REFUNDED',
      resource: {
        id: 'REFUND-PP-1',
        capture_id: 'CAP-WH-REF-PAID',
        supplementary_data: { related_ids: { order_id: 'PP-WH-REF-PAID' } },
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
    const dbOrder = await prisma.order.findUnique({ where: { id: order.id } });
    expect(dbOrder?.status).toBe('refunded');
    const dbPayment = await prisma.payment.findUnique({ where: { orderId: order.id } });
    expect(dbPayment?.status).toBe('refunded');
  });

  it('admin refund calls PayPal once with captureId, sets payment/order refunded, restocks when restock=true, and rejects second refund with 409', async () => {
    const { user } = await createUser();
    const { user: adminUser, token: adminToken } = await createUser({ role: 'admin' });
    const simpleProduct = await createProduct({ name: 'Mug', price: 15, stock: 5 });
    const variantProduct = await createProduct({ name: 'Shirt', price: 30, stock: 0 });
    const variant = await prisma.productVariant.create({
      data: {
        productId: variantProduct.id,
        name: 'Medium',
        stock: 2,
      },
    });

    const { order } = await createTestOrder({
      userId: user.id,
      status: 'paid',
      items: [
        { productId: simpleProduct.id, name: 'Mug', unitPrice: 15, quantity: 3 },
        {
          productId: variantProduct.id,
          variantId: variant.id,
          name: 'Shirt',
          variantName: 'Medium',
          unitPrice: 30,
          quantity: 4,
        },
      ],
      payment: {
        status: 'completed',
        transactionId: 'PP-REF-1',
        paypalOrderId: 'PP-REF-1',
        captureId: 'CAP-TO-REFUND-1',
      },
    });

    executeMock.mockResolvedValueOnce({
      result: { id: 'PAYPAL-REFUND-1', status: 'COMPLETED' },
    });

    const res = await request(app)
      .post(`/api/admin/orders/${order.id}/refund`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Customer request', restock: true });

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('refunded');
    expect(executeMock).toHaveBeenCalledTimes(1);
    const refundCallArg = executeMock.mock.calls[0][0] as { path?: string };
    expect(refundCallArg.path).toContain('CAP-TO-REFUND-1');

    const dbPayment = await prisma.payment.findUnique({ where: { orderId: order.id } });
    expect(dbPayment?.status).toBe('refunded');

    const dbSimple = await prisma.product.findUnique({ where: { id: simpleProduct.id } });
    expect(dbSimple?.stock).toBe(8);
    const dbVariant = await prisma.productVariant.findUnique({ where: { id: variant.id } });
    expect(dbVariant?.stock).toBe(6);

    const movements = await prisma.stockMovement.findMany({ where: { refId: order.id } });
    expect(movements).toHaveLength(2);
    expect(movements.every((m) => m.reason === 'refund')).toBe(true);

    const auditRow = await prisma.auditLog.findFirst({
      where: { entity: 'order', entityId: order.id, action: 'refund' },
    });
    expect(auditRow?.actorId).toBe(adminUser.id);

    // Second refund request -> 409, PayPal NOT called again
    const secondRes = await request(app)
      .post(`/api/admin/orders/${order.id}/refund`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Duplicate', restock: true });

    expect(secondRes.status).toBe(409);
    expect(executeMock).toHaveBeenCalledTimes(1);
  });

  it('admin refund with restock=false writes zero StockMovement rows and keeps stock unchanged', async () => {
    const { user } = await createUser();
    const { token: adminToken } = await createUser({ role: 'admin' });
    const product = await createProduct({ name: 'Digital Item', price: 20, stock: 5 });

    const { order } = await createTestOrder({
      userId: user.id,
      status: 'delivered',
      items: [{ productId: product.id, name: 'Digital Item', unitPrice: 20, quantity: 2 }],
      payment: {
        status: 'completed',
        transactionId: 'PP-REF-NOREST',
        paypalOrderId: 'PP-REF-NOREST',
        captureId: 'CAP-NOREST-1',
      },
    });

    executeMock.mockResolvedValueOnce({
      result: { id: 'PAYPAL-REFUND-2', status: 'COMPLETED' },
    });

    const res = await request(app)
      .post(`/api/admin/orders/${order.id}/refund`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Opened item', restock: false });

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('refunded');

    const dbProduct = await prisma.product.findUnique({ where: { id: product.id } });
    expect(dbProduct?.stock).toBe(5);
    expect(await prisma.stockMovement.count({ where: { refId: order.id } })).toBe(0);
  });
});
