import { describe, it, expect, beforeEach, afterAll, vi } from 'vitest';
import request from 'supertest';
import { prisma, resetDb, createUser, createProduct } from './helpers';
import app from '../src/app';
import { client as paypalClient } from '../src/lib/paypal';

describe('Backend characterization tests (current JS behavior)', () => {
  let executeSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(async () => {
    await resetDb();
    vi.restoreAllMocks();
    executeSpy = vi.spyOn(paypalClient, 'execute');
  });

  afterAll(async () => {
    vi.restoreAllMocks();
    await prisma.$disconnect();
  });

  it('GET /api-docs serves Swagger UI with 200', async () => {
    const res = await request(app).get('/api-docs/').redirects(1);
    expect(res.status).toBe(200);
    expect(res.text).toContain('Swagger UI');
  });

  it('register then login returns token', async () => {
    const registerRes = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Alice',
        email: 'alice@example.com',
        password: 'password123',
      });

    expect(registerRes.status).toBe(201);
    expect(registerRes.body.message).toBe('User registered successfully');
    expect(registerRes.body.data.user).toMatchObject({
      name: 'Alice',
      email: 'alice@example.com',
      role: 'user',
    });
    expect(typeof registerRes.body.data.accessToken).toBe('string');
    expect(registerRes.body.data.accessToken.length).toBeGreaterThan(0);

    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'alice@example.com',
        password: 'password123',
      });

    expect(loginRes.status).toBe(200);
    expect(loginRes.body.message).toBe('User logged in successfully');
    expect(loginRes.body.data.user).toMatchObject({
      name: 'Alice',
      email: 'alice@example.com',
      role: 'user',
    });
    expect(typeof loginRes.body.data.accessToken).toBe('string');
    expect(loginRes.body.data.accessToken.length).toBeGreaterThan(0);
  });

  it('GET /api/user/me needs bearer token (401 without)', async () => {
    const unauthRes = await request(app).get('/api/user/me');
    expect(unauthRes.status).toBe(401);

    const { user, token } = await createUser();
    const authRes = await request(app)
      .get('/api/user/me')
      .set('Authorization', `Bearer ${token}`);

    expect(authRes.status).toBe(200);
    expect(authRes.body.message).toBe('User profile');
    expect(authRes.body.data).toMatchObject({
      id: user.id,
      name: user.name,
      email: user.email,
      role: 'user',
    });
  });

  it('non-admin gets 403 on GET /api/orders', async () => {
    const { token } = await createUser({ role: 'user' });

    const res = await request(app)
      .get('/api/orders')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(403);
  });

  it('GET /api/products paginates with meta', async () => {
    await createProduct({ name: 'Product A', price: 10 });
    await createProduct({ name: 'Product B', price: 20 });
    await createProduct({ name: 'Product C', price: 30 });

    const res = await request(app).get('/api/products?page=2&limit=2');

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.meta).toEqual({
      total: 3,
      page: 2,
      limit: 2,
      pages: 2,
    });
  });

  it('cart add → update → remove', async () => {
    const { token } = await createUser();
    const product = await createProduct({ price: 25, stock: 10 });

    // Add
    const addRes = await request(app)
      .post('/api/cart/add')
      .set('Authorization', `Bearer ${token}`)
      .send({ productId: product.id, quantity: 2 });

    expect(addRes.status).toBe(200);
    expect(addRes.body.data.quantity).toBe(2);
    const cartItemId = addRes.body.data.id;

    // Update
    const updateRes = await request(app)
      .put(`/api/cart/update/${cartItemId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ quantity: 4 });

    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.quantity).toBe(4);

    // Verify cart total
    const getCartRes = await request(app)
      .get('/api/cart')
      .set('Authorization', `Bearer ${token}`);

    expect(getCartRes.status).toBe(200);
    expect(getCartRes.body.data.items).toHaveLength(1);
    expect(getCartRes.body.data.subtotal).toBe(100);

    // Remove
    const removeRes = await request(app)
      .delete(`/api/cart/remove/${cartItemId}`)
      .set('Authorization', `Bearer ${token}`);

    expect(removeRes.status).toBe(200);

    const emptyCartRes = await request(app)
      .get('/api/cart')
      .set('Authorization', `Bearer ${token}`);

    expect(emptyCartRes.status).toBe(200);
    expect(emptyCartRes.body.data.items).toHaveLength(0);
    expect(emptyCartRes.body.data.subtotal).toBe(0);
  });

  it('POST /api/orders from cart creates order, decrements stock, clears cart', async () => {
    const { user, token } = await createUser();
    const product = await createProduct({ price: 15, stock: 5 });
    const address = await prisma.address.create({
      data: {
        userId: user.id,
        fullName: user.name,
        phone: '+1-555-0100',
        line1: '123 Main St',
        city: 'Austin',
        state: 'TX',
        postalCode: '78701',
        country: 'US',
      },
    });

    await request(app)
      .post('/api/cart/add')
      .set('Authorization', `Bearer ${token}`)
      .send({ productId: product.id, quantity: 2 });

    const orderRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({ addressId: address.id });

    expect(orderRes.status).toBe(201);
    expect(orderRes.body.message).toBe('Order created successfully');
    expect(orderRes.body.data).toMatchObject({
      userId: user.id,
      totalPrice: 30,
      status: 'pending',
    });

    const updatedProduct = await prisma.product.findUnique({ where: { id: product.id } });
    expect(updatedProduct?.stock).toBe(3);

    const remainingCart = await prisma.cartItem.findMany({ where: { userId: user.id } });
    expect(remainingCart).toHaveLength(0);
  });

  it('order with qty > stock is rejected and stock unchanged', async () => {
    const { user, token } = await createUser();
    const product = await createProduct({ price: 20, stock: 5 });
    const address = await prisma.address.create({
      data: {
        userId: user.id,
        fullName: user.name,
        phone: '+1-555-0100',
        line1: '123 Main St',
        city: 'Austin',
        state: 'TX',
        postalCode: '78701',
        country: 'US',
      },
    });

    await request(app)
      .post('/api/cart/add')
      .set('Authorization', `Bearer ${token}`)
      .send({ productId: product.id, quantity: 3 });

    // Stock drops below cart quantity before checkout
    await prisma.product.update({
      where: { id: product.id },
      data: { stock: 2 },
    });

    const orderRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({ addressId: address.id });

    expect(orderRes.status).toBe(409);
    expect(orderRes.body.message).toMatch(/Insufficient stock/i);

    const dbProduct = await prisma.product.findUnique({ where: { id: product.id } });
    expect(dbProduct?.stock).toBe(2);

    const orders = await prisma.order.findMany({ where: { userId: user.id } });
    expect(orders).toHaveLength(0);
  });

  it('payment initiate returns approval url (mocked)', async () => {
    const { user, token } = await createUser();
    const order = await prisma.order.create({
      data: {
        userId: user.id,
        subtotal: 49.99,
        totalPrice: 49.99,
        shippingAddress: {},
        status: 'pending',
      },
    });

    executeSpy.mockResolvedValueOnce({
      result: {
        id: 'PAYPAL-ORDER-123',
        links: [
          { rel: 'self', href: 'https://api.sandbox.paypal.com/v2/checkout/orders/PAYPAL-ORDER-123' },
          { rel: 'approve', href: 'https://www.sandbox.paypal.com/checkoutnow?token=PAYPAL-ORDER-123' },
        ],
      },
    });

    const res = await request(app)
      .post('/api/checkout/payment')
      .set('Authorization', `Bearer ${token}`)
      .send({ orderId: order.id });

    expect(res.status).toBe(200);
    expect(res.body.message).toBe('Payment initiated successfully');
    expect(res.body.data).toMatchObject({
      transactionId: 'PAYPAL-ORDER-123',
      approvalUrl: 'https://www.sandbox.paypal.com/checkoutnow?token=PAYPAL-ORDER-123',
    });
    expect(executeSpy).toHaveBeenCalledTimes(1);

    const payment = await prisma.payment.findUnique({ where: { orderId: order.id } });
    expect(payment).toMatchObject({
      orderId: order.id,
      userId: user.id,
      status: 'pending',
      transactionId: 'PAYPAL-ORDER-123',
    });
  });

  it('payment capture marks order paid (mocked)', async () => {
    const { user, token } = await createUser();
    const order = await prisma.order.create({
      data: {
        userId: user.id,
        subtotal: 49.99,
        totalPrice: 49.99,
        shippingAddress: {},
        status: 'pending',
      },
    });
    await prisma.payment.create({
      data: {
        orderId: order.id,
        userId: user.id,
        amount: 49.99,
        status: 'pending',
        transactionId: 'PAYPAL-ORDER-456',
      },
    });

    executeSpy.mockResolvedValueOnce({
      result: {
        id: 'PAYPAL-ORDER-456',
        status: 'COMPLETED',
      },
    });

    const res = await request(app)
      .post('/api/checkout/payment/capture')
      .set('Authorization', `Bearer ${token}`)
      .send({ transactionId: 'PAYPAL-ORDER-456' });

    expect(res.status).toBe(200);
    expect(res.body.message).toBe('Payment captured successfully');
    expect(res.body.data).toMatchObject({
      transactionId: 'PAYPAL-ORDER-456',
      status: 'completed',
    });
    expect(res.body.data.order.status).toBe('paid');
    expect(executeSpy).toHaveBeenCalledTimes(1);

    const updatedOrder = await prisma.order.findUnique({ where: { id: order.id } });
    expect(updatedOrder?.status).toBe('paid');
  });

  // Fixed in B9: payment-history.routes.ts now registers GET /user before GET /:id.
  it('GET /api/payments/user returns user payment history', async () => {
    const { token } = await createUser({ role: 'user' });

    const res = await request(app)
      .get('/api/payments/user')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
  });
});
