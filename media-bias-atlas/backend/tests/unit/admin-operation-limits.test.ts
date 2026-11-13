import express from 'express';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAdminOperationLimits } from '../../src/infrastructure/http/middleware/admin-operation-limits';
afterEach(() => vi.unstubAllEnvs());
describe('MBA administrative operation limits', () => {
  it('limits writes per trusted uid, allows another admin and resets after a minute', async () => {
    let now = 0; const limits = createAdminOperationLimits({ writesPerMinute: 2, maxConcurrent: 1, now: () => now });
    const operation = vi.fn((_req, res) => res.sendStatus(200));
    const app = express(); app.use((req, res, next) => { res.locals.adminActor = { uid: req.get('x-fixture-uid') || 'one' }; next(); });
    app.post('/write', limits.rate, operation);
    expect((await request(app).post('/write')).status).toBe(200);
    expect((await request(app).post('/write')).status).toBe(200);
    const rejected = await request(app).post('/write'); expect(rejected.status).toBe(429); expect(rejected.headers['retry-after']).toBe('60');
    expect(operation).toHaveBeenCalledTimes(2);
    expect((await request(app).post('/write').set('x-fixture-uid', 'two')).status).toBe(200);
    now = 60000; expect((await request(app).post('/write')).status).toBe(200);
  });
  it('keeps a heavy slot until work completes, including a closed client response', async () => {
    const limits = createAdminOperationLimits({ writesPerMinute: 10, maxConcurrent: 1 });
    let finish: () => void = () => {}; const work = new Promise<void>((resolve) => { finish = resolve; });
    let started: () => void = () => {}; const ready = new Promise<void>((resolve) => { started = resolve; });
    const operation = vi.fn(async (_req, res) => { started(); res.sendStatus(200); await work; });
    const app = express(); app.post('/heavy', limits.heavy(operation));
    const first = request(app).post('/heavy').then((res) => res); await ready;
    await first;
    expect((await request(app).post('/heavy')).status).toBe(429);
    expect(operation).toHaveBeenCalledOnce(); finish(); await Promise.resolve(); await Promise.resolve();
    expect((await request(app).post('/heavy')).status).toBe(200);
  });
  it.each(['0','-1','abc','1.5','1001'])('rejects invalid write limit %s', (value) => {
    vi.stubEnv('MBA_ADMIN_WRITES_PER_MINUTE', value); expect(() => createAdminOperationLimits()).toThrow('MBA_ADMIN_WRITES_PER_MINUTE');
  });
  it.each(['0','-1','abc','1.5','11'])('rejects invalid concurrency limit %s', (value) => {
    vi.stubEnv('MBA_ADMIN_MAX_CONCURRENT_OPERATIONS', value); expect(() => createAdminOperationLimits()).toThrow('MBA_ADMIN_MAX_CONCURRENT_OPERATIONS');
  });
});

describe('explicit MBA limit options fail closed', () => {
 it.each([0, -1, 1.5, NaN, Infinity, 1001, null, '2'])('rejects unsafe writesPerMinute %s', value => {
  expect(() => createAdminOperationLimits({ writesPerMinute: value as number, maxConcurrent: 1 })).toThrow('MBA_ADMIN_WRITES_PER_MINUTE');
 });
 it.each([0, -1, 1.5, NaN, Infinity, 11, null, '2'])('rejects unsafe maxConcurrent %s', value => {
  expect(() => createAdminOperationLimits({ writesPerMinute: 10, maxConcurrent: value as number })).toThrow('MBA_ADMIN_MAX_CONCURRENT_OPERATIONS');
 });
});

it('rejects a trailing line terminator in operational environment limits', () => {
  vi.stubEnv('MBA_ADMIN_WRITES_PER_MINUTE', '10\n');
  try { expect(() => createAdminOperationLimits()).toThrow(); } finally { vi.unstubAllEnvs(); }
});
