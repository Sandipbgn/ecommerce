import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/app';
import {
  prisma,
  resetDb,
  createUser,
  createProduct,
  createVariant,
  createAddress,
  createCategory,
} from './helpers-b7';
import { createOrderFromCart, expirePendingOrders } from '../src/services/orders';

describe('Task B7 orders & expiry job', () => {
  beforeEach(async () => {
    await resetDb();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('order snapshots name/sku/unitPrice/address so later changes do not alter it', async () => {
    const { user, token } = await createUser();
    const address = await createAddress(user.id, {
      fullName: 'Alice Snapshot',
      line1: '100 First St',
    });
    const product = await prisma.product.create({
      data: {
        name: 'Original Name',
        slug: 'original-name',
        description: 'Desc',
        price: 40,
        sku: 'PROD-ORIG',
        stock: 0,
        categoryId: (await createCategory()).id,
        imageUrl: 'http://localhost:3030/storage/uploads/orig.jpg',
      },
    });
    const variant = await createVariant(product.id, {
      name: 'Black / M',
      sku: 'VAR-ORIG',
      price: 45,
      stock: 5,
    });

    await request(app)
      .post('/api/cart/add')
      .set('Authorization', `Bearer ${token}`)
      .send({ productId: product.id, variantId: variant.id, quantity: 2 });

    const orderRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({ addressId: address.id });

    expect(orderRes.status).toBe(201);
    const orderId = orderRes.body.data.id as string;
    expect(orderRes.body.data.subtotal).toBe(90);
    expect(orderRes.body.data.totalPrice).toBe(90);
    expect(orderRes.body.data.items).toHaveLength(1);
    expect(orderRes.body.data.items[0]).toMatchObject({
      productId: product.id,
      variantId: variant.id,
      name: 'Original Name',
      variantName: 'Black / M',
      sku: 'VAR-ORIG',
      imageUrl: 'http://localhost:3030/storage/uploads/orig.jpg',
      unitPrice: 45,
      quantity: 2,
      lineTotal: 90,
    });
    expect(orderRes.body.data.shippingAddress).toMatchObject({
      fullName: 'Alice Snapshot',
      line1: '100 First St',
    });

    // Mutate product, variant, and delete address after order creation
    await prisma.product.update({
      where: { id: product.id },
      data: { name: 'Renamed Product', price: 999 },
    });
    await prisma.productVariant.update({
      where: { id: variant.id },
      data: { name: 'Renamed Variant', price: 888, sku: 'VAR-NEW' },
    });
    await prisma.address.delete({ where: { id: address.id } });

    const detailRes = await request(app)
      .get(`/api/orders/${orderId}`)
      .set('Authorization', `Bearer ${token}`);

    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.items[0]).toMatchObject({
      name: 'Original Name',
      variantName: 'Black / M',
      sku: 'VAR-ORIG',
      unitPrice: 45,
      lineTotal: 90,
    });
    expect(detailRes.body.data.shippingAddress).toMatchObject({
      fullName: 'Alice Snapshot',
      line1: '100 First St',
    });
  });

  it('order creates first status event null→pending', async () => {
    const { user, token } = await createUser();
    const address = await createAddress(user.id);
    const product = await createProduct({ price: 25, stock: 5 });

    await request(app)
      .post('/api/cart/add')
      .set('Authorization', `Bearer ${token}`)
      .send({ productId: product.id, quantity: 1 });

    const orderRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({ addressId: address.id });

    expect(orderRes.status).toBe(201);
    const orderId = orderRes.body.data.id as string;

    const events = await prisma.orderStatusEvent.findMany({ where: { orderId } });
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      orderId,
      fromStatus: null,
      toStatus: 'pending',
      actorId: user.id,
    });
  });

  it('order decrements variant stock and writes StockMovement(order)', async () => {
    const { user, token } = await createUser();
    const address = await createAddress(user.id);
    const product = await createProduct({ price: 30, stock: 0 });
    const variant = await createVariant(product.id, { name: 'Red', stock: 7 });

    await request(app)
      .post('/api/cart/add')
      .set('Authorization', `Bearer ${token}`)
      .send({ productId: product.id, variantId: variant.id, quantity: 3 });

    const orderRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({ addressId: address.id });

    expect(orderRes.status).toBe(201);
    const orderId = orderRes.body.data.id as string;

    const updatedVariant = await prisma.productVariant.findUniqueOrThrow({
      where: { id: variant.id },
    });
    expect(updatedVariant.stock).toBe(4);

    const movements = await prisma.stockMovement.findMany({
      where: { productId: product.id, variantId: variant.id },
    });
    expect(movements).toHaveLength(1);
    expect(movements[0]).toMatchObject({
      delta: -3,
      reason: 'order',
      refId: orderId,
      actorId: user.id,
    });
  });

  it('two concurrent createOrderFromCart for the last unit: exactly one succeeds, one 409, stock 0', async () => {
    const userA = await createUser();
    const userB = await createUser();
    const addrA = await createAddress(userA.user.id);
    const addrB = await createAddress(userB.user.id);
    const product = await createProduct({ name: 'Last Unit Watch', price: 100, stock: 1 });

    await prisma.cartItem.createMany({
      data: [
        { userId: userA.user.id, productId: product.id, quantity: 1 },
        { userId: userB.user.id, productId: product.id, quantity: 1 },
      ],
    });

    const results = await Promise.allSettled([
      createOrderFromCart(userA.user.id, { addressId: addrA.id }),
      createOrderFromCart(userB.user.id, { addressId: addrB.id }),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter(
      (r): r is PromiseRejectedResult => r.status === 'rejected',
    );

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0].reason).toMatchObject({
      status: 409,
      message: expect.stringContaining('Last Unit Watch'),
    });

    const dbProduct = await prisma.product.findUniqueOrThrow({ where: { id: product.id } });
    expect(dbProduct.stock).toBe(0);

    const orders = await prisma.order.findMany();
    expect(orders).toHaveLength(1);

    const movements = await prisma.stockMovement.findMany({ where: { productId: product.id } });
    expect(movements).toHaveLength(1);
    expect(movements[0].delta).toBe(-1);
  });

  it('order whose product was deactivated after add-to-cart → 409 naming the product, nothing changed', async () => {
    const { user, token } = await createUser();
    const address = await createAddress(user.id);
    const product = await createProduct({ name: 'Discontinued Lamp', price: 50, stock: 6 });

    await request(app)
      .post('/api/cart/add')
      .set('Authorization', `Bearer ${token}`)
      .send({ productId: product.id, quantity: 2 });

    await prisma.product.update({
      where: { id: product.id },
      data: { isActive: false },
    });

    const orderRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({ addressId: address.id });

    expect(orderRes.status).toBe(409);
    expect(orderRes.body.message).toContain('Discontinued Lamp');

    const dbProduct = await prisma.product.findUniqueOrThrow({ where: { id: product.id } });
    expect(dbProduct.stock).toBe(6);
    expect(await prisma.order.count()).toBe(0);
    expect(await prisma.cartItem.count({ where: { userId: user.id } })).toBe(1);
  });

  it('order with price changed after add uses new price', async () => {
    const { user, token } = await createUser();
    const address = await createAddress(user.id);
    const product = await createProduct({ price: 20, stock: 5 });

    await request(app)
      .post('/api/cart/add')
      .set('Authorization', `Bearer ${token}`)
      .send({ productId: product.id, quantity: 3 });

    await prisma.product.update({
      where: { id: product.id },
      data: { price: 35 },
    });

    const orderRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({ addressId: address.id });

    expect(orderRes.status).toBe(201);
    expect(orderRes.body.data.subtotal).toBe(105);
    expect(orderRes.body.data.totalPrice).toBe(105);
    expect(orderRes.body.data.items[0].unitPrice).toBe(35);
    expect(orderRes.body.data.items[0].lineTotal).toBe(105);
  });

  it('empty cart returns 400 and addressId of another user returns 404', async () => {
    const userA = await createUser();
    const userB = await createUser();
    const addrA = await createAddress(userA.user.id);
    const addrB = await createAddress(userB.user.id);

    const emptyRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ addressId: addrA.id });
    expect(emptyRes.status).toBe(400);

    const product = await createProduct({ price: 15, stock: 5 });
    await request(app)
      .post('/api/cart/add')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ productId: product.id, quantity: 1 });

    const wrongAddrRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ addressId: addrB.id });
    expect(wrongAddrRes.status).toBe(404);
    expect(await prisma.order.count()).toBe(0);
  });

  it('cancel pending restocks and writes cancel movement', async () => {
    const { user, token } = await createUser();
    const address = await createAddress(user.id);
    const product = await createProduct({ price: 25, stock: 0 });
    const variant = await createVariant(product.id, { name: 'Blue', stock: 5 });

    await request(app)
      .post('/api/cart/add')
      .set('Authorization', `Bearer ${token}`)
      .send({ productId: product.id, variantId: variant.id, quantity: 2 });

    const orderRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({ addressId: address.id });
    const orderId = orderRes.body.data.id as string;

    expect((await prisma.productVariant.findUniqueOrThrow({ where: { id: variant.id } })).stock).toBe(
      3,
    );

    const cancelRes = await request(app)
      .post(`/api/orders/${orderId}/cancel`)
      .set('Authorization', `Bearer ${token}`);

    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data.status).toBe('cancelled');

    expect((await prisma.productVariant.findUniqueOrThrow({ where: { id: variant.id } })).stock).toBe(
      5,
    );

    const movements = await prisma.stockMovement.findMany({
      where: { refId: orderId },
      orderBy: { createdAt: 'asc' },
    });
    expect(movements).toHaveLength(2);
    expect(movements[1]).toMatchObject({
      productId: product.id,
      variantId: variant.id,
      delta: 2,
      reason: 'cancel',
      refId: orderId,
      actorId: user.id,
    });

    const events = await prisma.orderStatusEvent.findMany({
      where: { orderId },
      orderBy: { createdAt: 'asc' },
    });
    expect(events).toHaveLength(2);
    expect(events[1]).toMatchObject({
      fromStatus: 'pending',
      toStatus: 'cancelled',
      actorId: user.id,
    });
  });

  it("user cannot cancel paid order (409) and cannot cancel someone else's order (404)", async () => {
    const owner = await createUser();
    const stranger = await createUser();
    const address = await createAddress(owner.user.id);
    const product = await createProduct({ price: 20, stock: 5 });

    await request(app)
      .post('/api/cart/add')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ productId: product.id, quantity: 1 });

    const orderRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ addressId: address.id });
    const orderId = orderRes.body.data.id as string;

    const strangerRes = await request(app)
      .post(`/api/orders/${orderId}/cancel`)
      .set('Authorization', `Bearer ${stranger.token}`);
    expect(strangerRes.status).toBe(404);

    await prisma.order.update({ where: { id: orderId }, data: { status: 'paid' } });

    const paidCancelRes = await request(app)
      .post(`/api/orders/${orderId}/cancel`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(paidCancelRes.status).toBe(409);
  });

  it('admin status paid→shipped→delivered ok, shipped→pending 409, pending→shipped 409, writes audit log', async () => {
    const admin = await createUser({ role: 'admin' });
    const customer = await createUser({ role: 'user' });
    const address = await createAddress(customer.user.id);
    const product = await createProduct({ price: 50, stock: 5 });

    await request(app)
      .post('/api/cart/add')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ productId: product.id, quantity: 1 });

    const orderRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ addressId: address.id });
    const orderId = orderRes.body.data.id as string;

    // Non-admin rejected
    const forbidden = await request(app)
      .put(`/api/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ status: 'cancelled' });
    expect(forbidden.status).toBe(403);

    // pending -> shipped -> 409
    const pendingToShipped = await request(app)
      .put(`/api/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ status: 'shipped' });
    expect(pendingToShipped.status).toBe(409);

    // Simulate payment capture moving order to paid
    await prisma.order.update({ where: { id: orderId }, data: { status: 'paid' } });

    const paidToShipped = await request(app)
      .put(`/api/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ status: 'shipped', note: 'Dispatched' });
    expect(paidToShipped.status).toBe(200);
    expect(paidToShipped.body.data.status).toBe('shipped');

    // shipped -> pending -> 400 or 409 (pending not in admin status choices -> 400, and transition invalid)
    const shippedToPending = await request(app)
      .put(`/api/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ status: 'pending' });
    expect([400, 409]).toContain(shippedToPending.status);

    // shipped -> cancelled -> 409
    const shippedToCancelled = await request(app)
      .put(`/api/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ status: 'cancelled' });
    expect(shippedToCancelled.status).toBe(409);

    // shipped -> delivered -> 200
    const shippedToDelivered = await request(app)
      .put(`/api/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ status: 'delivered', note: 'Signed at door' });
    expect(shippedToDelivered.status).toBe(200);
    expect(shippedToDelivered.body.data.status).toBe('delivered');

    const auditRows = await prisma.auditLog.findMany({
      where: { entity: 'order', entityId: orderId },
    });
    expect(auditRows.length).toBeGreaterThanOrEqual(2);

    // Admin cancelling a pending order via status endpoint restocks and notes
    await request(app)
      .post('/api/cart/add')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ productId: product.id, quantity: 2 });
    const pendingRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ addressId: address.id });
    const pendingOrderId = pendingRes.body.data.id as string;
    expect((await prisma.product.findUniqueOrThrow({ where: { id: product.id } })).stock).toBe(2);

    const adminCancelRes = await request(app)
      .put(`/api/orders/${pendingOrderId}/status`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ status: 'cancelled', note: 'Customer requested cancel' });
    expect(adminCancelRes.status).toBe(200);
    expect(adminCancelRes.body.data.status).toBe('cancelled');
    expect((await prisma.product.findUniqueOrThrow({ where: { id: product.id } })).stock).toBe(4);
    expect(adminCancelRes.body.data.statusHistory[1]).toMatchObject({
      fromStatus: 'pending',
      toStatus: 'cancelled',
      note: 'Customer requested cancel',
      actorId: admin.user.id,
    });
  });

  it('expirePendingOrders cancels only pending orders older than TTL and restocks', async () => {
    const { user, token } = await createUser();
    const address = await createAddress(user.id);
    const product = await createProduct({ price: 30, stock: 10 });

    // Create 3 orders
    const createOne = async (): Promise<string> => {
      await request(app)
        .post('/api/cart/add')
        .set('Authorization', `Bearer ${token}`)
        .send({ productId: product.id, quantity: 2 });
      const res = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${token}`)
        .send({ addressId: address.id });
      return res.body.data.id as string;
    };

    const expiredPendingId = await createOne();
    const oldPaidId = await createOne();
    const freshPendingId = await createOne();

    expect((await prisma.product.findUniqueOrThrow({ where: { id: product.id } })).stock).toBe(4);

    const oldDate = new Date(Date.now() - 2000 * 60_000); // 2000 mins ago (> default 1440)
    await prisma.order.update({
      where: { id: expiredPendingId },
      data: { createdAt: oldDate },
    });
    await prisma.order.update({
      where: { id: oldPaidId },
      data: { createdAt: oldDate, status: 'paid' },
    });

    const cancelledCount = await expirePendingOrders(new Date());
    expect(cancelledCount).toBe(1);

    expect((await prisma.order.findUniqueOrThrow({ where: { id: expiredPendingId } })).status).toBe(
      'cancelled',
    );
    expect((await prisma.order.findUniqueOrThrow({ where: { id: oldPaidId } })).status).toBe('paid');
    expect((await prisma.order.findUniqueOrThrow({ where: { id: freshPendingId } })).status).toBe(
      'pending',
    );
    expect((await prisma.product.findUniqueOrThrow({ where: { id: product.id } })).stock).toBe(6);

    const cancelMovements = await prisma.stockMovement.findMany({
      where: { refId: expiredPendingId, reason: 'cancel' },
    });
    expect(cancelMovements).toHaveLength(1);
    expect(cancelMovements[0].delta).toBe(2);
  });

  it('GET /api/orders supports admin filters, GET /api/orders/user returns own, GET /api/orders/:id includes relations', async () => {
    const admin = await createUser({ role: 'admin' });
    const alice = await createUser({ name: 'Alice', email: 'alice.orders@example.com' });
    const bob = await createUser({ name: 'Bob', email: 'bob.orders@example.com' });
    const aliceAddr = await createAddress(alice.user.id);
    const bobAddr = await createAddress(bob.user.id);
    const product = await createProduct({ price: 25, stock: 10 });

    await request(app)
      .post('/api/cart/add')
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ productId: product.id, quantity: 1 });
    const aliceOrderRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ addressId: aliceAddr.id });
    const aliceOrderId = aliceOrderRes.body.data.id as string;
    const aliceOrderNumber = aliceOrderRes.body.data.orderNumber as number;

    await request(app)
      .post('/api/cart/add')
      .set('Authorization', `Bearer ${bob.token}`)
      .send({ productId: product.id, quantity: 1 });
    const bobOrderRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${bob.token}`)
      .send({ addressId: bobAddr.id });
    const bobOrderId = bobOrderRes.body.data.id as string;

    await prisma.order.update({
      where: { id: bobOrderId },
      data: { status: 'paid', createdAt: new Date('2026-12-01T12:00:00.000Z') },
    });

    // User orders
    const aliceList = await request(app)
      .get('/api/orders/user')
      .set('Authorization', `Bearer ${alice.token}`);
    expect(aliceList.status).toBe(200);
    expect(aliceList.body.data).toHaveLength(1);
    expect(aliceList.body.data[0].id).toBe(aliceOrderId);
    expect(aliceList.body.data[0].items).toHaveLength(1);

    // Order detail (owner)
    const detail = await request(app)
      .get(`/api/orders/${aliceOrderId}`)
      .set('Authorization', `Bearer ${alice.token}`);
    expect(detail.status).toBe(200);
    expect(detail.body.data.items).toHaveLength(1);
    expect(Array.isArray(detail.body.data.payments)).toBe(true);
    expect(detail.body.data.statusHistory).toHaveLength(1);
    expect(detail.body.data.user).toMatchObject({
      name: 'Alice',
      email: 'alice.orders@example.com',
    });

    // Stranger cannot view order detail
    const forbiddenDetail = await request(app)
      .get(`/api/orders/${aliceOrderId}`)
      .set('Authorization', `Bearer ${bob.token}`);
    expect(forbiddenDetail.status).toBe(404);

    // Admin filter by status
    const paidRes = await request(app)
      .get('/api/orders?status=paid')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(paidRes.status).toBe(200);
    expect(paidRes.body.data).toHaveLength(1);
    expect(paidRes.body.data[0].id).toBe(bobOrderId);

    // Admin search by email
    const emailSearch = await request(app)
      .get('/api/orders?search=alice.orders')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(emailSearch.status).toBe(200);
    expect(emailSearch.body.data).toHaveLength(1);
    expect(emailSearch.body.data[0].id).toBe(aliceOrderId);

    // Admin search by orderNumber
    const numSearch = await request(app)
      .get(`/api/orders?search=${aliceOrderNumber}`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(numSearch.status).toBe(200);
    expect(numSearch.body.data).toHaveLength(1);
    expect(numSearch.body.data[0].id).toBe(aliceOrderId);

    // Admin date filter
    const dateSearch = await request(app)
      .get('/api/orders?from=2026-12-01&to=2026-12-02')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(dateSearch.status).toBe(200);
    expect(dateSearch.body.data).toHaveLength(1);
    expect(dateSearch.body.data[0].id).toBe(bobOrderId);
  });

  it('rejects couponCode with 400 and rolls back order/stock/cart when coupon is invalid or not enabled', async () => {
    const { user, token } = await createUser();
    const address = await createAddress(user.id);
    const product = await createProduct({ price: 50, stock: 5 });

    await request(app)
      .post('/api/cart/add')
      .set('Authorization', `Bearer ${token}`)
      .send({ productId: product.id, quantity: 2 });

    const res = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({ addressId: address.id, couponCode: 'INVALID_NONEXISTENT_CODE' });

    expect(res.status).toBe(400);
    expect((await prisma.product.findUniqueOrThrow({ where: { id: product.id } })).stock).toBe(5);
    expect(await prisma.order.count()).toBe(0);
    expect(await prisma.cartItem.count({ where: { userId: user.id } })).toBe(1);
  });
});
