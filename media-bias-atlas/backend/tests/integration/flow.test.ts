import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createHash } from 'node:crypto';
import request from 'supertest';
import { createServer } from '../../src/infrastructure/http/server';
import { prisma } from '../../src/infrastructure/database/prismaClient';

const app = createServer();

// Read-only evidence across domain and Observer tables, never credentials or production data.
async function snapshot() {
  const rows = await Promise.all([
    prisma.country.findMany({orderBy:{id:'asc'}}), prisma.outlet.findMany({orderBy:{id:'asc'}}),
    prisma.rssFeed.findMany({orderBy:{id:'asc'}}), prisma.article.findMany({orderBy:{id:'asc'}}),
    prisma.articleBiasAnalysis.findMany({orderBy:{id:'asc'}}), prisma.aiPromptVersion.findMany({orderBy:{id:'asc'}}),
    prisma.aiModelPricing.findMany({orderBy:{id:'asc'}}), prisma.aiOperationRun.findMany({orderBy:{id:'asc'}}),
  ]);
  return createHash('sha256').update(JSON.stringify(rows,(_key,value)=>typeof value==='bigint'?value.toString():value)).digest('hex');
}

describe('Media Bias Atlas - Integration Tests', () => {
  beforeAll(async () => {
    // Limpiar BD de test antes de empezar
    await prisma.rssFeed.deleteMany();
    await prisma.outlet.deleteMany();
    await prisma.country.deleteMany();

    // Insertar un país de prueba para las validaciones
    await prisma.country.create({
      data: {
        code: 'XX',
        name: 'Testlandia',
      },
    });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('1. GET /api/countries -> should list available test countries', async () => {
    const res = await request(app).get('/api/countries');
    
    expect(res.status).toBe(200);
    expect(res.body).toBeInstanceOf(Array);
    expect(res.body.length).toBeGreaterThan(0);
    expect(res.body[0].code).toBe('XX');
  });

  it.each([
    '/outlets', '/outlets/id/feeds', '/feeds/id/sync',
    '/feeds/id/classify-political', '/feeds/id/analyze-bias',
    '/articles/id/classify-political', '/articles/id/analyze-bias',
  ])('blocks anonymous, ordinary reader and read-only admin POST %s without changing data', async (path) => {
    const before = await snapshot();
    expect((await request(app).post('/api' + path).send({ name: 'unauthorized' })).status).toBe(401);
    expect((await request(app).post('/api' + path).set('Authorization', 'Bearer fixture-reader').send({ name: 'unauthorized' })).status).toBe(403);
    const readOnly = await request(app).post('/api' + path).set('Authorization', 'Bearer fixture-admin').send({ name: 'unauthorized' });
    expect(readOnly.status).toBe(403);
    expect(readOnly.body.error.code).toBe('CAPABILITY_REQUIRED');
    // The same identity retains reads; denial is due to missing scope, not invalid authentication.
    expect((await request(app).get('/api/admin/overview').set('Authorization','Bearer fixture-admin')).status).toBe(200);
    expect(await snapshot()).toBe(before);
  });

  it('2. POST /api/outlets -> should create a new outlet for the existing country', async () => {
    const payload = {
      countryCode: 'XX',
      name: 'The Test Times',
      websiteUrl: 'https://thetesttimes.example.com',
    };

    const res = await request(app).post('/api/outlets').set('Authorization', 'Bearer fixture-admin-mba-writer').send(payload);

    expect(res.status).toBe(201);
    expect(res.body).toHaveProperty('id');
    expect(res.body.name).toBe('The Test Times');
  });

  it('3. GET /api/countries/:code/outlets -> should list the newly created outlet', async () => {
    const res = await request(app).get('/api/countries/XX/outlets');

    expect(res.status).toBe(200);
    expect(res.body).toBeInstanceOf(Array);
    // There should be exactly 1, the one we just created
    expect(res.body.length).toBe(1);
    expect(res.body[0].name).toBe('The Test Times');
  });

  it('4. POST /api/outlets -> should return 400 for invalid properties', async () => {
    const invalidPayload = {
      countryCode: 'X', // Invalid, must be 2 chars
      name: 'T', // Invalid, must be at least 2 chars
      websiteUrl: 'not-a-url', // Invalid
    };

    const res = await request(app).post('/api/outlets').set('Authorization', 'Bearer fixture-admin-mba-writer').send(invalidPayload);

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Validation Error');
  });

  it('5. POST /api/outlets -> should return 404 if Country does not exist', async () => {
    const payload = {
      countryCode: 'ZZ', // Does not exist
      name: 'Non Existent Times',
    };

    const res = await request(app).post('/api/outlets').set('Authorization', 'Bearer fixture-admin-mba-writer').send(payload);

    expect(res.status).toBe(404);
    expect(res.body.message).toBe('Recurso no encontrado.');
  });
});
