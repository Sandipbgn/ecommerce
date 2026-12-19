import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, beforeEach, afterEach, afterAll } from 'vitest';
import request from 'supertest';
import {
  prisma,
  Prisma,
  resetDb,
  createUser,
  createProduct,
  createCategory,
  cleanupNonSeedUploads,
  uploadFilePathFromUrl,
  uploadsDir,
  SEED_UPLOAD_FILES,
  TINY_PNG_BUFFER,
} from './helpers-b6';
import app from '../src/app';
import { slugify } from '../src/lib/slug';
import { removeUpload } from '../src/middleware/upload';
import { categoryAndDescendantIds } from '../src/controllers/category.controller';

describe('Task B6 catalog: categories, products, images, variants, search', () => {
  beforeEach(async () => {
    await resetDb();
    await cleanupNonSeedUploads();
  });

  afterEach(async () => {
    await cleanupNonSeedUploads();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  describe('slugify & categoryAndDescendantIds helpers', () => {
    it('slugify normalizes accents, symbols, and whitespace', () => {
      expect(slugify('Smart Speaker')).toBe('smart-speaker');
      expect(slugify('  Café & Tea!!  ')).toBe('cafe-tea');
      expect(slugify('Men---Shirts__2026')).toBe('men-shirts-2026');
    });

    it('categoryAndDescendantIds returns self and all recursive descendants', async () => {
      const root = await createCategory({ name: 'Electronics', slug: 'electronics' });
      const child = await createCategory({ name: 'Audio', slug: 'audio', parentId: root.id });
      const grandchild = await createCategory({
        name: 'Headphones',
        slug: 'headphones',
        parentId: child.id,
      });
      const unrelated = await createCategory({ name: 'Books', slug: 'books' });

      const ids = await categoryAndDescendantIds(root.id);
      expect(new Set(ids)).toEqual(new Set([root.id, child.id, grandchild.id]));
      expect(ids).not.toContain(unrelated.id);
      expect(await categoryAndDescendantIds('00000000-0000-0000-0000-000000000000')).toEqual([]);
    });
  });

  describe('Categories (public + admin)', () => {
    it('GET /categories returns active flat categories with productCount', async () => {
      const electronics = await createCategory({ name: 'Electronics', slug: 'electronics' });
      const emptyCat = await createCategory({ name: 'Home', slug: 'home' });
      const inactiveCat = await createCategory({
        name: 'Hidden',
        slug: 'hidden',
        isActive: false,
      });

      await createProduct({ name: 'Active Phone', categoryId: electronics.id, isActive: true });
      await createProduct({ name: 'Draft Phone', categoryId: electronics.id, isActive: false });
      await createProduct({ name: 'Hidden Item', categoryId: inactiveCat.id, isActive: true });

      const res = await request(app).get('/api/categories');
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.data).toHaveLength(2);

      const elecItem = res.body.data.find((c: { id: string }) => c.id === electronics.id);
      const homeItem = res.body.data.find((c: { id: string }) => c.id === emptyCat.id);
      expect(elecItem).toMatchObject({
        id: electronics.id,
        name: 'Electronics',
        slug: 'electronics',
        parentId: null,
        imageUrl: null,
        productCount: 1,
      });
      expect(homeItem).toMatchObject({
        id: emptyCat.id,
        productCount: 0,
      });
    });

    it('GET /admin/categories includes inactive categories and requires admin', async () => {
      const { token: userToken } = await createUser({ role: 'user' });
      const { token: adminToken } = await createUser({ role: 'admin' });
      await createCategory({ name: 'Active Cat', isActive: true });
      await createCategory({ name: 'Inactive Cat', isActive: false });

      const unauth = await request(app).get('/api/admin/categories');
      expect(unauth.status).toBe(401);

      const nonAdmin = await request(app)
        .get('/api/admin/categories')
        .set('Authorization', `Bearer ${userToken}`);
      expect(nonAdmin.status).toBe(403);

      const adminRes = await request(app)
        .get('/api/admin/categories')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(adminRes.status).toBe(200);
      expect(adminRes.body.data).toHaveLength(2);
    });

    it('POST/PUT/DELETE /admin/categories enforces 409 rules and prevents hierarchy cycles', async () => {
      const { token: adminToken } = await createUser({ role: 'admin' });

      const createParent = await request(app)
        .post('/api/admin/categories')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Parent Cat' });
      expect(createParent.status).toBe(201);
      const parentId = createParent.body.data.id as string;
      expect(createParent.body.data.slug).toBe('parent-cat');

      // Duplicate name -> 409
      const dupName = await request(app)
        .post('/api/admin/categories')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Parent Cat' });
      expect(dupName.status).toBe(409);

      // Create child category
      const createChild = await request(app)
        .post('/api/admin/categories')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Child Cat', parentId });
      expect(createChild.status).toBe(201);
      const childId = createChild.body.data.id as string;

      // Cycle check: setting parent's parentId to its child -> 400
      const cycleRes = await request(app)
        .put(`/api/admin/categories/${parentId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ parentId: childId });
      expect(cycleRes.status).toBe(400);

      // DELETE /admin/categories/:id -> 409 when it has children
      const delWithChild = await request(app)
        .delete(`/api/admin/categories/${parentId}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(delWithChild.status).toBe(409);

      // Add a product to child -> DELETE child returns 409
      const prod = await createProduct({ categoryId: childId });
      const delWithProduct = await request(app)
        .delete(`/api/admin/categories/${childId}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(delWithProduct.status).toBe(409);

      // Empty category can be deleted
      const emptyCat = await createCategory({ name: 'Removable' });
      const delEmpty = await request(app)
        .delete(`/api/admin/categories/${emptyCat.id}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(delEmpty.status).toBe(200);
      expect(await prisma.category.findUnique({ where: { id: emptyCat.id } })).toBeNull();
      expect(prod.id).toBeTruthy();
    });
  });

  describe('Product listing, search, filtering, and detail', () => {
    it('GET /products filters by category slug including child categories', async () => {
      const electronics = await createCategory({ name: 'Electronics', slug: 'electronics' });
      const audio = await createCategory({
        name: 'Audio',
        slug: 'audio',
        parentId: electronics.id,
      });
      const earbuds = await createCategory({
        name: 'Earbuds',
        slug: 'earbuds',
        parentId: audio.id,
      });
      const apparel = await createCategory({ name: 'Apparel', slug: 'apparel' });

      const p1 = await createProduct({ name: 'Laptop', categoryId: electronics.id });
      const p2 = await createProduct({ name: 'Speaker', categoryId: audio.id });
      const p3 = await createProduct({ name: 'True Wireless', categoryId: earbuds.id });
      const p4 = await createProduct({ name: 'T-Shirt', categoryId: apparel.id });

      const res = await request(app).get('/api/products?category=electronics');
      expect(res.status).toBe(200);
      const ids = res.body.data.map((p: { id: string }) => p.id);
      expect(new Set(ids)).toEqual(new Set([p1.id, p2.id, p3.id]));
      expect(ids).not.toContain(p4.id);

      // Item shape includes category{id,name,slug}, images[], hasVariants
      expect(res.body.data[0]).toMatchObject({
        category: { id: expect.any(String), name: expect.any(String), slug: expect.any(String) },
        images: expect.any(Array),
        hasVariants: false,
      });
    });

    it('price range + search (name/description, case-insens.) + sort by price/ratingAvg + inStock', async () => {
      const cat = await createCategory({ name: 'Gear', slug: 'gear' });

      const cheap = await createProduct({
        name: 'Alpha Cable',
        description: 'Braided USB-C cable',
        price: 15,
        stock: 5,
        categoryId: cat.id,
      });
      const mid = await createProduct({
        name: 'Beta Mouse',
        description: 'Wireless GAMING mouse',
        price: 50,
        stock: 0,
        categoryId: cat.id,
      });
      const expensive = await createProduct({
        name: 'Gamma Keyboard',
        description: 'Mechanical keyboard for gaming',
        price: 150,
        stock: 0, // ignored because it has active variants!
        categoryId: cat.id,
      });
      await prisma.productVariant.create({
        data: { productId: expensive.id, name: 'Blue Switch', stock: 4, isActive: true },
      });

      const outOfStockVariantProd = await createProduct({
        name: 'Delta Headset',
        description: 'Gaming headset',
        price: 80,
        stock: 10, // ignored because active variant has 0 stock!
        categoryId: cat.id,
      });
      await prisma.productVariant.create({
        data: { productId: outOfStockVariantProd.id, name: 'Black', stock: 0, isActive: true },
      });

      await prisma.product.update({
        where: { id: cheap.id },
        data: { ratingAvg: new Prisma.Decimal('4.90') },
      });
      await prisma.product.update({
        where: { id: expensive.id },
        data: { ratingAvg: new Prisma.Decimal('4.20') },
      });
      await prisma.product.update({
        where: { id: mid.id },
        data: { ratingAvg: new Prisma.Decimal('3.50') },
      });

      // Price range + case-insensitive description search + sort by price asc
      const searchRes = await request(app).get(
        '/api/products?search=gaming&minPrice=40&maxPrice=160&sortBy=price&order=asc',
      );
      expect(searchRes.status).toBe(200);
      expect(searchRes.body.data.map((p: { id: string }) => p.id)).toEqual([
        mid.id,
        outOfStockVariantProd.id,
        expensive.id,
      ]);

      // inStock=true uses variant stock when active variants exist, ignores Product.stock
      const inStockRes = await request(app).get(
        '/api/products?inStock=true&sortBy=ratingAvg&order=desc',
      );
      expect(inStockRes.status).toBe(200);
      expect(inStockRes.body.data.map((p: { id: string }) => p.id)).toEqual([
        cheap.id,
        expensive.id,
      ]);
      const expItem = inStockRes.body.data.find((p: { id: string }) => p.id === expensive.id);
      expect(expItem.hasVariants).toBe(true);
    });

    it('inactive product hidden from /products, visible in /admin/products', async () => {
      const { token: adminToken } = await createUser({ role: 'admin' });
      const active = await createProduct({ name: 'Visible Item', isActive: true });
      const inactive = await createProduct({ name: 'Hidden Item', isActive: false });

      const publicRes = await request(app).get('/api/products');
      expect(publicRes.status).toBe(200);
      expect(publicRes.body.data.map((p: { id: string }) => p.id)).toEqual([active.id]);

      const adminAll = await request(app)
        .get('/api/admin/products')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(adminAll.status).toBe(200);
      expect(new Set(adminAll.body.data.map((p: { id: string }) => p.id))).toEqual(
        new Set([active.id, inactive.id]),
      );

      const adminInactiveOnly = await request(app)
        .get('/api/admin/products?isActive=false')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(adminInactiveOnly.status).toBe(200);
      expect(adminInactiveOnly.body.data.map((p: { id: string }) => p.id)).toEqual([inactive.id]);
    });

    it('GET /products/:slug works as well as :id and returns active variants only', async () => {
      const cat = await createCategory({ name: 'Audio', slug: 'audio' });
      const product = await createProduct({
        name: 'Studio Headphones',
        slug: 'studio-headphones',
        categoryId: cat.id,
      });
      const activeVar = await prisma.productVariant.create({
        data: { productId: product.id, name: 'Matte Black', stock: 5, isActive: true },
      });
      await prisma.productVariant.create({
        data: { productId: product.id, name: 'Old Gold', stock: 5, isActive: false },
      });

      const byId = await request(app).get(`/api/products/${product.id}`);
      const bySlug = await request(app).get('/api/products/studio-headphones');

      expect(byId.status).toBe(200);
      expect(bySlug.status).toBe(200);
      expect(bySlug.body.data.id).toBe(product.id);
      expect(bySlug.body.data.category).toEqual({
        id: cat.id,
        name: 'Audio',
        slug: 'audio',
      });
      expect(bySlug.body.data.variants).toHaveLength(1);
      expect(bySlug.body.data.variants[0].id).toBe(activeVar.id);
    });
  });

  describe('Product mutations, images, variants, slugs, and audit logs', () => {
    it('create product with 2 images sets cover imageUrl to first and stores position', async () => {
      const { token: adminToken } = await createUser({ role: 'admin' });
      const cat = await createCategory({ name: 'Cameras', slug: 'cameras' });

      const res = await request(app)
        .post('/api/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .field('name', 'Mirrorless Camera')
        .field('description', 'Full-frame camera')
        .field('price', '1299.99')
        .field('compareAtPrice', '1499.99')
        .field('sku', 'CAM-001')
        .field('categoryId', cat.id)
        .field('stock', '8')
        .attach('images', TINY_PNG_BUFFER, { filename: 'first.png', contentType: 'image/png' })
        .attach('images', TINY_PNG_BUFFER, { filename: 'second.png', contentType: 'image/png' });

      expect(res.status).toBe(201);
      const created = res.body.data;
      expect(created.images).toHaveLength(2);
      expect(created.images[0].position).toBe(0);
      expect(created.images[1].position).toBe(1);
      expect(created.imageUrl).toBe(created.images[0].url);
      expect(fs.existsSync(uploadFilePathFromUrl(created.images[0].url))).toBe(true);
      expect(fs.existsSync(uploadFilePathFromUrl(created.images[1].url))).toBe(true);

      // Initial stock movement created in same tx
      const movements = await prisma.stockMovement.findMany({
        where: { productId: created.id, variantId: null },
      });
      expect(movements).toHaveLength(1);
      expect(movements[0]).toMatchObject({ delta: 8, reason: 'initial' });
    });

    it('reorder images changes cover', async () => {
      const { token: adminToken } = await createUser({ role: 'admin' });
      const cat = await createCategory();

      const createRes = await request(app)
        .post('/api/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .field('name', 'Multi Image Item')
        .field('description', 'Has multiple images')
        .field('price', '49.99')
        .field('categoryId', cat.id)
        .field('stock', '5')
        .attach('images', TINY_PNG_BUFFER, { filename: 'one.png', contentType: 'image/png' })
        .attach('images', TINY_PNG_BUFFER, { filename: 'two.png', contentType: 'image/png' });

      const productId = createRes.body.data.id as string;
      const img1 = createRes.body.data.images[0];
      const img2 = createRes.body.data.images[1];

      // Non-permutation -> 400
      const badOrder = await request(app)
        .put(`/api/products/${productId}/images/order`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ imageIds: [img1.id] });
      expect(badOrder.status).toBe(400);

      const reorderRes = await request(app)
        .put(`/api/products/${productId}/images/order`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ imageIds: [img2.id, img1.id] });

      expect(reorderRes.status).toBe(200);
      expect(reorderRes.body.data[0].id).toBe(img2.id);
      expect(reorderRes.body.data[0].position).toBe(0);
      expect(reorderRes.body.data[1].id).toBe(img1.id);
      expect(reorderRes.body.data[1].position).toBe(1);

      const dbProduct = await prisma.product.findUniqueOrThrow({ where: { id: productId } });
      expect(dbProduct.imageUrl).toBe(img2.url);
    });

    it('delete image removes file from disk', async () => {
      const { token: adminToken } = await createUser({ role: 'admin' });
      const cat = await createCategory();

      const createRes = await request(app)
        .post('/api/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .field('name', 'Image Delete Item')
        .field('description', 'Delete image test')
        .field('price', '19.99')
        .field('categoryId', cat.id)
        .field('stock', '3')
        .attach('images', TINY_PNG_BUFFER, { filename: 'a.png', contentType: 'image/png' })
        .attach('images', TINY_PNG_BUFFER, { filename: 'b.png', contentType: 'image/png' });

      const productId = createRes.body.data.id as string;
      const img1 = createRes.body.data.images[0];
      const img2 = createRes.body.data.images[1];
      const file1Path = uploadFilePathFromUrl(img1.url);
      expect(fs.existsSync(file1Path)).toBe(true);

      const delRes = await request(app)
        .delete(`/api/products/${productId}/images/${img1.id}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(delRes.status).toBe(200);
      expect(fs.existsSync(file1Path)).toBe(false);

      const dbProduct = await prisma.product.findUniqueOrThrow({ where: { id: productId } });
      expect(dbProduct.imageUrl).toBe(img2.url);
    });

    it('PUT /products/:id with stock field → 400 (and same for variant PUT)', async () => {
      const { token: adminToken } = await createUser({ role: 'admin' });
      const product = await createProduct({ stock: 10 });
      const variant = await prisma.productVariant.create({
        data: { productId: product.id, name: 'Standard', stock: 5 },
      });

      const prodPut = await request(app)
        .put(`/api/products/${product.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Updated', stock: 99 });
      expect(prodPut.status).toBe(400);

      const varPut = await request(app)
        .put(`/api/products/${product.id}/variants/${variant.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Updated Var', stock: 25 });
      expect(varPut.status).toBe(400);
    });

    it('variant create writes initial StockMovement', async () => {
      const { user: adminUser, token: adminToken } = await createUser({ role: 'admin' });
      const product = await createProduct({ stock: 0 });

      const res = await request(app)
        .post(`/api/products/${product.id}/variants`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Red / Large',
          sku: 'VAR-RL-01',
          price: 39.99,
          stock: 15,
          attributes: { color: 'Red', size: 'L' },
        });

      expect(res.status).toBe(201);
      const variantId = res.body.data.id as string;
      expect(res.body.data).toMatchObject({
        productId: product.id,
        name: 'Red / Large',
        sku: 'VAR-RL-01',
        price: 39.99,
        stock: 15,
        attributes: { color: 'Red', size: 'L' },
        isActive: true,
      });

      const movements = await prisma.stockMovement.findMany({
        where: { productId: product.id, variantId },
      });
      expect(movements).toHaveLength(1);
      expect(movements[0]).toMatchObject({
        productId: product.id,
        variantId,
        delta: 15,
        reason: 'initial',
        actorId: adminUser.id,
      });
    });

    it('DELETE /products/:id soft-deletes (isActive=false) and the row still exists', async () => {
      const { token: adminToken } = await createUser({ role: 'admin' });
      const product = await createProduct({ isActive: true });

      const res = await request(app)
        .delete(`/api/products/${product.id}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(res.status).toBe(200);

      const dbRow = await prisma.product.findUnique({ where: { id: product.id } });
      expect(dbRow).not.toBeNull();
      expect(dbRow?.isActive).toBe(false);

      // Hidden from public detail as well
      const publicGet = await request(app).get(`/api/products/${product.id}`);
      expect(publicGet.status).toBe(404);
    });

    it('non-admin → 403 on every mutating route', async () => {
      const { token: userToken } = await createUser({ role: 'user' });
      const cat = await createCategory();
      const product = await createProduct({ categoryId: cat.id });
      const image = await prisma.productImage.create({
        data: { productId: product.id, url: '/storage/uploads/chair.jpeg', position: 0 },
      });
      const variant = await prisma.productVariant.create({
        data: { productId: product.id, name: 'Default', stock: 5 },
      });

      const mutatingRequests = [
        request(app).post('/api/admin/categories').send({ name: 'X' }),
        request(app).put(`/api/admin/categories/${cat.id}`).send({ name: 'X' }),
        request(app).delete(`/api/admin/categories/${cat.id}`),
        request(app)
          .post('/api/products')
          .send({ name: 'X', description: 'Y', price: 10, stock: 1, categoryId: cat.id }),
        request(app).put(`/api/products/${product.id}`).send({ name: 'X' }),
        request(app).delete(`/api/products/${product.id}`),
        request(app).post(`/api/products/${product.id}/images`),
        request(app).delete(`/api/products/${product.id}/images/${image.id}`),
        request(app)
          .put(`/api/products/${product.id}/images/order`)
          .send({ imageIds: [image.id] }),
        request(app)
          .post(`/api/products/${product.id}/variants`)
          .send({ name: 'V', stock: 1 }),
        request(app)
          .put(`/api/products/${product.id}/variants/${variant.id}`)
          .send({ name: 'V2' }),
        request(app).delete(`/api/products/${product.id}/variants/${variant.id}`),
      ];

      for (const reqPromise of mutatingRequests) {
        const res = await reqPromise.set('Authorization', `Bearer ${userToken}`);
        expect(res.status).toBe(403);
      }
    });

    it('slug collision gets numeric suffix', async () => {
      const { token: adminToken } = await createUser({ role: 'admin' });
      const cat = await createCategory();

      const p1 = await request(app)
        .post('/api/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Classic Mug',
          description: 'First mug',
          price: 12,
          stock: 5,
          categoryId: cat.id,
        });
      const p2 = await request(app)
        .post('/api/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Classic Mug',
          description: 'Second mug',
          price: 14,
          stock: 5,
          categoryId: cat.id,
        });

      expect(p1.status).toBe(201);
      expect(p2.status).toBe(201);
      expect(p1.body.data.slug).toBe('classic-mug');
      expect(p2.body.data.slug).toMatch(/^classic-mug-\d+$/);

      const c1 = await request(app)
        .post('/api/admin/categories')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Tech & Gear' });
      const c2 = await request(app)
        .post('/api/admin/categories')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Tech Gear!' });

      expect(c1.status).toBe(201);
      expect(c2.status).toBe(201);
      expect(c1.body.data.slug).toBe('tech-gear');
      expect(c2.body.data.slug).toMatch(/^tech-gear-\d+$/);
    });

    it('every admin mutation writes an AuditLog row', async () => {
      const { user: adminUser, token: adminToken } = await createUser({ role: 'admin' });

      // 1. Category create, update, delete
      const catCreate = await request(app)
        .post('/api/admin/categories')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Audit Cat' });
      const catId = catCreate.body.data.id as string;

      await request(app)
        .put(`/api/admin/categories/${catId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Audit Cat Updated' });

      const catTemp = await request(app)
        .post('/api/admin/categories')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Temp Audit Cat' });
      const tempCatId = catTemp.body.data.id as string;

      await request(app)
        .delete(`/api/admin/categories/${tempCatId}`)
        .set('Authorization', `Bearer ${adminToken}`);

      // 2. Product create, update, delete
      const prodCreate = await request(app)
        .post('/api/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Audit Product',
          description: 'Desc',
          price: 25,
          stock: 10,
          categoryId: catId,
        });
      const productId = prodCreate.body.data.id as string;

      await request(app)
        .put(`/api/products/${productId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ price: 30 });

      // 3. Images add, reorder, delete
      const imgAdd = await request(app)
        .post(`/api/products/${productId}/images`)
        .set('Authorization', `Bearer ${adminToken}`)
        .attach('images', TINY_PNG_BUFFER, { filename: 'i1.png', contentType: 'image/png' })
        .attach('images', TINY_PNG_BUFFER, { filename: 'i2.png', contentType: 'image/png' });
      expect(imgAdd.status).toBe(201);
      const [img1, img2] = imgAdd.body.data as Array<{ id: string }>;

      await request(app)
        .put(`/api/products/${productId}/images/order`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ imageIds: [img2.id, img1.id] });

      await request(app)
        .delete(`/api/products/${productId}/images/${img1.id}`)
        .set('Authorization', `Bearer ${adminToken}`);

      // 4. Variant create, update, delete
      const varCreate = await request(app)
        .post(`/api/products/${productId}/variants`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Size M', stock: 5 });
      const variantId = varCreate.body.data.id as string;

      await request(app)
        .put(`/api/products/${productId}/variants/${variantId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Size L' });

      await request(app)
        .delete(`/api/products/${productId}/variants/${variantId}`)
        .set('Authorization', `Bearer ${adminToken}`);

      await request(app)
        .delete(`/api/products/${productId}`)
        .set('Authorization', `Bearer ${adminToken}`);

      const logs = await prisma.auditLog.findMany({
        where: { actorId: adminUser.id },
        orderBy: { createdAt: 'asc' },
      });

      const recorded = logs.map((l) => `${l.entity}:${l.action}`);
      expect(recorded).toEqual(
        expect.arrayContaining([
          'category:create',
          'category:update',
          'category:delete',
          'product:create',
          'product:update',
          'product:add_images',
          'product:reorder_images',
          'product:delete_image',
          'product_variant:create_variant',
          'product_variant:update_variant',
          'product_variant:delete_variant',
          'product:delete',
        ]),
      );
    });

    it('rejects >6 images, invalid file types, and cleans up orphaned uploads on error', async () => {
      const { token: adminToken } = await createUser({ role: 'admin' });
      const cat = await createCategory();

      // >6 images rejected 400
      let tooManyReq = request(app)
        .post('/api/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .field('name', 'Too Many Images')
        .field('description', 'Desc')
        .field('price', '10')
        .field('categoryId', cat.id)
        .field('stock', '1');
      for (let i = 0; i < 7; i++) {
        tooManyReq = tooManyReq.attach('images', TINY_PNG_BUFFER, {
          filename: `img-${i}.png`,
          contentType: 'image/png',
        });
      }
      const tooManyRes = await tooManyReq;
      expect(tooManyRes.status).toBe(400);

      // Invalid mime type rejected 400
      const badTypeRes = await request(app)
        .post('/api/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .field('name', 'Bad Mime')
        .field('description', 'Desc')
        .field('price', '10')
        .field('categoryId', cat.id)
        .field('stock', '1')
        .attach('images', Buffer.from('not an image'), {
          filename: 'note.txt',
          contentType: 'text/plain',
        });
      expect(badTypeRes.status).toBe(400);

      // Valid file attached to request with missing categoryId -> 404 and file cleaned up from disk
      const badCatRes = await request(app)
        .post('/api/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .field('name', 'Orphan Test')
        .field('description', 'Desc')
        .field('price', '10')
        .field('categoryId', '00000000-0000-0000-0000-000000000000')
        .field('stock', '1')
        .attach('images', TINY_PNG_BUFFER, {
          filename: 'orphan.png',
          contentType: 'image/png',
        });
      expect(badCatRes.status).toBe(404);

      const filesInDir = await fs.promises.readdir(uploadsDir);
      const nonSeedFiles = filesInDir.filter(
        (f) => !SEED_UPLOAD_FILES.has(f) && fs.statSync(path.join(uploadsDir, f)).isFile(),
      ); // sub-directories (e.g. seed/) are seed assets, only loose files can be orphaned uploads
      expect(nonSeedFiles).toHaveLength(0);
    });

    it('enforces duplicate SKU/slug 409s, variant lifecycle, and removeUpload safety', async () => {
      const { token: adminToken } = await createUser({ role: 'admin' });
      const cat = await createCategory({ name: 'Gadgets', slug: 'gadgets' });

      const p1 = await request(app)
        .post('/api/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Device One',
          slug: 'device-one',
          description: 'First',
          price: 99,
          sku: 'DEV-001',
          categoryId: cat.id,
          stock: 4,
        });
      expect(p1.status).toBe(201);
      const productId = p1.body.data.id as string;

      // Duplicate explicit slug -> 409
      const dupSlug = await request(app)
        .post('/api/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Device Two',
          slug: 'device-one',
          description: 'Second',
          price: 109,
          categoryId: cat.id,
          stock: 2,
        });
      expect(dupSlug.status).toBe(409);

      // Duplicate SKU -> 409
      const dupSku = await request(app)
        .post('/api/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Device Three',
          description: 'Third',
          price: 109,
          sku: 'DEV-001',
          categoryId: cat.id,
          stock: 2,
        });
      expect(dupSku.status).toBe(409);

      // Variant create + duplicate SKU + update + soft delete
      const v1 = await request(app)
        .post(`/api/products/${productId}/variants`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'V1', sku: 'VAR-001', stock: 3 });
      expect(v1.status).toBe(201);
      const v1Id = v1.body.data.id as string;

      const vDupSku = await request(app)
        .post(`/api/products/${productId}/variants`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'V2', sku: 'VAR-001', stock: 3 });
      expect(vDupSku.status).toBe(409);

      const vUpd = await request(app)
        .put(`/api/products/${productId}/variants/${v1Id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'V1 Updated', price: null, attributes: { size: 'M' } });
      expect(vUpd.status).toBe(200);
      expect(vUpd.body.data).toMatchObject({
        name: 'V1 Updated',
        price: null,
        attributes: { size: 'M' },
      });

      const detailWithVar = await request(app).get(`/api/products/${productId}`);
      expect(detailWithVar.body.data.hasVariants).toBe(true);
      expect(detailWithVar.body.data.variants).toHaveLength(1);

      const vDel = await request(app)
        .delete(`/api/products/${productId}/variants/${v1Id}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(vDel.status).toBe(200);

      const dbVar = await prisma.productVariant.findUniqueOrThrow({ where: { id: v1Id } });
      expect(dbVar.isActive).toBe(false);

      const detailAfterVarDel = await request(app).get(`/api/products/${productId}`);
      expect(detailAfterVarDel.body.data.hasVariants).toBe(false);
      expect(detailAfterVarDel.body.data.variants).toHaveLength(0);

      // Admin search by SKU works in /admin/products
      const adminSkuSearch = await request(app)
        .get('/api/admin/products?search=dev-001')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(adminSkuSearch.status).toBe(200);
      expect(adminSkuSearch.body.data).toHaveLength(1);
      expect(adminSkuSearch.body.data[0].id).toBe(productId);

      // Admin can still fetch inactive product by ID for editing
      await request(app)
        .delete(`/api/products/${productId}`)
        .set('Authorization', `Bearer ${adminToken}`);
      const adminGetInactive = await request(app)
        .get(`/api/products/${productId}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(adminGetInactive.status).toBe(200);
      expect(adminGetInactive.body.data.isActive).toBe(false);

      // removeUpload ignores path traversal outside uploadsDir
      const outsidePath = path.resolve(uploadsDir, '../../package.json');
      expect(fs.existsSync(outsidePath)).toBe(true);
      await removeUpload('/storage/uploads/../../package.json');
      expect(fs.existsSync(outsidePath)).toBe(true);

      // Swagger docs still render cleanly with new routes
      const docsRes = await request(app).get('/api-docs/').redirects(1);
      expect(docsRes.status).toBe(200);
    });
  });
});
