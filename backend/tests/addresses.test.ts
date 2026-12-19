import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import request from 'supertest';
import { prisma, resetDb, createUser } from './helpers';
import app from '../src/app';

const sampleAddress = (overrides: Record<string, unknown> = {}) => ({
  fullName: 'Jane Doe',
  phone: '+1-555-0101',
  line1: '100 Market St',
  line2: 'Apt 4B',
  city: 'San Francisco',
  state: 'CA',
  postalCode: '94105',
  country: 'US',
  ...overrides,
});

describe('Addresses API', () => {
  beforeEach(async () => {
    await resetDb();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('requires authentication on all address endpoints (401)', async () => {
    const fakeId = '11111111-1111-4111-8111-111111111111';

    expect((await request(app).get('/api/addresses')).status).toBe(401);
    expect((await request(app).post('/api/addresses').send(sampleAddress())).status).toBe(401);
    expect((await request(app).put(`/api/addresses/${fakeId}`).send({ city: 'LA' })).status).toBe(401);
    expect((await request(app).put(`/api/addresses/${fakeId}/default`)).status).toBe(401);
    expect((await request(app).delete(`/api/addresses/${fakeId}`)).status).toBe(401);
  });

  it('validates required address fields (400)', async () => {
    const { token } = await createUser();

    const res = await request(app)
      .post('/api/addresses')
      .set('Authorization', `Bearer ${token}`)
      .send({ fullName: '' });

    expect(res.status).toBe(400);
    expect(Array.isArray(res.body.errors)).toBe(true);
  });

  it('first address becomes default', async () => {
    const { token } = await createUser();

    const createRes = await request(app)
      .post('/api/addresses')
      .set('Authorization', `Bearer ${token}`)
      .send(sampleAddress({ isDefault: false }));

    expect(createRes.status).toBe(201);
    expect(createRes.body.data.isDefault).toBe(true);
    expect(createRes.body.data.fullName).toBe('Jane Doe');

    const listRes = await request(app)
      .get('/api/addresses')
      .set('Authorization', `Bearer ${token}`);

    expect(listRes.status).toBe(200);
    expect(listRes.body.data).toHaveLength(1);
    expect(listRes.body.data[0].isDefault).toBe(true);
  });

  it('setting default unsets previous (one default only)', async () => {
    const { user, token } = await createUser();

    const firstRes = await request(app)
      .post('/api/addresses')
      .set('Authorization', `Bearer ${token}`)
      .send(sampleAddress({ line1: '100 First St' }));
    expect(firstRes.status).toBe(201);
    const firstId = firstRes.body.data.id as string;

    const secondRes = await request(app)
      .post('/api/addresses')
      .set('Authorization', `Bearer ${token}`)
      .send(sampleAddress({ line1: '200 Second St', isDefault: false }));
    expect(secondRes.status).toBe(201);
    expect(secondRes.body.data.isDefault).toBe(false);
    const secondId = secondRes.body.data.id as string;

    const setDefaultRes = await request(app)
      .put(`/api/addresses/${secondId}/default`)
      .set('Authorization', `Bearer ${token}`);

    expect(setDefaultRes.status).toBe(200);
    expect(setDefaultRes.body.data.id).toBe(secondId);
    expect(setDefaultRes.body.data.isDefault).toBe(true);

    const thirdRes = await request(app)
      .post('/api/addresses')
      .set('Authorization', `Bearer ${token}`)
      .send(sampleAddress({ line1: '300 Third St', isDefault: true }));
    expect(thirdRes.status).toBe(201);
    expect(thirdRes.body.data.isDefault).toBe(true);
    const thirdId = thirdRes.body.data.id as string;

    // Also test updating isDefault via PUT /addresses/:id
    const updateDefaultRes = await request(app)
      .put(`/api/addresses/${firstId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ isDefault: true, city: 'Oakland' });
    expect(updateDefaultRes.status).toBe(200);
    expect(updateDefaultRes.body.data.isDefault).toBe(true);
    expect(updateDefaultRes.body.data.city).toBe('Oakland');

    const rows = await prisma.address.findMany({ where: { userId: user.id } });
    const defaults = rows.filter((r) => r.isDefault);
    expect(defaults).toHaveLength(1);
    expect(defaults[0].id).toBe(firstId);
    expect(rows.find((r) => r.id === secondId)?.isDefault).toBe(false);
    expect(rows.find((r) => r.id === thirdId)?.isDefault).toBe(false);
  });

  it('deleting default promotes newest', async () => {
    const { user, token } = await createUser();

    const a1 = await prisma.address.create({
      data: {
        userId: user.id,
        fullName: 'User',
        phone: '555-0001',
        line1: 'Oldest St',
        city: 'NYC',
        state: 'NY',
        postalCode: '10001',
        country: 'US',
        isDefault: true,
        createdAt: new Date('2025-01-01T00:00:00.000Z'),
      },
    });
    const a2 = await prisma.address.create({
      data: {
        userId: user.id,
        fullName: 'User',
        phone: '555-0002',
        line1: 'Middle St',
        city: 'NYC',
        state: 'NY',
        postalCode: '10002',
        country: 'US',
        isDefault: false,
        createdAt: new Date('2025-01-02T00:00:00.000Z'),
      },
    });
    const a3 = await prisma.address.create({
      data: {
        userId: user.id,
        fullName: 'User',
        phone: '555-0003',
        line1: 'Newest St',
        city: 'NYC',
        state: 'NY',
        postalCode: '10003',
        country: 'US',
        isDefault: false,
        createdAt: new Date('2025-01-03T00:00:00.000Z'),
      },
    });

    const delRes = await request(app)
      .delete(`/api/addresses/${a1.id}`)
      .set('Authorization', `Bearer ${token}`);

    expect(delRes.status).toBe(200);

    const remaining = await prisma.address.findMany({ where: { userId: user.id } });
    expect(remaining).toHaveLength(2);
    expect(remaining.find((r) => r.id === a3.id)?.isDefault).toBe(true);
    expect(remaining.find((r) => r.id === a2.id)?.isDefault).toBe(false);
  });

  it("cannot read/update/delete another user's address (404)", async () => {
    const owner = await createUser();
    const other = await createUser();

    const createRes = await request(app)
      .post('/api/addresses')
      .set('Authorization', `Bearer ${owner.token}`)
      .send(sampleAddress());
    expect(createRes.status).toBe(201);
    const addrId = createRes.body.data.id as string;

    const listOther = await request(app)
      .get('/api/addresses')
      .set('Authorization', `Bearer ${other.token}`);
    expect(listOther.status).toBe(200);
    expect(listOther.body.data).toHaveLength(0);

    const getOther = await request(app)
      .get(`/api/addresses/${addrId}`)
      .set('Authorization', `Bearer ${other.token}`);
    expect(getOther.status).toBe(404);

    const putOther = await request(app)
      .put(`/api/addresses/${addrId}`)
      .set('Authorization', `Bearer ${other.token}`)
      .send({ city: 'Hackville' });
    expect(putOther.status).toBe(404);

    const defaultOther = await request(app)
      .put(`/api/addresses/${addrId}/default`)
      .set('Authorization', `Bearer ${other.token}`);
    expect(defaultOther.status).toBe(404);

    const delOther = await request(app)
      .delete(`/api/addresses/${addrId}`)
      .set('Authorization', `Bearer ${other.token}`);
    expect(delOther.status).toBe(404);

    const stillExists = await prisma.address.findUnique({ where: { id: addrId } });
    expect(stillExists).not.toBeNull();
    expect(stillExists?.city).toBe('San Francisco');
  });
});
