import { describe, it, expect, beforeEach, afterAll, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { prisma, resetDb } from './helpers';
import app from '../src/app';
import { loadEnv } from '../src/config/env';
import { validate } from '../src/middleware/validate';
import { errorHandler } from '../src/middleware/error';
import { createAuthRateLimiter } from '../src/middleware/rate-limit';
import { parsePagination, pageMeta } from '../src/lib/pagination';
import { toCents } from '../src/lib/money';
import { audit } from '../src/lib/audit';

describe('Task B3 foundations', () => {
  beforeEach(async () => {
    await resetDb();
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    vi.restoreAllMocks();
    await prisma.$disconnect();
  });

  it('GET /health returns {status:"ok", db:"up"}', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', db: 'up' });
  });

  it('GET /health returns 503 with {status:"ok", db:"down"} when DB check fails', async () => {
    vi.spyOn(prisma, '$queryRaw').mockRejectedValueOnce(new Error('DB connection lost'));

    const res = await request(app).get('/health');
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ status: 'ok', db: 'down' });
  });

  it('unknown route returns 404 JSON envelope', async () => {
    const res = await request(app).get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({
      message: expect.stringContaining('/api/does-not-exist'),
    });
    expect(typeof res.body.message).toBe('string');
  });

  it('invalid body via validate() returns 400 with errors[].path and populates req.valid when valid', async () => {
    const miniApp = express();
    miniApp.use(express.json());
    miniApp.post(
      '/items/:id',
      validate({
        params: z.object({ id: z.string().uuid() }),
        query: z.object({ dryRun: z.coerce.boolean().default(false) }),
        body: z.object({
          name: z.string().min(1),
          qty: z.number().int().positive(),
        }),
      }),
      (req, res) => {
        res.status(200).json({ valid: req.valid });
      },
    );
    miniApp.use(errorHandler);

    const invalidRes = await request(miniApp)
      .post('/items/not-a-uuid')
      .send({ name: '', qty: -1 });

    expect(invalidRes.status).toBe(400);
    expect(Array.isArray(invalidRes.body.errors)).toBe(true);
    const paths = (invalidRes.body.errors as Array<{ path: string; message: string }>).map(
      (e) => e.path,
    );
    expect(paths).toContain('id');
    expect(paths).toContain('name');
    expect(paths).toContain('qty');

    const id = '11111111-1111-4111-8111-111111111111';
    const validRes = await request(miniApp)
      .post(`/items/${id}?dryRun=true`)
      .send({ name: 'Widget', qty: 3 });

    expect(validRes.status).toBe(200);
    expect(validRes.body.valid).toEqual({
      params: { id },
      query: { dryRun: true },
      body: { name: 'Widget', qty: 3 },
    });
  });

  it('parsePagination caps limit at 100 and floors page at 1', () => {
    expect(parsePagination({})).toEqual({ page: 1, limit: 10, skip: 0, take: 10 });
    expect(parsePagination({ page: '0', limit: '500' })).toEqual({
      page: 1,
      limit: 100,
      skip: 0,
      take: 100,
    });
    expect(parsePagination({ page: '-3', limit: '-5' })).toEqual({
      page: 1,
      limit: 10,
      skip: 0,
      take: 10,
    });
    expect(parsePagination({ page: '3.9', limit: '25.4' })).toEqual({
      page: 3,
      limit: 25,
      skip: 50,
      take: 25,
    });
    expect(pageMeta(95, 2, 10)).toEqual({
      total: 95,
      page: 2,
      limit: 10,
      pages: 10,
    });
  });

  it('sets helmet headers (x-content-type-options) and x-request-id', async () => {
    const res = await request(app).get('/health').set('X-Request-Id', 'req-123');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-request-id']).toBe('req-123');

    const resAuto = await request(app).get('/health');
    expect(typeof resAuto.headers['x-request-id']).toBe('string');
    expect(resAuto.headers['x-request-id'].length).toBeGreaterThan(0);
  });

  it('CORS allows FRONTEND_URL and rejects other origins', async () => {
    const allowed = await request(app)
      .get('/health')
      .set('Origin', 'http://localhost:3000');
    expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:3000');
    expect(allowed.headers['access-control-allow-credentials']).toBe('true');

    const rejected = await request(app)
      .get('/health')
      .set('Origin', 'http://evil.example.com');
    expect(rejected.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('env loader throws naming the missing var', () => {
    const baseEnv = {
      NODE_ENV: 'development',
      PORT: '3030',
      DATABASE_URL: 'postgresql://postgres:postgres@localhost:54321/ecommerce_test?schema=public',
      JWT_SECRET: 'dev-secret',
      FRONTEND_URL: 'http://localhost:3000',
      PAYPAL_CLIENT_ID: 'client-id',
      PAYPAL_CLIENT_SECRET: 'client-secret',
      PAYPAL_WEBHOOK_ID: 'webhook-id',
    };

    expect(() => loadEnv({ ...baseEnv, DATABASE_URL: undefined })).toThrow(/DATABASE_URL/);
    expect(() => loadEnv({ ...baseEnv, PAYPAL_WEBHOOK_ID: undefined })).toThrow(/PAYPAL_WEBHOOK_ID/);
    expect(() =>
      loadEnv({ ...baseEnv, NODE_ENV: 'production', JWT_SECRET: 'too-short' }),
    ).toThrow(/JWT_SECRET/);
  });

  it('toCents and audit stub work cleanly', async () => {
    expect(toCents(19.99)).toBe(1999);
    expect(toCents(new Prisma.Decimal('12.345'))).toBe(1235);

    const mockReq = { user: { id: 'user-1' } } as unknown as express.Request;
    await expect(
      audit(mockReq, 'create', 'product', 'prod-1', { name: 'Shirt' }),
    ).resolves.toBeUndefined();
  });

  it('login rate limit returns 429 on the 11th request and is configurable via env', async () => {
    for (let i = 0; i < 10; i++) {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: 'nobody@example.com', password: 'wrong' });
      expect(res.status).toBe(401);
    }

    const eleventh = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nobody@example.com', password: 'wrong' });
    expect(eleventh.status).toBe(429);
    expect(eleventh.body).toMatchObject({
      message: expect.any(String),
    });

    const prevLimit = process.env.AUTH_RATE_LIMIT_MAX;
    process.env.AUTH_RATE_LIMIT_MAX = '2';
    try {
      const limitedApp = express();
      limitedApp.post('/login', createAuthRateLimiter(), (_req, res) => {
        res.status(401).json({ ok: false });
      });

      expect((await request(limitedApp).post('/login')).status).toBe(401);
      expect((await request(limitedApp).post('/login')).status).toBe(401);
      expect((await request(limitedApp).post('/login')).status).toBe(429);
    } finally {
      if (prevLimit === undefined) {
        delete process.env.AUTH_RATE_LIMIT_MAX;
      } else {
        process.env.AUTH_RATE_LIMIT_MAX = prevLimit;
      }
    }
  });
});
