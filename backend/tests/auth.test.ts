import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { prisma, resetDb, createUser, extractSetCookie, sha256Hex } from './helpers-b5';
import app from '../src/app';
import { env } from '../src/config/env';

describe('Task B5 auth, sessions, refresh rotation, and user profile', () => {
  const previousRateLimitMax = process.env.AUTH_RATE_LIMIT_MAX;

  beforeEach(async () => {
    await resetDb();
  });

  afterAll(async () => {
    if (previousRateLimitMax === undefined) {
      delete process.env.AUTH_RATE_LIMIT_MAX;
    } else {
      process.env.AUTH_RATE_LIMIT_MAX = previousRateLimitMax;
    }
    await prisma.$disconnect();
  });

  it('rate limits login and register (11th request returns 429)', async () => {
    delete process.env.AUTH_RATE_LIMIT_MAX;

    for (let i = 0; i < 10; i++) {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: 'nobody@example.com', password: 'wrongpassword' });
      expect(res.status).toBe(401);
    }

    const eleventhLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nobody@example.com', password: 'wrongpassword' });
    expect(eleventhLogin.status).toBe(429);

    const twelfthRegister = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Rate Limited', email: 'ratelimited@example.com', password: 'password123' });
    expect(twelfthRegister.status).toBe(429);

    // Raise limit above 10 so remaining tests in this file can freely call /register and /login
    process.env.AUTH_RATE_LIMIT_MAX = '1000';
  });

  it('register sets rt cookie httpOnly and returns accessToken', async () => {
    process.env.AUTH_RATE_LIMIT_MAX = '1000';

    const res = await request(app)
      .post('/api/auth/register')
      .set('User-Agent', 'VitestAgent/1.0')
      .send({
        name: 'Alice',
        email: 'Alice@Example.com',
        password: 'password123',
      });

    expect(res.status).toBe(201);
    expect(res.body.message).toEqual(expect.any(String));
    expect(res.body.data.user).toMatchObject({
      name: 'Alice',
      email: 'alice@example.com',
      role: 'user',
      phone: null,
      isActive: true,
    });
    expect(res.body.data.user.password).toBeUndefined();
    expect(typeof res.body.data.user.id).toBe('string');
    expect(typeof res.body.data.user.createdAt).toBe('string');
    expect(typeof res.body.data.accessToken).toBe('string');
    expect(res.body.data.accessToken.length).toBeGreaterThan(0);

    const decoded = jwt.verify(res.body.data.accessToken, env.JWT_SECRET) as jwt.JwtPayload;
    expect(decoded.id).toBe(res.body.data.user.id);
    expect((decoded.exp ?? 0) - (decoded.iat ?? 0)).toBe(15 * 60);

    const rtCookie = extractSetCookie(res, 'rt');
    expect(rtCookie).not.toBeNull();
    expect(rtCookie?.value.length).toBeGreaterThanOrEqual(48);
    expect(rtCookie?.attributes.httponly).toBe(true);
    expect(rtCookie?.attributes.samesite?.toString().toLowerCase()).toBe('lax');
    expect(rtCookie?.attributes.path).toBe('/api/auth');

    const dbToken = await prisma.refreshToken.findUnique({
      where: { tokenHash: sha256Hex(rtCookie!.value) },
    });
    expect(dbToken).not.toBeNull();
    expect(dbToken?.userId).toBe(res.body.data.user.id);
    expect(dbToken?.revokedAt).toBeNull();
    expect(dbToken?.tokenHash).not.toBe(rtCookie?.value);
    expect(dbToken?.userAgent).toBe('VitestAgent/1.0');
  });

  it('register rejects password < 8 and duplicate email (409)', async () => {
    process.env.AUTH_RATE_LIMIT_MAX = '1000';

    const shortPassRes = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Bob',
        email: 'bob@example.com',
        password: 'short',
      });
    expect(shortPassRes.status).toBe(400);
    expect(shortPassRes.body.errors).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: 'password' })]),
    );

    const firstRes = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Bob',
        email: 'bob@example.com',
        password: 'password123',
      });
    expect(firstRes.status).toBe(201);

    const dupRes = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Bob Duplicate',
        email: 'BOB@example.com',
        password: 'password123',
      });
    expect(dupRes.status).toBe(409);
  });

  it('login wrong password 401, inactive user 403', async () => {
    process.env.AUTH_RATE_LIMIT_MAX = '1000';

    const { user } = await createUser({
      email: 'charlie@example.com',
      password: 'password123',
    });

    const wrongPwdRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'charlie@example.com', password: 'wrong-password' });
    expect(wrongPwdRes.status).toBe(401);

    const unknownEmailRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'unknown@example.com', password: 'password123' });
    expect(unknownEmailRes.status).toBe(401);

    const okRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'charlie@example.com', password: 'password123' });
    expect(okRes.status).toBe(200);
    expect(okRes.body.data.user).toMatchObject({
      id: user.id,
      email: 'charlie@example.com',
      isActive: true,
    });
    expect(typeof okRes.body.data.accessToken).toBe('string');
    const cookie = extractSetCookie(okRes, 'rt');
    expect(cookie).not.toBeNull();
    expect(cookie?.attributes.httponly).toBe(true);
    expect(cookie?.attributes.path).toBe('/api/auth');

    await prisma.user.update({
      where: { id: user.id },
      data: { isActive: false },
    });

    const inactiveRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'charlie@example.com', password: 'password123' });
    expect(inactiveRes.status).toBe(403);
  });

  it('refresh rotates cookie and old token no longer works', async () => {
    process.env.AUTH_RATE_LIMIT_MAX = '1000';

    await createUser({ email: 'dana@example.com', password: 'password123' });
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'dana@example.com', password: 'password123' });

    const rt1 = extractSetCookie(loginRes, 'rt')!;
    expect(rt1).not.toBeNull();

    const refreshRes = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', rt1.cookiePair);

    expect(refreshRes.status).toBe(200);
    expect(typeof refreshRes.body.data.accessToken).toBe('string');
    expect(refreshRes.body.data.user.email).toBe('dana@example.com');

    const rt2 = extractSetCookie(refreshRes, 'rt')!;
    expect(rt2).not.toBeNull();
    expect(rt2.value).not.toBe(rt1.value);
    expect(rt2.attributes.httponly).toBe(true);
    expect(rt2.attributes.path).toBe('/api/auth');

    const oldRow = await prisma.refreshToken.findUnique({
      where: { tokenHash: sha256Hex(rt1.value) },
    });
    expect(oldRow?.revokedAt).not.toBeNull();

    // age the rotation past the reuse grace window (replays within it are treated as benign races)
    await prisma.refreshToken.update({
      where: { tokenHash: sha256Hex(rt1.value) },
      data: { revokedAt: new Date(Date.now() - 120_000) },
    });

    const replayRes = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', rt1.cookiePair);
    expect(replayRes.status).toBe(401);
  });

  it('re-presenting a token rotated seconds ago (two tabs / aborted navigation) returns a fresh session and keeps the family alive', async () => {
    process.env.AUTH_RATE_LIMIT_MAX = '1000';
    await createUser({ email: 'race@example.com', password: 'password123' });
    const login = await request(app).post('/api/auth/login').send({ email: 'race@example.com', password: 'password123' });
    const t1 = extractSetCookie(login, 'rt')!;

    const first = await request(app).post('/api/auth/refresh').set('Cookie', t1.cookiePair);
    expect(first.status).toBe(200);
    const second = await request(app).post('/api/auth/refresh').set('Cookie', t1.cookiePair); // same old token again
    expect(second.status).toBe(200);
    expect(second.body.data.accessToken).toBeTruthy();

    // the first rotation's new token is still usable (family not revoked)
    const t2 = extractSetCookie(first, 'rt')!;
    const third = await request(app).post('/api/auth/refresh').set('Cookie', t2.cookiePair);
    expect(third.status).toBe(200);
  });

  it('a token revoked by logout is never accepted, even within the reuse grace window', async () => {
    process.env.AUTH_RATE_LIMIT_MAX = '1000';
    await createUser({ email: 'bye@example.com', password: 'password123' });
    const login = await request(app).post('/api/auth/login').send({ email: 'bye@example.com', password: 'password123' });
    const t1 = extractSetCookie(login, 'rt')!;
    const out = await request(app).post('/api/auth/logout').set('Cookie', t1.cookiePair);
    expect(out.status).toBe(200);
    const again = await request(app).post('/api/auth/refresh').set('Cookie', t1.cookiePair);
    expect(again.status).toBe(401);
  });

  it('replaying a rotated refresh token revokes every token of that user (second client\'s refresh then 401)', async () => {
    process.env.AUTH_RATE_LIMIT_MAX = '1000';

    const { user } = await createUser({ email: 'eve@example.com', password: 'password123' });

    const client1Login = await request(app)
      .post('/api/auth/login')
      .set('User-Agent', 'Browser-1')
      .send({ email: 'eve@example.com', password: 'password123' });
    const client2Login = await request(app)
      .post('/api/auth/login')
      .set('User-Agent', 'Browser-2')
      .send({ email: 'eve@example.com', password: 'password123' });

    const c1Token1 = extractSetCookie(client1Login, 'rt')!;
    const c2Token1 = extractSetCookie(client2Login, 'rt')!;

    // Client 1 rotates its token legitimately
    const c1Refresh = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', c1Token1.cookiePair);
    expect(c1Refresh.status).toBe(200);
    const c1Token2 = extractSetCookie(c1Refresh, 'rt')!;

    // Age the rotation beyond the reuse grace window (a replay seconds later is treated as a benign race)
    await prisma.refreshToken.updateMany({
      where: { userId: user.id, revokedAt: { not: null } },
      data: { revokedAt: new Date(Date.now() - 120_000) },
    });

    // Attacker replays Client 1's already-rotated token
    const replayRes = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', c1Token1.cookiePair);
    expect(replayRes.status).toBe(401);

    // Every token of the user (including Client 1's new token and Client 2's active token) is revoked
    const activeTokens = await prisma.refreshToken.findMany({
      where: { userId: user.id, revokedAt: null },
    });
    expect(activeTokens).toHaveLength(0);

    const c1NewRefresh = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', c1Token2.cookiePair);
    expect(c1NewRefresh.status).toBe(401);

    const c2Refresh = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', c2Token1.cookiePair);
    expect(c2Refresh.status).toBe(401);

    // Concurrent refresh with the same valid token is a benign race: both succeed and the family survives
    const client3Login = await request(app)
      .post('/api/auth/login')
      .send({ email: 'eve@example.com', password: 'password123' });
    const c3Token = extractSetCookie(client3Login, 'rt')!;

    const [raceA, raceB] = await Promise.all([
      request(app).post('/api/auth/refresh').set('Cookie', c3Token.cookiePair),
      request(app).post('/api/auth/refresh').set('Cookie', c3Token.cookiePair),
    ]);
    const raceStatuses = [raceA.status, raceB.status].sort((a, b) => a - b);
    expect(raceStatuses).toEqual([200, 200]);

    const remainingActive = await prisma.refreshToken.findMany({
      where: { userId: user.id, revokedAt: null },
    });
    expect(remainingActive.length).toBeGreaterThan(0);
  });

  it('expired refresh token 401', async () => {
    process.env.AUTH_RATE_LIMIT_MAX = '1000';

    const { user } = await createUser({ email: 'frank@example.com', password: 'password123' });
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'frank@example.com', password: 'password123' });
    const rt = extractSetCookie(loginRes, 'rt')!;

    await prisma.refreshToken.update({
      where: { tokenHash: sha256Hex(rt.value) },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });

    const expiredRes = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', rt.cookiePair);
    expect(expiredRes.status).toBe(401);

    const missingRes = await request(app).post('/api/auth/refresh');
    expect(missingRes.status).toBe(401);

    const unknownRes = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', 'rt=non-existent-token');
    expect(unknownRes.status).toBe(401);

    const tokens = await prisma.refreshToken.findMany({ where: { userId: user.id } });
    expect(tokens).toHaveLength(1);
  });

  it('logout revokes and clears cookie', async () => {
    process.env.AUTH_RATE_LIMIT_MAX = '1000';

    await createUser({ email: 'grace@example.com', password: 'password123' });
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'grace@example.com', password: 'password123' });
    const rt = extractSetCookie(loginRes, 'rt')!;

    const logoutRes = await request(app)
      .post('/api/auth/logout')
      .set('Cookie', rt.cookiePair);

    expect(logoutRes.status).toBe(200);
    expect(logoutRes.body.data).toBeNull();

    const clearedCookie = extractSetCookie(logoutRes, 'rt');
    expect(clearedCookie).not.toBeNull();
    expect(clearedCookie?.value).toBe('');
    expect(clearedCookie?.attributes.path).toBe('/api/auth');

    const dbToken = await prisma.refreshToken.findUnique({
      where: { tokenHash: sha256Hex(rt.value) },
    });
    expect(dbToken?.revokedAt).not.toBeNull();

    const afterLogoutRefresh = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', rt.cookiePair);
    expect(afterLogoutRefresh.status).toBe(401);
  });

  it('change-password revokes all sessions and old password stops working', async () => {
    process.env.AUTH_RATE_LIMIT_MAX = '1000';

    const { user } = await createUser({ email: 'henry@example.com', password: 'oldpassword123' });

    const login1 = await request(app)
      .post('/api/auth/login')
      .send({ email: 'henry@example.com', password: 'oldpassword123' });
    const login2 = await request(app)
      .post('/api/auth/login')
      .send({ email: 'henry@example.com', password: 'oldpassword123' });

    const accessToken = login1.body.data.accessToken as string;
    const rt1 = extractSetCookie(login1, 'rt')!;
    const rt2 = extractSetCookie(login2, 'rt')!;

    // Unauthenticated change-password returns 401
    const unauthChangeRes = await request(app)
      .post('/api/auth/change-password')
      .send({ currentPassword: 'oldpassword123', newPassword: 'newpassword123' });
    expect(unauthChangeRes.status).toBe(401);

    // Wrong current password returns 400 (avoids frontend 401 refresh loop)
    const wrongCurrentRes = await request(app)
      .post('/api/auth/change-password')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ currentPassword: 'wrong-password', newPassword: 'newpassword123' });
    expect(wrongCurrentRes.status).toBe(400);

    // Short newPassword rejected with 400
    const shortNewRes = await request(app)
      .post('/api/auth/change-password')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ currentPassword: 'oldpassword123', newPassword: 'short' });
    expect(shortNewRes.status).toBe(400);

    // Valid password change
    const changeRes = await request(app)
      .post('/api/auth/change-password')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ currentPassword: 'oldpassword123', newPassword: 'newpassword123' });
    expect(changeRes.status).toBe(200);
    expect(changeRes.body.data).toBeNull();

    // All refresh tokens revoked
    const activeTokens = await prisma.refreshToken.findMany({
      where: { userId: user.id, revokedAt: null },
    });
    expect(activeTokens).toHaveLength(0);
    expect((await request(app).post('/api/auth/refresh').set('Cookie', rt1.cookiePair)).status).toBe(401);
    expect((await request(app).post('/api/auth/refresh').set('Cookie', rt2.cookiePair)).status).toBe(401);

    // Old password stops working, new password works
    const oldLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'henry@example.com', password: 'oldpassword123' });
    expect(oldLogin.status).toBe(401);

    const newLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'henry@example.com', password: 'newpassword123' });
    expect(newLogin.status).toBe(200);
  });

  it('access token of a user deactivated in DB is rejected on next request', async () => {
    process.env.AUTH_RATE_LIMIT_MAX = '1000';

    const { user } = await createUser({ email: 'iris@example.com', password: 'password123' });
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'iris@example.com', password: 'password123' });

    const accessToken = loginRes.body.data.accessToken as string;
    const rt = extractSetCookie(loginRes, 'rt')!;

    const beforeRes = await request(app)
      .get('/api/user/me')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(beforeRes.status).toBe(200);

    await prisma.user.update({
      where: { id: user.id },
      data: { isActive: false },
    });

    const afterRes = await request(app)
      .get('/api/user/me')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(afterRes.status).toBe(403);

    const refreshRes = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', rt.cookiePair);
    expect(refreshRes.status).toBe(403);
  });

  it('PUT /user/me updates name/phone, ignores role', async () => {
    process.env.AUTH_RATE_LIMIT_MAX = '1000';

    const { user, token } = await createUser({
      name: 'Jack',
      email: 'jack@example.com',
      role: 'user',
    });

    const getRes = await request(app)
      .get('/api/user/me')
      .set('Authorization', `Bearer ${token}`);
    expect(getRes.status).toBe(200);
    expect(getRes.body.data).toMatchObject({
      id: user.id,
      name: 'Jack',
      email: 'jack@example.com',
      role: 'user',
      phone: null,
      isActive: true,
    });
    expect(getRes.body.data.password).toBeUndefined();

    const updateRes = await request(app)
      .put('/api/user/me')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Jack Updated',
        phone: '+1-555-0199',
        role: 'admin',
        isActive: false,
      });

    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data).toMatchObject({
      id: user.id,
      name: 'Jack Updated',
      email: 'jack@example.com',
      role: 'user',
      phone: '+1-555-0199',
      isActive: true,
    });

    const clearPhoneRes = await request(app)
      .put('/api/user/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ phone: null });
    expect(clearPhoneRes.status).toBe(200);
    expect(clearPhoneRes.body.data.phone).toBeNull();

    const invalidRes = await request(app)
      .put('/api/user/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: '' });
    expect(invalidRes.status).toBe(400);

    const unauthRes = await request(app).put('/api/user/me').send({ name: 'No Auth' });
    expect(unauthRes.status).toBe(401);
  });

  it('old /api/user/register, /api/user/login, and GET /api/user routes are removed', async () => {
    const { token } = await createUser({ role: 'admin' });

    const regRes = await request(app)
      .post('/api/user/register')
      .send({ name: 'Old', email: 'old@example.com', password: 'password123' });
    expect(regRes.status).toBe(404);

    const loginRes = await request(app)
      .post('/api/user/login')
      .send({ email: 'old@example.com', password: 'password123' });
    expect(loginRes.status).toBe(404);

    const listRes = await request(app)
      .get('/api/user')
      .set('Authorization', `Bearer ${token}`);
    expect(listRes.status).toBe(404);
  });
});
