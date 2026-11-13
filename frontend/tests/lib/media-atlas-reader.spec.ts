import { afterEach, describe, expect, it, vi } from 'vitest';
import { readMediaAtlas } from '@/lib/server/media-atlas-reader';
import { GET, POST, PUT, PATCH, DELETE } from '@/app/api/media-atlas/[...segments]/route';
const ID = '11111111-1111-4111-8111-111111111111';
const COUNTRY = '22222222-2222-4222-8222-222222222222';
const env = { NODE_ENV: 'test', MBA_API_BASE_URL: 'http://127.0.0.1:3002/api' };
const country = { id: COUNTRY, code: 'ES', name: 'España', internalSecret: 'private' };
const outlet = { id: ID, countryId: COUNTRY, name: 'Medio', websiteUrl: 'https://example.test', rawJson: 'private' };
const profile = { outletId: ID, status: 'INSUFFICIENT_DATA', dominantLabel: null, totalPoliticalArticles: 3, totalCompletedAnalyses: 2, minimumSampleRequired: 5, distribution: { LEFT: 0, CENTER_LEFT: 1, CENTER: 1, CENTER_RIGHT: 0, RIGHT: 0, UNCLEAR: 0 }, adminSecret: 'private' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const request = (suffix = '') => new Request('http://localhost/api/media-atlas/countries' + suffix);
const call = (segments: string[], body: unknown) => readMediaAtlas(request(), segments, env, vi.fn().mockResolvedValue(json(body)));
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.useRealTimers(); });
describe('Media Atlas public read boundary', () => {
 it('uses only the trusted origin, strips extra DTO fields and never forwards reader credentials', async () => {
  const fetcher = vi.fn().mockResolvedValue(json([country]));
  const result = await readMediaAtlas(new Request('https://verity.test/api/media-atlas/countries', { headers: { Authorization: 'Bearer private', Cookie: 'session=private' } }), ['countries'], env, fetcher);
  expect(result).toEqual([{ id: COUNTRY, code: 'ES', name: 'España' }]);
  expect(fetcher).toHaveBeenCalledOnce();
  expect(fetcher).toHaveBeenCalledWith('http://127.0.0.1:3002/api/countries', expect.objectContaining({ method: 'GET', headers: { Accept: 'application/json' }, credentials: 'omit', redirect: 'error', cache: 'no-store' }));
 });
 it('preserves country IDs and returns outlets as public DTOs', async () => {
  expect(await call(['countries', 'ES', 'outlets'], [outlet])).toEqual([{ id: ID, name: 'Medio', countryId: COUNTRY, websiteUrl: 'https://example.test/' }]);
 });
 it('reads a detail and a profile without maintenance calls', async () => {
  expect(await call(['outlets', ID], outlet)).toMatchObject({ id: ID });
  const result = await call(['outlets', ID, 'bias-profile'], profile);
  expect(result).toEqual(expect.objectContaining({ status: 'INSUFFICIENT_DATA', minimumSampleRequired: 5 }));
  expect(result).not.toHaveProperty('adminSecret');
 });
 it('reads feed status and dates, stripping all unlisted fields', async () => {
  const feed = { id: COUNTRY, outletId: ID, url: 'https://example.test/rss', category: null, isActive: true, lastCheckedAt: '2026-11-12T12:00:00.000Z', rawJson: 'private' };
  const result = await call(['outlets', ID, 'feeds'], [feed]);
  expect(result).toEqual([{ id: COUNTRY, outletId: ID, url: feed.url, category: null, isActive: true, lastCheckedAt: feed.lastCheckedAt }]);
 });
 it.each([['admin'], ['admin', 'ai-usage'], ['countries', '..', 'outlets'], ['countries', '%2F', 'outlets'], ['countries', 'ES%2Fadmin', 'outlets'], ['outlets', ID, 'sync'], ['feeds', ID, 'articles'], ['outlets', 'https://evil.test'], ['outlets', ID, 'feeds', '..'], ['outlets']])('rejects forbidden route %j before fetch', async (...segments) => {
  const fetcher = vi.fn();
  await expect(readMediaAtlas(request(), segments as string[], env, fetcher)).rejects.toMatchObject({ status: 404 });
  expect(fetcher).not.toHaveBeenCalled();
 });
 it('rejects all query strings, including arbitrary URLs and admin flags', async () => {
  const fetcher = vi.fn();
  await expect(readMediaAtlas(request('?url=https://evil.test'), ['countries'], env, fetcher)).rejects.toMatchObject({ status: 400 });
  expect(fetcher).not.toHaveBeenCalled();
 });
 it.each(['POST', 'PUT', 'PATCH', 'DELETE'])('rejects %s before fetch', async method => {
  const fetcher = vi.fn(); await expect(readMediaAtlas(new Request('http://localhost/', { method }), ['countries'], env, fetcher)).rejects.toMatchObject({ status: 405 }); expect(fetcher).not.toHaveBeenCalled();
 });
 it('requires explicit production configuration and never falls back to localhost', async () => {
  const fetcher = vi.fn(); await expect(readMediaAtlas(request(), ['countries'], { NODE_ENV: 'production' }, fetcher)).rejects.toMatchObject({ status: 503 }); expect(fetcher).not.toHaveBeenCalled();
 });
 it.each(['file:///api', 'https://user:password@example.test/api', 'https://example.test/api?key=private', 'https://example.test/api#private', 'https://example.test/other'])('rejects unsafe configured base %s', async MBA_API_BASE_URL => {
  const fetcher = vi.fn(); await expect(readMediaAtlas(request(), ['countries'], { ...env, MBA_API_BASE_URL }, fetcher)).rejects.toMatchObject({ status: 503 }); expect(fetcher).not.toHaveBeenCalled();
 });
 it('turns unsafe external website schemes into absent links', async () => { expect(await call(['outlets', ID], { ...outlet, websiteUrl: 'javascript:alert(1)' })).toMatchObject({ websiteUrl: null }); });
 it.each([[], {}, { ...outlet, id: COUNTRY }, { ...outlet, countryId: 'invalid' }])('rejects malformed or foreign detail %j', async body => { await expect(call(['outlets', ID], body)).rejects.toMatchObject({ status: 502 }); });
 it('rejects foreign profile and feeds', async () => {
  await expect(call(['outlets', ID, 'bias-profile'], { ...profile, outletId: COUNTRY })).rejects.toMatchObject({ status: 502 });
  await expect(call(['outlets', ID, 'feeds'], [{ id: COUNTRY, outletId: COUNTRY, url: 'https://example.test/rss', category: null, isActive: true, lastCheckedAt: null }])).rejects.toMatchObject({ status: 502 });
 });
 it('rejects invalid profile counters and missing distribution', async () => {
  await expect(call(['outlets', ID, 'bias-profile'], { ...profile, totalCompletedAnalyses: -1 })).rejects.toMatchObject({ status: 502 });
  await expect(call(['outlets', ID, 'bias-profile'], { ...profile, distribution: {} })).rejects.toMatchObject({ status: 502 });
 });
 it('preserves real404 and maps all other upstream errors without exposing bodies', async () => {
  for (const status of [404, 401, 403, 500]) { const fetcher = vi.fn().mockResolvedValue(json({ error: 'private backend detail' }, status)); await expect(readMediaAtlas(request(), ['countries'], env, fetcher)).rejects.toMatchObject({ status: status === 404 ? 404 : 503, message: 'No se pudo consultar Media Bias Atlas.' }); }
 });
 it('bounds actual bytes even with no content-length', async () => {
  const fetcher = vi.fn().mockResolvedValue(new Response('x'.repeat(1024 * 1024 + 1), { headers: { 'content-type': 'application/json' } }));
  await expect(readMediaAtlas(request(), ['countries'], env, fetcher)).rejects.toMatchObject({ status: 502 });
 });
 it('rejects nonJSON and malformedJSON', async () => {
  for (const response of [new Response('private'), new Response('private', { headers: { 'content-type': 'application/json' } })]) { await expect(readMediaAtlas(request(), ['countries'], env, vi.fn().mockResolvedValue(response))).rejects.toMatchObject({ status: 502 }); }
 });
 it('deadline also covers providers that ignore abort', async () => {
  vi.useFakeTimers(); const fetcher = vi.fn<typeof fetch>(() => new Promise<Response>(() => {}));
  const pending = readMediaAtlas(request(), ['countries'], env, fetcher); const checked = expect(pending).rejects.toMatchObject({ status: 503 });
  await vi.advanceTimersByTimeAsync(5000); await checked; expect(fetcher.mock.calls[0][1]?.signal?.aborted).toBe(true);
 });
 it('deadline covers an unfinished response body', async () => {
  vi.useFakeTimers(); const body = new ReadableStream<Uint8Array>({ start() {} });
  const pending = readMediaAtlas(request(), ['countries'], env, vi.fn().mockResolvedValue(new Response(body, { headers: { 'content-type': 'application/json' } })));
  const checked = expect(pending).rejects.toMatchObject({ status: 503 }); await vi.advanceTimersByTimeAsync(5000); await checked;
 });
 it('Next route has safe JSON errors and no-store', async () => {
  vi.stubEnv('MBA_API_BASE_URL', env.MBA_API_BASE_URL); vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('private backend details')));
  const response = await GET(request(), { params: Promise.resolve({ segments: ['countries'] }) });
  expect(response.status).toBe(503); expect(response.headers.get('cache-control')).toBe('no-store'); expect(await response.json()).toEqual({ error: 'Media Bias Atlas no está disponible temporalmente.' });
 });
 it('Next write handlers are explicit405 and never fetch', async () => {
  const fetcher = vi.fn(); vi.stubGlobal('fetch', fetcher);
  for (const handler of [POST, PUT, PATCH, DELETE]) { const response = handler(); expect(response.status).toBe(405); expect(response.headers.get('allow')).toBe('GET'); }
  expect(fetcher).not.toHaveBeenCalled();
 });
});

