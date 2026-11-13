import type { IdeologyLabel, MediaBiasSample, MediaBiasProfile, MediaBiasSummary, MediaCountry, MediaFeed, MediaOutlet } from '@/lib/media-atlas.types';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LABELS: IdeologyLabel[] = ['LEFT', 'CENTER_LEFT', 'CENTER', 'CENTER_RIGHT', 'RIGHT', 'UNCLEAR'];
const MAX_BYTES = 1024 * 1024;
const MAX_ITEMS = 5000;
type Route = { kind: 'countries' | 'outlets' | 'outlet' | 'profile' | 'feeds'; path: string; id?: string };
export class MediaAtlasReadError extends Error {
  constructor(readonly status: 400 | 404 | 405 | 502 | 503) { super('No se pudo consultar Media Bias Atlas.'); }
}
function invalid(): never { throw new MediaAtlasReadError(502); }
function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return invalid();
  return value as Record<string, unknown>;
}
function text(value: unknown, max = 500): string {
  if (typeof value !== 'string' || !value.trim() || value.length > max) return invalid();
  return value;
}
function id(value: unknown): string { const result = text(value, 36); if (!UUID.test(result)) return invalid(); return result; }
function count(value: unknown): number { if (!Number.isSafeInteger(value) || (value as number) < 0) return invalid(); return value as number; }
function label(value: unknown): IdeologyLabel | null { if (value === null) return null; if (!LABELS.includes(value as IdeologyLabel)) return invalid(); return value as IdeologyLabel; }
function safeUrl(value: unknown): string | null {
  if (value === null) return null;
  if (typeof value !== 'string' || value.length > 2048) return null;
  try { const url = new URL(value); return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : null; }
  catch { return null; }
}
function list<T>(value: unknown, normalize: (item: unknown) => T): T[] {
  if (!Array.isArray(value) || value.length > MAX_ITEMS) return invalid();
  return value.map(normalize);
}
function country(value: unknown): MediaCountry {
  const v = record(value); const code = text(v.code, 2);
  if (!/^[A-Z]{2}$/.test(code)) return invalid();
  return { id: id(v.id), code, name: text(v.name) };
}
function summary(value: unknown): MediaBiasSummary {
  const v = record(value);
  if (!['INSUFFICIENT_DATA', 'ANALYZED'].includes(v.status as string)) return invalid();
  return { status: v.status as MediaBiasSummary['status'], dominantLabel: label(v.dominantLabel), totalPoliticalArticles: count(v.totalPoliticalArticles), totalCompletedAnalyses: count(v.totalCompletedAnalyses) };
}
function outlet(value: unknown): MediaOutlet {
  const v = record(value);
  return { id: id(v.id), name: text(v.name), countryId: id(v.countryId), websiteUrl: safeUrl(v.websiteUrl),
    ...(v.biasSummary !== undefined ? { biasSummary: v.biasSummary === null ? null : summary(v.biasSummary) } : {}) };
}
function sample(value: unknown, total: number): MediaBiasSample | null {
  if (value === undefined || value === null) return null; // Older MBA API: explicitly unknown.
  const v = record(value);
  if (v.scope !== 'all_completed_labeled_political_articles') return invalid();
  const date = (input: unknown): string | null => {
    if (input === null) return null;
    if (typeof input !== 'string' || !Number.isFinite(Date.parse(input)) || new Date(input).toISOString() !== input) return invalid();
    return input;
  };
  const publicationDatedCount = count(v.publicationDatedCount), analysisDatedCount = count(v.analysisDatedCount);
  if (publicationDatedCount > total || analysisDatedCount > total) return invalid();
  const publicationFrom = date(v.publicationFrom), publicationTo = date(v.publicationTo), lastAnalyzedAt = date(v.lastAnalyzedAt);
  if (publicationDatedCount === 0 ? publicationFrom !== null || publicationTo !== null : publicationFrom === null || publicationTo === null || Date.parse(publicationFrom) > Date.parse(publicationTo)) return invalid();
  if (analysisDatedCount === 0 ? lastAnalyzedAt !== null : lastAnalyzedAt === null) return invalid();
  return { scope: v.scope, publicationFrom, publicationTo, publicationDatedCount, lastAnalyzedAt, analysisDatedCount };
}

