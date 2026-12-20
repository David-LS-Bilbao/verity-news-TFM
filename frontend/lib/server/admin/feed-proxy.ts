import 'server-only';
import { privateReason, visibleReason } from '@/lib/admin/reason';

import { NextRequest, NextResponse } from 'next/server';
import type { FeedDomain, FeedManagementData, FeedManagementRequest, FeedOperation } from '@/lib/admin/feed-management';
import { ensureAiUsageAuth } from '@/lib/server/ai-usage-admin';
import { boundedJson, matchesRequestOrigin } from './access-proxy';
import { adminOrigin } from './proxy';

const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const errors = new Set([
  'VERSION_CONFLICT', 'IDEMPOTENCY_CONFLICT', 'VALIDATION_ERROR', 'NOT_FOUND', 'RATE_LIMITED',
  'COORDINATION_UNAVAILABLE', 'AUDIT_UNAVAILABLE', 'DUPLICATE_FEED', 'DUPLICATE_OUTLET',
  'FEED_PAUSED', 'CATALOG_LIMIT', 'LOCAL_STORAGE_BLOCKED', 'OPERATION_IN_PROGRESS', 'RECONCILIATION_REQUIRED',
]);
const headers = { 'Cache-Control': 'private, no-store' };
function reject(status: number, code: string) {
  return NextResponse.json({success: false, error: {code, message: 'No se pudo completar la operación de fuentes.'}}, {status, headers});
}
function invalid(): never { throw new Error('Invalid feed data'); }
function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid();
  return value as Record<string, unknown>;
}
function rows(value: unknown, limit: number) {
  if (!Array.isArray(value) || value.length > limit) invalid();
  return value.map(record);
}
function text(value: unknown, max = 128): string {
  if (typeof value !== 'string' || !value.trim() || value.length > max || /[\u0000-\u001f\u007f]/.test(value)) invalid();
  return value;
}
function bool(value: unknown) { return typeof value === 'boolean' ? value : invalid(); }
function count(value: unknown) {
  if (value === null) return null;
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : invalid();
}
function instant(value: unknown): string {
  const stamp = text(value, 40);
  return new Date(stamp).toISOString() === stamp ? stamp : invalid();
}
function address(value: unknown): string {
  const raw = text(value, 2048);
  const url = new URL(raw);
  if (!['http:', 'https:'].includes(url.protocol) || url.port || url.username || url.password || /[\s\\#]/.test(raw)) invalid();
  for (const key of url.searchParams.keys()) {
    if (/^(?:(?:access[_-]?)?token|secret|password|pass|key|api[_-]?key|auth|signature|x-amz-.+)$/i.test(key)) invalid();
  }
  return raw;
}
function status(value: unknown): FeedOperation['status'] {
  if (value === 'COMPLETED' || value === 'PENDING' || value === 'FAILED' || value === 'PARTIAL') return value;
  return invalid();
}

function command(value: unknown, domain: FeedDomain): FeedManagementRequest {
  const body = record(value);
  const id = body.id === null ? null : text(body.id);
  const expectedVersion = body.expectedVersion === null ? null : text(body.expectedVersion);
  const reason = text(body.reason, 500).trim();
  if ((id === null) !== (expectedVersion === null) || Array.from(reason).length < 10 || privateReason(reason)) invalid();
  const base = {id, expectedVersion, reason};
  let result: FeedManagementRequest;
  if (body.action === 'sync' && id) {
    result = {...base, action: 'sync'};
  } else if (body.action === 'outlet' && domain === 'mba') {
    result = {...base, action: 'outlet', countryId: text(body.countryId), name: text(body.name, 120),
      websiteUrl: body.websiteUrl === null ? null : address(body.websiteUrl)};
  } else if (body.action === 'feed') {
    result = {...base, action: 'feed', url: address(body.url), active: bool(body.active),
      category: domain === 'mba' && body.category === null ? null : text(body.category, 80),
      ...(domain === 'mba' ? {outletId: text(body.outletId)} : {name: text(body.name, 120)})};
  } else invalid();
  if (Object.keys(body).some(key => !Object.hasOwn(result, key))) invalid();
  return result;
}

function catalogue(value: unknown, domain: FeedDomain, partial: boolean): FeedManagementData {
  const d = record(value);
  const common = {
    feeds: rows(d.feeds, domain === 'mba' ? 1000 : 200).map(f => ({
      id: text(f.id), version: text(f.version), active: bool(f.active),
      url: domain === 'mba' && partial && f.url === '' ? '' : address(f.url),
      category: domain === 'mba' && f.category === null ? null : text(f.category),
      ...(domain === 'mba' ? {outletId: text(f.outletId)} : {name: text(f.name)}),
    })),
    history: rows(d.history, 100).map(row => ({
      id: text(row.id), feedId: text(row.feedId), startedAt: instant(row.startedAt),
      ...(domain === 'verity' && row.runId !== undefined ? {
        runId: text(row.runId), feedVersion: text(row.feedVersion),
        operationId: row.operationId === null ? null : text(row.operationId),
      } : {}),
      finishedAt: row.finishedAt === null ? null : instant(row.finishedAt), status: status(row.status),
      valid: count(row.valid), created: count(row.created), repeated: count(row.repeated), failed: count(row.failed),
      error: row.error === null ? null : /^[A-Z0-9_]{1,64}$/.test(text(row.error)) ? text(row.error) : 'RSS_ERROR',
    })),
    audit: rows(d.audit, 50).map(row => ({
      id: text(row.id), actorUid: text(row.actorUid), action: text(row.action, 32), target: text(row.target),
      reason: visibleReason(text(row.reason, 500)), status: status(row.status), startedAt: instant(row.startedAt),
    })),
  };
  if (domain === 'verity') {
    if (!Array.isArray(d.categories) || d.categories.length > 100) invalid();
    return {...common, categories: d.categories.map(item => text(item, 80))};
  }
  return {
    ...common,
    countries: rows(d.countries, 250).map(c => ({id: text(c.id), name: text(c.name), code: text(c.code, 8)})),
    outlets: rows(d.outlets, 500).map(o => ({
      id: text(o.id), countryId: text(o.countryId), name: text(o.name), version: text(o.version),
      websiteUrl: o.websiteUrl === null ? null : address(o.websiteUrl), sampleSize: count(o.sampleSize),
      firstPublishedAt: o.firstPublishedAt === null ? null : instant(o.firstPublishedAt),
      lastPublishedAt: o.lastPublishedAt === null ? null : instant(o.lastPublishedAt),
    })),
  };
}

function operation(value: unknown): FeedOperation {
  const item = record(value);
  if (!UUID.test(text(item.id))) invalid();
  return {id: text(item.id), actorUid: text(item.actorUid), status: status(item.status)};
}

export async function feedProxy(request: NextRequest, domain: string) {
  let dispatched = false;
  try {
    const authorization = await ensureAiUsageAuth(request);
    if ((domain !== 'verity' && domain !== 'mba') || request.nextUrl.search) return reject(400, 'VALIDATION_ERROR');
    if (!['GET', 'POST'].includes(request.method)) return reject(405, 'VALIDATION_ERROR');
    const write = request.method === 'POST';
    const upstreamHeaders: Record<string, string> = {Authorization: authorization};
    let body: string | undefined;
    if (write) {
      const origin = request.headers.get('origin');
      if (origin !== null && !matchesRequestOrigin(request, origin)) return reject(403, 'ORIGIN_MISMATCH');
      const key = request.headers.get('idempotency-key');
      if (!key || !UUID.test(key) || !/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') ?? '')) {
        return reject(400, 'VALIDATION_ERROR');
      }
      upstreamHeaders['Content-Type'] = 'application/json';
      upstreamHeaders['Idempotency-Key'] = key;
      try { body = JSON.stringify(command(await boundedJson(request.body, 16384), domain)); }
      catch { return reject(400, 'VALIDATION_ERROR'); }
    }
    const url = adminOrigin(domain) + '/api/admin/feed-management';
    dispatched = write;
    const response = await fetch(url, {method: request.method, body, headers: upstreamHeaders,
      cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(write ? 30000 : 15000)});
    if (response.status === 401) return reject(401, 'IDENTITY_INVALID');
    if (response.status === 403) return reject(403, 'CAPABILITY_REQUIRED');
    if (response.status === 429) return reject(429, 'RATE_LIMITED');
    const raw = record(await boundedJson(response.body, 4 * 1024 * 1024));
    if (!response.ok) {
      const code = record(raw.error).code;
      if (typeof code === 'string' && errors.has(code) && [400,404,409,503].includes(response.status)) return reject(response.status, code);
      return reject(503, write ? 'RECONCILIATION_REQUIRED' : 'SOURCE_UNAVAILABLE');
    }
    const meta = record(raw.meta);
    if (raw.success !== true || meta.schemaVersion !== 'verity-admin/v1') invalid();
    const generatedAt = instant(meta.generatedAt);
    const partial = bool(meta.partial);
    const data = write ? operation(raw.data) : catalogue(raw.data, domain, partial);
    if (response.status === 202 && (!('status' in data) || data.status !== 'PENDING')) invalid();
    return NextResponse.json({success: true, data, meta: {
      schemaVersion: 'verity-admin/v1', generatedAt, observedAt: generatedAt, partial,
      period: {from: null, to: null, timezone: 'UTC'}, sources: [{key: domain, state: 'available', asOf: generatedAt}],
    }}, {status: response.status === 202 ? 202 : 200, headers});
  } catch (error) {
    if (dispatched) return reject(503, 'RECONCILIATION_REQUIRED');
    const code = error && typeof error === 'object' && 'status' in error ? error.status : null;
    if (code === 401 || code === 403) return reject(code, code === 401 ? 'IDENTITY_INVALID' : 'CAPABILITY_REQUIRED');
    return reject(503, 'SOURCE_UNAVAILABLE');
  }
}
