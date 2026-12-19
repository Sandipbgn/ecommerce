import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import {
  prisma,
  Prisma,
  resetDb,
  createUser,
  createProduct,
  createCoupon,
  createAddress,
  addToCartDirect,
} from './helpers-b8';
import {
  createOrderFromCart,
  cancelOrder,
  transitionOrder,
  expirePendingOrders,
} from '../src/services/orders';
import { HttpError } from '../src/lib/http-error';

describe('Task B8 order-integration tests (requires B7 orders service)', () => {
  beforeEach(async () => {
    await resetDb();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('order with WELCOME10 stores couponCode, discountTotal, totalPrice = subtotal - discount, and CouponRedemption', async () => {
    const { user } = await createUser();
    const address = await createAddress(user.id);
    const product = await createProduct({ price: '50.00', stock: 10 });
    await addToCartDirect(user.id, product.id, 2); // subtotal = 100.00

    const coupon = await createCoupon({
      code: 'WELCOME10',
      type: 'percent',
      value: '10.00',
      minSubtotal: '20.00',
      usageLimit: 100,
      perUserLimit: 1,
    });

    const order = await createOrderFromCart(user.id, {
      addressId: address.id,
      couponCode: 'welcome10',
    });

    expect(order.couponCode).toBe('WELCOME10');
    expect(new Prisma.Decimal(order.subtotal).toFixed(2)).toBe('100.00');
    expect(new Prisma.Decimal(order.discountTotal).toFixed(2)).toBe('10.00');
    expect(new Prisma.Decimal(order.totalPrice).toFixed(2)).toBe('90.00');

    const dbCoupon = await prisma.coupon.findUniqueOrThrow({ where: { id: coupon.id } });
    expect(dbCoupon.usedCount).toBe(1);

    const redemption = await prisma.couponRedemption.findUnique({
      where: { orderId: order.id },
    });
    expect(redemption).not.toBeNull();
    expect(redemption?.couponId).toBe(coupon.id);
    expect(redemption?.userId).toBe(user.id);
    expect(new Prisma.Decimal(redemption!.amount).toFixed(2)).toBe('10.00');
  });

  it('usageLimit=1 with two concurrent createOrderFromCart calls → exactly one succeeds', async () => {
    const { user: user1 } = await createUser();
    const { user: user2 } = await createUser();
    const addr1 = await createAddress(user1.id);
    const addr2 = await createAddress(user2.id);

    const product = await createProduct({ price: '40.00', stock: 10 });
    await addToCartDirect(user1.id, product.id, 1);
    await addToCartDirect(user2.id, product.id, 1);

    const coupon = await createCoupon({
      code: 'ONLYONE',
      type: 'fixed',
      value: '10.00',
      usageLimit: 1,
    });

    const results = await Promise.allSettled([
      createOrderFromCart(user1.id, { addressId: addr1.id, couponCode: 'ONLYONE' }),
      createOrderFromCart(user2.id, { addressId: addr2.id, couponCode: 'ONLYONE' }),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);

    const err = (rejected[0] as PromiseRejectedResult).reason as HttpError;
    expect(err).toBeInstanceOf(HttpError);
    expect([400, 409]).toContain(err.status);

    const dbCoupon = await prisma.coupon.findUniqueOrThrow({ where: { id: coupon.id } });
    expect(dbCoupon.usedCount).toBe(1);

    const redemptions = await prisma.couponRedemption.findMany({ where: { couponId: coupon.id } });
    expect(redemptions).toHaveLength(1);

    // Stock should only be decremented for the one order that succeeded
    const dbProduct = await prisma.product.findUniqueOrThrow({ where: { id: product.id } });
    expect(dbProduct.stock).toBe(9);
  });

  it('cancelling a pending order deletes CouponRedemption and decrements usedCount', async () => {
    const { user } = await createUser();
    const address = await createAddress(user.id);
    const product = await createProduct({ price: '30.00', stock: 5 });
    await addToCartDirect(user.id, product.id, 1);

    const coupon = await createCoupon({
      code: 'REUSABLE1',
      type: 'fixed',
      value: '5.00',
      usageLimit: 1,
      perUserLimit: 1,
    });

    const order = await createOrderFromCart(user.id, {
      addressId: address.id,
      couponCode: 'REUSABLE1',
    });

    expect((await prisma.coupon.findUniqueOrThrow({ where: { id: coupon.id } })).usedCount).toBe(1);

    await cancelOrder(order.id, { id: user.id, role: 'user' });

    const dbCoupon = await prisma.coupon.findUniqueOrThrow({ where: { id: coupon.id } });
    expect(dbCoupon.usedCount).toBe(0);

    const redemption = await prisma.couponRedemption.findUnique({ where: { orderId: order.id } });
    expect(redemption).toBeNull();

    // User can use the coupon again on a subsequent order
    await addToCartDirect(user.id, product.id, 1);
    const order2 = await createOrderFromCart(user.id, {
      addressId: address.id,
      couponCode: 'REUSABLE1',
    });
    expect(order2.couponCode).toBe('REUSABLE1');
    expect((await prisma.coupon.findUniqueOrThrow({ where: { id: coupon.id } })).usedCount).toBe(1);
  });

  it('refund keeps usedCount and CouponRedemption intact', async () => {
    const { user } = await createUser();
    const { user: adminUser } = await createUser({ role: 'admin' });
    const address = await createAddress(user.id);
    const product = await createProduct({ price: '60.00', stock: 5 });
    await addToCartDirect(user.id, product.id, 1);

    const coupon = await createCoupon({
      code: 'KEEPUSED',
      type: 'fixed',
      value: '10.00',
      usageLimit: 5,
      perUserLimit: 1,
    });

    const order = await createOrderFromCart(user.id, {
      addressId: address.id,
      couponCode: 'KEEPUSED',
    });

    await prisma.$transaction(async (tx) => {
      await transitionOrder(tx, order.id, 'paid', { actorId: user.id, note: 'Paid' });
      await transitionOrder(tx, order.id, 'refunded', {
        actorId: adminUser.id,
        note: 'Refunded by admin',
      });
    });

    const dbCoupon = await prisma.coupon.findUniqueOrThrow({ where: { id: coupon.id } });
    expect(dbCoupon.usedCount).toBe(1);

    const redemption = await prisma.couponRedemption.findUnique({ where: { orderId: order.id } });
    expect(redemption).not.toBeNull();
  });

  it('enforces perUserLimit=1 across orders and rolls back order on invalid coupon', async () => {
    const { user: user1 } = await createUser();
    const { user: user2 } = await createUser();
    const addr1 = await createAddress(user1.id);
    const addr2 = await createAddress(user2.id);
    const product = await createProduct({ price: '50.00', stock: 10 });

    await createCoupon({
      code: 'ONCEUSER',
      type: 'fixed',
      value: '5.00',
      perUserLimit: 1,
      usageLimit: 5,
    });

    // User 1 first order succeeds
    await addToCartDirect(user1.id, product.id, 1);
    await createOrderFromCart(user1.id, { addressId: addr1.id, couponCode: 'ONCEUSER' });

    // User 1 second order fails with 400 and rolls back stock + cart
    await addToCartDirect(user1.id, product.id, 2);
    await expect(
      createOrderFromCart(user1.id, { addressId: addr1.id, couponCode: 'ONCEUSER' }),
    ).rejects.toMatchObject({ status: 400 });

    expect((await prisma.product.findUniqueOrThrow({ where: { id: product.id } })).stock).toBe(9);
    expect(await prisma.cartItem.count({ where: { userId: user1.id } })).toBe(1);

    // User 2 can still use ONCEUSER
    await addToCartDirect(user2.id, product.id, 1);
    const user2Order = await createOrderFromCart(user2.id, {
      addressId: addr2.id,
      couponCode: 'ONCEUSER',
    });
    expect(user2Order.couponCode).toBe('ONCEUSER');

    // Invalid coupon code rolls back completely
    await addToCartDirect(user2.id, product.id, 1);
    await expect(
      createOrderFromCart(user2.id, { addressId: addr2.id, couponCode: 'NOPE' }),
    ).rejects.toMatchObject({ status: 400 });

    expect((await prisma.product.findUniqueOrThrow({ where: { id: product.id } })).stock).toBe(8);
    expect(await prisma.cartItem.count({ where: { userId: user2.id } })).toBe(1);
  });

  it('expirePendingOrders cancels stale pending order and releases coupon', async () => {
    const { user } = await createUser();
    const address = await createAddress(user.id);
    const product = await createProduct({ price: '40.00', stock: 5 });
    await addToCartDirect(user.id, product.id, 1);

    const coupon = await createCoupon({
      code: 'EXPIREORDER',
      type: 'fixed',
      value: '5.00',
      usageLimit: 1,
    });

    const order = await createOrderFromCart(user.id, {
      addressId: address.id,
      couponCode: 'EXPIREORDER',
    });

    // Backdate order createdAt beyond TTL (default 1440 min = 24h)
    await prisma.order.update({
      where: { id: order.id },
      data: { createdAt: new Date(Date.now() - 48 * 3600_000) },
    });

    const cancelledCount = await expirePendingOrders(new Date());
    expect(cancelledCount).toBe(1);

    const dbCoupon = await prisma.coupon.findUniqueOrThrow({ where: { id: coupon.id } });
    expect(dbCoupon.usedCount).toBe(0);
    expect(await prisma.couponRedemption.findUnique({ where: { orderId: order.id } })).toBeNull();
    expect((await prisma.product.findUniqueOrThrow({ where: { id: product.id } })).stock).toBe(5);
  });
});