function profile(value: unknown, expectedId: string): MediaBiasProfile {
  const v = record(value); if (id(v.outletId) !== expectedId) return invalid();
  const distribution = record(v.distribution);
  const minimumSampleRequired = count(v.minimumSampleRequired); if (minimumSampleRequired < 1) return invalid();
  return { ...summary(v), outletId: expectedId, minimumSampleRequired,
    distribution: Object.fromEntries(LABELS.map(key => [key, count(distribution[key])])) as Record<IdeologyLabel, number>, sample: sample(v.sample, count(v.totalCompletedAnalyses)) };
}
function feed(value: unknown, expectedId: string): MediaFeed {
  const v = record(value); if (id(v.outletId) !== expectedId || typeof v.isActive !== 'boolean') return invalid();
  const url = safeUrl(v.url); if (!url) return invalid();
  const lastCheckedAt = v.lastCheckedAt === null ? null : text(v.lastCheckedAt, 64);
  if (lastCheckedAt !== null && !Number.isFinite(Date.parse(lastCheckedAt))) return invalid();
  return { id: id(v.id), outletId: expectedId, url, category: v.category === null ? null : text(v.category), isActive: v.isActive, lastCheckedAt };
}
function allowedRoute(segments: readonly string[]): Route {
  if (segments.length === 1 && segments[0] === 'countries') return { kind: 'countries', path: '/countries' };
  if (segments.length === 3 && segments[0] === 'countries' && /^[A-Z]{2}$/.test(segments[1]) && segments[2] === 'outlets') return { kind: 'outlets', path: `/countries/${segments[1]}/outlets` };
  if (segments[0] === 'outlets' && UUID.test(segments[1] ?? '')) {
    const outletId = segments[1].toLowerCase();
    if (segments.length === 2) return { kind: 'outlet', path: `/outlets/${outletId}`, id: outletId };
    if (segments.length === 3 && segments[2] === 'bias-profile') return { kind: 'profile', path: `/outlets/${outletId}/bias-profile`, id: outletId };
    if (segments.length === 3 && segments[2] === 'feeds') return { kind: 'feeds', path: `/outlets/${outletId}/feeds`, id: outletId };
  }
  throw new MediaAtlasReadError(404);
}
function baseUrl(env: { MBA_API_BASE_URL?: string; NODE_ENV?: string }): string {
  const configured = env.MBA_API_BASE_URL?.trim();
  const raw = configured || (env.NODE_ENV !== 'production' ? 'http://127.0.0.1:3002/api' : '');
  try {
    const url = new URL(raw);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash || !/^\/(?:[a-zA-Z0-9_-]+\/)*api\/?$/.test(url.pathname)) throw new Error();
    return url.href.replace(/\/$/, '');
  } catch { throw new MediaAtlasReadError(503); }
}
async function boundedJson(response: Response): Promise<unknown> {
  if (!response.headers.get('content-type')?.toLowerCase().startsWith('application/json') || !response.body) { void response.body?.cancel().catch(() => {}); return invalid(); }
  const reader = response.body.getReader(); const chunks: Uint8Array[] = []; let bytes = 0;
  try {
    for (;;) { const { done, value } = await reader.read(); if (done) break; bytes += value.byteLength; if (bytes > MAX_BYTES) return invalid(); chunks.push(value); }
    const body = new Uint8Array(bytes); let offset = 0;
    for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.byteLength; }
    try { return JSON.parse(new TextDecoder().decode(body)); } catch { return invalid(); }
  } finally { void reader.cancel().catch(() => {}); reader.releaseLock(); }
}
export async function readMediaAtlas(
  request: Request,
  segments: readonly string[],
  env: { MBA_API_BASE_URL?: string; NODE_ENV?: string } = process.env,
  fetchImpl: typeof fetch = fetch
): Promise<unknown> {
  if (request.method !== 'GET') throw new MediaAtlasReadError(405);
  if (new URL(request.url).search) throw new MediaAtlasReadError(400);
  const route = allowedRoute(segments); const origin = baseUrl(env);
  const controller = new AbortController(); let timer: ReturnType<typeof setTimeout> | undefined;
  const work = async () => {
    const response = await fetchImpl(origin + route.path, { method: 'GET', headers: { Accept: 'application/json' }, credentials: 'omit', redirect: 'error', cache: 'no-store', signal: controller.signal });
    if (!response.ok) { void response.body?.cancel().catch(() => {}); throw new MediaAtlasReadError(response.status === 404 ? 404 : 503); }
    const body = await boundedJson(response);
    if (route.kind === 'countries') return list(body, country);
    if (route.kind === 'outlets') return list(body, outlet);
    if (route.kind === 'outlet') { const result = outlet(body); if (result.id !== route.id) return invalid(); return result; }
    if (route.kind === 'profile') return profile(body, route.id!);
    return list(body, value => feed(value, route.id!));
  };
  const timeout = new Promise<never>((_resolve, reject) => { timer = setTimeout(() => { controller.abort(); reject(new MediaAtlasReadError(503)); }, 5000); });
  try { return await Promise.race([work(), timeout]); }
  catch (error) { if (error instanceof MediaAtlasReadError) throw error; throw new MediaAtlasReadError(503); }
  finally { clearTimeout(timer); }
}
