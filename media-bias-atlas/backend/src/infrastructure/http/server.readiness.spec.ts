import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createServer } from './server';

describe('MBA readiness', () => {
  it('distinguishes process health from a ready database', async () => {
    const app = createServer(async () => { throw new Error('private database connection detail'); });
    await request(app).get('/health').expect(200);
    const response = await request(app).get('/health/readiness').expect(503);
    expect(response.body).toEqual({ status: 'not_ready', service: 'media-bias-atlas', database: 'disconnected' });
    expect(JSON.stringify(response.body)).not.toContain('private database connection detail');
  });

  it('reports readiness only after the database check passes', async () => {
    const response = await request(createServer(async () => [1])).get('/health/readiness').expect(200);
    expect(response.body).toEqual({ status: 'ready', service: 'media-bias-atlas', database: 'connected' });
  });
});
