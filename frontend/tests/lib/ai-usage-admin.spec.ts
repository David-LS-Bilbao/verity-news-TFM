// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
vi.mock('server-only', () => ({}));
import { NextRequest } from 'next/server';
import { GET as overview } from '@/app/api/internal/ai-usage/overview/route';
import { GET as runs } from '@/app/api/internal/ai-usage/runs/route';
import { GET as prompts } from '@/app/api/internal/ai-usage/prompts/route';
import { GET as compare } from '@/app/api/internal/ai-usage/compare/route';
import { GET as session } from '@/app/api/internal/ai-usage/session/route';

const request = (token?: string) => new NextRequest('http://localhost/api/internal/ai-usage/overview', {
  headers: token ? { Authorization: `Bearer ${token}` } : {},
});
const json = (body: unknown, status = 200) => Response.json(body, { status });
const verified = () => json({ success: true, data: { admin: true, uid: 'admin-a' } });
const fetchMock = vi.fn();
beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock); fetchMock.mockReset();
  vi.stubEnv('ADMIN_API_SECRET', 'internal-test-secret');
  vi.stubEnv('AI_USAGE_VERITY_API_URL', 'http://verity.test');
  vi.stubEnv('AI_USAGE_MBA_API_URL', 'http://mba.test');
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe('AI Observer proxy authorization', () => {
  it.each([overview, runs, prompts, compare, session])('denies missing identity before fetching any source', async handler => {
    expect((await handler(request())).status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it.each([overview, runs, prompts, compare])('denies ordinary users without source queries', async handler => {
    fetchMock.mockResolvedValue(json({ success: false }, 403));
    expect((await handler(request('ordinary'))).status).toBe(403);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe('http://verity.test/api/admin/session');
  });
  it.each([401, 403, 503])('retains auth status %s', async status => {
    fetchMock.mockResolvedValue(json({}, status));
    expect((await session(request('token'))).status).toBe(status);
  });
  it('does not authorize a successful ordinary profile response', async () => {
    fetchMock.mockResolvedValue(json({ success: true, data: { uid: 'ordinary', plan: 'PREMIUM' } }));
    expect((await session(request('token'))).status).toBe(503);
  });
  it('fails closed on identity outage without leaking provider errors', async () => {
    fetchMock.mockRejectedValue(new Error('secret backend credentials'));
    const response = await overview(request('token'));
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain('secret backend');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it.each(['development', 'production'])('ignores auth bypass in %s', async environment => {
    vi.stubEnv('NODE_ENV', environment);
    vi.stubEnv('AI_USAGE_DEV_BYPASS_AUTH', 'true');
    expect((await overview(request())).status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it('forwards the verified bearer and server secret to both sources', async () => {
    fetchMock.mockResolvedValueOnce(verified())
      .mockResolvedValue(json({ data: { total: 0, runs: [] } }));
    expect((await runs(request('admin-token'))).status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    for (const [, options] of fetchMock.mock.calls.slice(1)) {
      expect(options.headers).toEqual({ Authorization: 'Bearer admin-token', 'x-admin-secret': 'internal-test-secret' });
      expect(options.cache).toBe('no-store');
      expect(options.redirect).toBe('error');
    }
  });
  it.each([401, 403])('a source denial %s rejects even a partially successful result', async status => {
    fetchMock.mockResolvedValueOnce(verified()).mockResolvedValueOnce(json({ data: { total: 0, runs: [] } }))
      .mockResolvedValueOnce(json({}, status));
    expect((await runs(request('admin-token'))).status).toBe(status);
  });
  it('rejects an identity outage at a source rather than hiding it as partial data', async () => {
    fetchMock.mockResolvedValueOnce(verified()).mockResolvedValueOnce(json({ data: { total: 0, runs: [] } }))
      .mockResolvedValueOnce(json({code:'IDENTITY_UNAVAILABLE'},503));
    const response=await runs(request('admin-token'));
    expect(response.status).toBe(503);
    expect(response.headers.get('cache-control')).toBe('no-store');
  });
  it('allows a source outage as partial data only after successful admin verification', async () => {
    fetchMock.mockResolvedValueOnce(verified()).mockResolvedValueOnce(json({ data: { total: 0, runs: [] } }))
      .mockRejectedValueOnce(new Error('private source credentials'));
    const response = await runs(request('admin-token'));
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.sources[1].available).toBe(false);
    expect(JSON.stringify(body)).not.toContain('private source');
  });
  it('never substitutes a cron credential for the admin source credential', async () => {
    vi.stubEnv('ADMIN_API_SECRET', ''); vi.stubEnv('CRON_SECRET', 'cron-only');
    fetchMock.mockResolvedValueOnce(verified());
    expect((await runs(request('admin-token'))).status).toBe(500);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('AI Observer malformed source isolation', () => {
  const healthyOverview = () => ({ filters: { from: null, to: null }, totals: { runs: 0, promptTokens: 0,
    completionTokens: 0, totalTokens: 0, estimatedCostMicrosEur: '0', avgLatencyMs: null,
    tokenizedRuns: 0, costedRuns: 0, latencyRuns: 0 }, byStatus: [], byModule: [], byOperation: [], byProviderModel: [], recentErrors: [] });
  it('keeps a healthy overview when another source returns a valid JSON object without its contract', async () => {
    fetchMock.mockResolvedValueOnce(verified()).mockResolvedValueOnce(json({ data: healthyOverview() }))
      .mockResolvedValueOnce(json({ data: {} }));
    const response = await overview(request('admin-token'));
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.sources[0].available).toBe(true); expect(body.sources[1].available).toBe(false);
    expect(body.data.totals.runs).toBe(0);
  });
  it.each([null, { total: 1, runs: [{}] }, { total: -1, runs: [] }, { total: 1, runs: 'invalid' }])
    ('does not forward malformed run data from an otherwise successful source: %j', async malformed => {
      fetchMock.mockResolvedValueOnce(verified()).mockResolvedValueOnce(json({ data: { total: 0, runs: [] } }))
        .mockResolvedValueOnce(json({ data: malformed }));
      const response = await runs(request('admin-token'));
      expect(response.status).toBe(200);
      const body = await response.json(); expect(body.sources[1].available).toBe(false); expect(body.data.runs).toEqual([]);
    });
});

it('returns a controlled unavailable response when both source contracts are invalid', async () => {
  fetchMock.mockResolvedValueOnce(verified()).mockResolvedValueOnce(json({data:{}})).mockResolvedValueOnce(json({data:{}}));
  const response=await overview(request('admin-token'));
  expect(response.status).toBe(502); expect(response.headers.get('cache-control')).toBe('no-store');
});

describe('AI Observer redacted nonempty source aggregation', () => {
 it('keeps a source available when its real run identifiers were intentionally redacted', async () => {
  const row = { id: 'real-shaped-run', module: 'verity', operationKey: 'article_analysis', status: 'COMPLETED', provider: 'gemini', model: 'gemini-2.5-flash', requestId: null, correlationId: null, errorCode: null, errorMessage: null, createdAt: '2026-11-14T10:00:00.000Z', endpoint: null, userId: null, entityType: 'article', entityId: null, promptVersionId: null, completedAt: '2026-11-14T10:00:01.000Z', promptTokens: 100, completionTokens: 50, totalTokens: 150, latencyMs: 1000, estimatedCostMicrosEur: '340', promptVersion: null, metadataJson: null };
  fetchMock.mockResolvedValueOnce(verified()).mockResolvedValueOnce(json({ success: true, data: { total: 1, runs: [row] } })).mockResolvedValueOnce(json({ success: true, data: { total: 0, runs: [] } }));
  const response = await runs(request('admin-token')); expect(response.status).toBe(200);
  const body = await response.json(); expect(body.sources.find((source: { key: string }) => source.key === 'verity').available).toBe(true);
  expect(body.data.runs).toHaveLength(1); expect(body.data.runs[0]).toMatchObject({ requestId: null, correlationId: null, sourceSystem: 'verity' });
 });
});