it('canonicalizes uppercase UUIDs before fetching and validating profiles', async () => {
 const outletId = 'abcdefab-1234-4123-8123-abcdefabcdef';
 const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ...profile, outletId }), { headers: { 'Content-Type': 'application/json' } }));
 await expect(readMediaAtlas(request(), ['outlets', outletId.toUpperCase(), 'bias-profile'], env, fetcher)).resolves.toMatchObject({ outletId });
 expect(fetcher).toHaveBeenCalledWith(expect.stringContaining(`/outlets/${outletId}/bias-profile`), expect.anything());
});

describe('sample dates at the public boundary', () => {
 const complete = { scope: 'all_completed_labeled_political_articles', publicationFrom: '2026-11-01T12:00:00.000Z', publicationTo: '2026-11-02T12:00:00.000Z', publicationDatedCount: 2, lastAnalyzedAt: '2026-11-09T12:00:00.000Z', analysisDatedCount: 1 };
 it('preserves the actual dated subset and removes unlisted metadata', async () => {
  const result = await call(['outlets', ID, 'bias-profile'], { ...profile, sample: { ...complete, prompt: 'private', feedLastCheckedAt: '2030-01-01T00:00:00.000Z' } });
  expect(result).toMatchObject({ sample: complete });expect(JSON.stringify(result)).not.toContain('private');expect(JSON.stringify(result)).not.toContain('feedLastCheckedAt');
 });
 it('older API and explicit null metadata remain unknown without inventing dates', async () => {
  expect(await call(['outlets', ID, 'bias-profile'], profile)).toMatchObject({ sample: null });
  expect(await call(['outlets', ID, 'bias-profile'], { ...profile, sample: null })).toMatchObject({ sample: null });
 });
 it('a coherent undated subset is accepted without changing sample status', async () => {
  const undated = { ...complete, publicationFrom: null, publicationTo: null, publicationDatedCount: 0, lastAnalyzedAt: null, analysisDatedCount: 0 };
  expect(await call(['outlets', ID, 'bias-profile'], { ...profile, sample: undated })).toMatchObject({ status: 'INSUFFICIENT_DATA', sample: undated });
 });
 it.each([
  { publicationFrom: 'bad' }, { publicationTo: '2026-11-31T12:00:00.000Z' }, { publicationFrom: '2026-11-03T12:00:00.000Z' },
  { publicationDatedCount: 3 }, { analysisDatedCount: 3 }, { publicationDatedCount: -1 }, { analysisDatedCount: 0.5 },
  { publicationDatedCount: 0 }, { publicationFrom: null }, { lastAnalyzedAt: null }, { analysisDatedCount: 0 }, { scope: 'last_30_days' }
 ])('rejects incoherent provided temporal metadata %j', async changes => {
  await expect(call(['outlets', ID, 'bias-profile'], { ...profile, sample: { ...complete, ...changes } })).rejects.toMatchObject({ status: 502 });
 });
 it('future recorded dates do not cause invented recency labels or fallback timestamps', async () => {
  const future = { ...complete, lastAnalyzedAt: '2099-01-01T00:00:00.000Z' };
  expect(await call(['outlets', ID, 'bias-profile'], { ...profile, sample: future })).toMatchObject({ sample: future });
 });
});
