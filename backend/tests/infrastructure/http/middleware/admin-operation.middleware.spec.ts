import { afterEach, describe, expect, it, vi } from 'vitest';
import { EventEmitter } from 'node:events';
import { createAdminOperationGuard } from '../../../../src/infrastructure/http/middleware/admin-operation.middleware';
function context(uid = 'admin-fixture') {
  const res = Object.assign(new EventEmitter(), {
    locals: { adminActor: { uid } }, statusCode: 200,
    status: vi.fn(function(this: any, status: number) { this.statusCode = status; return this; }),
    json: vi.fn(), setHeader: vi.fn(),
  });
  return { req: { method: 'POST', baseUrl: '/api/analyze', path: '/batch' } as any, res: res as any, next: vi.fn() };
}
describe('Administrative operational limits', () => {
  afterEach(() => vi.unstubAllEnvs());
  it('bounds repeated requests by identity and expires the minute window', async () => {
    let now = 0; const wrap = createAdminOperationGuard({ writesPerMinute: 1, concurrency: 1, now: () => now });
    const work = vi.fn(async () => {}); const run = wrap(work); const first = context();
    await run(first.req, first.res, first.next);
    const second = context(); await run(second.req, second.res, second.next);
    expect(second.res.statusCode).toBe(429); expect(work).toHaveBeenCalledOnce();
    const other = context('other-admin'); await run(other.req, other.res, other.next);
    expect(other.res.statusCode).toBe(200);
    now = 60000; const after = context(); await run(after.req, after.res, after.next);
    expect(after.res.statusCode).toBe(200); expect(work).toHaveBeenCalledTimes(3);
  });
  it('retains the heavy slot across disconnect until the operation promise finishes', async () => {
    const wrap = createAdminOperationGuard({ writesPerMinute: 10, concurrency: 1 });
    let release!: () => void; const pending = new Promise<void>((resolve) => { release = resolve; });
    const work = vi.fn(() => pending); const run = wrap(work); const first = context();
    const completion = run(first.req, first.res, first.next);
    first.res.emit('close'); const blocked = context('other-admin'); await run(blocked.req, blocked.res, blocked.next);
    expect(blocked.res.statusCode).toBe(429); expect(work).toHaveBeenCalledOnce();
    release(); await completion; const next = context('other-admin'); await run(next.req, next.res, next.next);
    expect(next.res.statusCode).toBe(200); expect(work).toHaveBeenCalledTimes(2);
  });
  it('releases a failed operation and delegates the error without another job running', async () => {
    const wrap = createAdminOperationGuard({ writesPerMinute: 10, concurrency: 1 });
    const error = new Error('fixture failure'); const run = wrap(vi.fn().mockRejectedValueOnce(error).mockResolvedValue(undefined));
    const first = context(); await run(first.req, first.res, first.next); expect(first.next).toHaveBeenCalledWith(error);
    const second = context(); await run(second.req, second.res, second.next); expect(second.res.statusCode).toBe(200);
  });
  it('requires a verified actor before any quota or work', async () => {
    const work = vi.fn(async () => {}); const { req, res, next } = context(); res.locals = {};
    await createAdminOperationGuard()(work)(req, res, next);
    expect(res.statusCode).toBe(401); expect(work).not.toHaveBeenCalled();
  });
  it.each(['0', '-1', '1.5', 'NaN', '1001'])('rejects invalid write limit configuration: %s', (value) => {
    vi.stubEnv('VERITY_ADMIN_WRITES_PER_MINUTE', value); expect(() => createAdminOperationGuard()).toThrow();
  });
  it('rejects unsafe concurrency configuration', () => {
    vi.stubEnv('VERITY_ADMIN_MAX_CONCURRENT_OPERATIONS', '11'); expect(() => createAdminOperationGuard()).toThrow();
  });
});

describe('explicit administrative options cannot disable limits', () => {
 it.each([0, -1, 1.5, NaN, Infinity, 1001, null, '2'])('rejects unsafe writesPerMinute %s', value => {
  expect(() => createAdminOperationGuard({ writesPerMinute: value as number })).toThrow('Invalid administrative operation limit');
 });
 it.each([0, -1, 1.5, NaN, Infinity, 11, null, '2'])('rejects unsafe concurrency %s', value => {
  expect(() => createAdminOperationGuard({ concurrency: value as number })).toThrow('Invalid administrative operation limit');
 });
});

it('rejects a trailing line terminator in operational environment limits', () => {
  vi.stubEnv('VERITY_ADMIN_WRITES_PER_MINUTE', '10\n');
  try { expect(() => createAdminOperationGuard()).toThrow(); } finally { vi.unstubAllEnvs(); }
});
