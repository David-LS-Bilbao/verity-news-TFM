import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';
import { z } from 'zod';
const state = vi.hoisted(() => ({ error: Object.assign(new Error('fixture-sensitive-provider-message'), { code: '' }) }));
vi.mock('../../src/infrastructure/http/routes', () => ({ setupRoutes: (app: any) => {
  app.get('/fixture-error', (_req: any, _res: any, next: any) => next(state.error));
} }));
import { createServer } from '../../src/infrastructure/http/server';
describe('HTTP errors omit provider/internal messages', () => {
  it('returns structured validation issues without echoing submitted values', async () => {
    const parsed = z.object({ count: z.number() }).safeParse({ count: 'private-token' });
    expect(parsed.success).toBe(false);
    if (parsed.success) return;
    state.error = parsed.error;
    const response = await request(createServer()).get('/fixture-error');
    expect(response.status).toBe(400);
    expect(response.body.error).toBe('Validation Error');
    expect(response.body.details[0]).toMatchObject({ code: 'invalid_type', path: ['count'] });
    expect(JSON.stringify(response.body)).not.toContain('private-token');
  });
  it.each([
    ['', 'fixture-sensitive-provider-message', 500],
    ['P1001', 'fixture-sensitive-database-credentials', 503],
    ['', 'fixture-sensitive resource not found', 404],
  ])('sanitizes code %s', async (code, message, status) => {
    state.error = Object.assign(new Error(String(message)), { code: String(code) });
    const response = await request(createServer()).get('/fixture-error');
    expect(response.status).toBe(status);
    expect(JSON.stringify(response.body)).not.toContain('fixture-sensitive');
  });
});
