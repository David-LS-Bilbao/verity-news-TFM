import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { createServer } from '../../src/infrastructure/http/server';
import { closePrismaClient, getPrismaClient } from '../../src/infrastructure/persistence/prisma.client';

const prisma = getPrismaClient();
const app = createServer();
const id = randomUUID();

describe('Environment smoke: real HTTP and disposable PostgreSQL', () => {
  beforeAll(async () => {
    await prisma.article.create({ data: {
      id, title: 'Smoke fixture article', url: `https://smoke.example/${id}`,
      source: 'Integration fixture', publishedAt: new Date(), category: 'general', language: 'es',
    } });
  });
  afterAll(async () => {
    await prisma.article.deleteMany({ where: { id } });
    await closePrismaClient();
  });
  it('health confirma API viva con respuesta exacta', async () => {
    const response = await request(app).get('/health/check');
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ status: 'ok', service: 'verity-news-api' });
  });
  it('readiness confirma consulta real a la base aislada', async () => {
    const response = await request(app).get('/health/readiness');
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ status: 'ready', database: 'connected' });
  });
  it('el detalle devuelve la noticia realmente persistida', async () => {
    const response = await request(app).get(`/api/news/${id}`);
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ success: true, data: { id, title: 'Smoke fixture article' } });
  });
});
