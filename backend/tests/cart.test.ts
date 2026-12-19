import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/app';
import {
  prisma,
  resetDb,
  createUser,
  createProduct,
  createVariant,
  createCategory,
} from './helpers-b7';

describe('Task B7 cart endpoints', () => {
  beforeEach(async () => {
    await resetDb();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('cart add requires variantId when product has variants (400)', async () => {
    const { token } = await createUser();
    const product = await createProduct({ price: 50, stock: 10 });
    await createVariant(product.id, { name: 'Small', stock: 5 });

    const res = await request(app)
      .post('/api/cart/add')
      .set('Authorization', `Bearer ${token}`)
      .send({ productId: product.id, quantity: 1 });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/variant/i);
  });

  it('cart add merges quantity for the same product+variant and keeps distinct variants separate', async () => {
    const { token } = await createUser();
    const product = await createProduct({ price: 50, stock: 0 });
    const vSmall = await createVariant(product.id, { name: 'Small', stock: 5 });
    const vLarge = await createVariant(product.id, { name: 'Large', stock: 5 });

    const first = await request(app)
      .post('/api/cart/add')
      .set('Authorization', `Bearer ${token}`)
      .send({ productId: product.id, variantId: vSmall.id, quantity: 2 });
    expect(first.status).toBe(200);
    expect(first.body.data.quantity).toBe(2);

    const second = await request(app)
      .post('/api/cart/add')
      .set('Authorization', `Bearer ${token}`)
      .send({ productId: product.id, variantId: vSmall.id, quantity: 1 });
    expect(second.status).toBe(200);
    expect(second.body.data.quantity).toBe(3);

    const otherVariant = await request(app)
      .post('/api/cart/add')
      .set('Authorization', `Bearer ${token}`)
      .send({ productId: product.id, variantId: vLarge.id, quantity: 2 });
    expect(otherVariant.status).toBe(200);

    const cartRes = await request(app)
      .get('/api/cart')
      .set('Authorization', `Bearer ${token}`);

    expect(cartRes.status).toBe(200);
    expect(cartRes.body.data.items).toHaveLength(2);
    expect(cartRes.body.data.itemCount).toBe(5);
  });

  it('cart add beyond stock 409 (both initial and merged)', async () => {
    const { token } = await createUser();
    const product = await createProduct({ price: 25, stock: 3 });

    const tooMany = await request(app)
      .post('/api/cart/add')
      .set('Authorization', `Bearer ${token}`)
      .send({ productId: product.id, quantity: 4 });
    expect(tooMany.status).toBe(409);

    const ok = await request(app)
      .post('/api/cart/add')
      .set('Authorization', `Bearer ${token}`)
      .send({ productId: product.id, quantity: 2 });
    expect(ok.status).toBe(200);

    const mergeTooMany = await request(app)
      .post('/api/cart/add')
      .set('Authorization', `Bearer ${token}`)
      .send({ productId: product.id, quantity: 2 });
    expect(mergeTooMany.status).toBe(409);

    const cartRes = await request(app)
      .get('/api/cart')
      .set('Authorization', `Bearer ${token}`);
    expect(cartRes.body.data.items[0].quantity).toBe(2);
  });

  it('cart subtotal uses variant price override and returns full contract shape', async () => {
    const { token } = await createUser();
    const product = await createProduct({
      name: 'Coffee Mug',
      price: 15,
      stock: 0,
      imageUrl: 'http://localhost:3030/storage/uploads/mug.jpg',
    });
    const variantOverride = await createVariant(product.id, {
      name: 'XL Gold',
      price: 22.5,
      stock: 10,
    });
    const variantBase = await createVariant(product.id, {
      name: 'Standard',
      price: null,
      stock: 10,
    });

    await request(app)
      .post('/api/cart/add')
      .set('Authorization', `Bearer ${token}`)
      .send({ productId: product.id, variantId: variantOverride.id, quantity: 2 });

    await request(app)
      .post('/api/cart/add')
      .set('Authorization', `Bearer ${token}`)
      .send({ productId: product.id, variantId: variantBase.id, quantity: 1 });

    const cartRes = await request(app)
      .get('/api/cart')
      .set('Authorization', `Bearer ${token}`);

    expect(cartRes.status).toBe(200);
    expect(cartRes.body.data.subtotal).toBe(60);
    expect(cartRes.body.data.itemCount).toBe(3);

    const overrideLine = cartRes.body.data.items.find(
      (i: { variantId: string | null }) => i.variantId === variantOverride.id,
    );
    expect(overrideLine).toMatchObject({
      productId: product.id,
      variantId: variantOverride.id,
      quantity: 2,
      unitPrice: 22.5,
      lineTotal: 45,
      available: true,
      product: {
        id: product.id,
        name: 'Coffee Mug',
        imageUrl: 'http://localhost:3030/storage/uploads/mug.jpg',
        slug: product.slug,
      },
      variant: {
        id: variantOverride.id,
        name: 'XL Gold',
      },
    });
  });

  it('GET /api/cart marks lines available: false when inactive or out of stock', async () => {
    const { token } = await createUser();
    const cat = await createCategory({ isActive: true });
    const p1 = await createProduct({ name: 'Item One', price: 10, stock: 5, categoryId: cat.id });
    const p2 = await createProduct({ name: 'Item Two', price: 20, stock: 5, categoryId: cat.id });

    await request(app)
      .post('/api/cart/add')
      .set('Authorization', `Bearer ${token}`)
      .send({ productId: p1.id, quantity: 2 });
    await request(app)
      .post('/api/cart/add')
      .set('Authorization', `Bearer ${token}`)
      .send({ productId: p2.id, quantity: 3 });

    await prisma.product.update({ where: { id: p1.id }, data: { isActive: false } });
    await prisma.product.update({ where: { id: p2.id }, data: { stock: 1 } });

    const cartRes = await request(app)
      .get('/api/cart')
      .set('Authorization', `Bearer ${token}`);

    expect(cartRes.status).toBe(200);
    expect(cartRes.body.data.items).toHaveLength(2);
    expect(cartRes.body.data.items.every((i: { available: boolean }) => i.available === false)).toBe(
      true,
    );
  });

  it('cart update enforces stock (409), ownership (404), and min quantity (400); remove & clear work', async () => {
    const user1 = await createUser();
    const user2 = await createUser();
    const product = await createProduct({ price: 12, stock: 4 });

    const addRes = await request(app)
      .post('/api/cart/add')
      .set('Authorization', `Bearer ${user1.token}`)
      .send({ productId: product.id, quantity: 1 });
    const itemId = addRes.body.data.id as string;

    const badQty = await request(app)
      .put(`/api/cart/update/${itemId}`)
      .set('Authorization', `Bearer ${user1.token}`)
      .send({ quantity: 0 });
    expect(badQty.status).toBe(400);

    const overStock = await request(app)
      .put(`/api/cart/update/${itemId}`)
      .set('Authorization', `Bearer ${user1.token}`)
      .send({ quantity: 5 });
    expect(overStock.status).toBe(409);

    const otherUserUpdate = await request(app)
      .put(`/api/cart/update/${itemId}`)
      .set('Authorization', `Bearer ${user2.token}`)
      .send({ quantity: 2 });
    expect(otherUserUpdate.status).toBe(404);

    const goodUpdate = await request(app)
      .put(`/api/cart/update/${itemId}`)
      .set('Authorization', `Bearer ${user1.token}`)
      .send({ quantity: 3 });
    expect(goodUpdate.status).toBe(200);
    expect(goodUpdate.body.data.quantity).toBe(3);
    expect(goodUpdate.body.data.lineTotal).toBe(36);

    const otherUserDelete = await request(app)
      .delete(`/api/cart/remove/${itemId}`)
      .set('Authorization', `Bearer ${user2.token}`);
    expect(otherUserDelete.status).toBe(404);

    const clearRes = await request(app)
      .delete('/api/cart/clear')
      .set('Authorization', `Bearer ${user1.token}`);
    expect(clearRes.status).toBe(200);

    const emptyRes = await request(app)
      .get('/api/cart')
      .set('Authorization', `Bearer ${user1.token}`);
    expect(emptyRes.body.data).toEqual({
      items: [],
      subtotal: 0,
      itemCount: 0,
    });
  });
});
