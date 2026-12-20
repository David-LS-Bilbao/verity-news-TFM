import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { createServer } from '../../src/infrastructure/http/server';
import { parseFeedCommand } from '../../src/application/admin/feed-command';

vi.mock('../../src/infrastructure/database/prismaClient', () => ({ prisma: {} }));
vi.mock('../../src/infrastructure/http/routes', () => ({
  setupRoutes(app: import('express').Application) {
    app.get('/api/admin/denied', (_req, res) => { res.sendStatus(401); });
    app.get('/api/admin/test', () => { throw Object.assign(new Error('PRIVATE_MARKER'), { name:'ZodError', issues:['PRIVATE_MARKER'] }); });
    app.get('/api/admin/failed', () => { throw new Error('PRIVATE_MARKER'); });
  },
}));
describe('MBA administrative privacy', () => {
  it.each([['denied',401], ['failed',500], ['test',400]] as const)('protects %s', async (path, status) => {
    const result = await request(createServer()).get('/api/admin/' + path).set('x-request-id','PRIVATE_MARKER');
    expect(result.status).toBe(status);
    expect(result.headers['cache-control']).toContain('no-store');
    expect(result.text).not.toContain('PRIVATE_MARKER');
  });
  it('rejects invalid JSON before route handling, without diagnostics', async () => {
    const result = await request(createServer()).post('/api/admin/feed-management').type('json').send('{PRIVATE_MARKER');
    expect(result.status).toBe(400);
    expect(result.headers['cache-control']).toContain('no-store');
    expect(result.body.error.requestId).toBe(result.headers['x-request-id']);
    expect(result.text).not.toContain('PRIVATE_MARKER');
  });
  it('rejects credentials before executing or resolving a feed', () => {
    const input = { action:'sync', id:randomUUID(), expectedVersion:'a'.repeat(64), reason:'Bearer PRIVATE_MARKER' };
    expect(() => parseFeedCommand(input, randomUUID(), x=>x)).toThrow('VALIDATION_ERROR');
    expect(parseFeedCommand({...input,reason:'Comprobar el catálogo'}, randomUUID(), x=>x).command.action).toBe('sync');
  });
});
