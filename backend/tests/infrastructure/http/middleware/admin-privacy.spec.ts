import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { requestLogger } from '../../../../src/infrastructure/http/middleware/request.logger';
import { privateHttpError, protectPrivateHttp } from '../../../../src/infrastructure/http/middleware/private-http';
import { createAdminOperationGuard } from '../../../../src/infrastructure/http/middleware/admin-operation.middleware';
import { InfrastructureError } from '../../../../src/domain/errors/infrastructure.error';
import { feedAction } from '../../../../src/infrastructure/http/routes/feed-management.routes';

const sink = vi.hoisted(() => ({ lines: [] as string[], crumbs: vi.fn() }));
vi.mock('../../../../src/infrastructure/monitoring/sentry', () => ({ addBreadcrumb: sink.crumbs }));
vi.mock('../../../../src/infrastructure/logger/logger', async () => {
  const { default: pino } = await import('pino');
  const { SentryStream } = await import('../../../../src/infrastructure/logger/sentry-stream');
  const stream = new SentryStream();
  // Never rely on the silent test logger to verify absence of sensitive data.
  return { logger: pino({ level: 'info' }, { write(line: string) {
    sink.lines.push(line);
    stream.write(line);
  } }) };
});

function fixture() {
  const app = express();
  app.use(protectPrivateHttp, requestLogger, express.json({ limit: 256 }));
  const route = '/api/admin/users/:uid/access';
  app.get(route, (_req, res) => { res.json({ ok: true }); });
  app.post(route, (_req, res, next) => { res.locals.adminActor = { uid: 'operator' }; next(); },
    createAdminOperationGuard()(async (_req, res) => { res.json({ ok: true }); }));
  app.get('/api/admin/denied', (_req, res) => { res.sendStatus(403); });
  app.get('/api/admin/limit', (_req, res) => { res.sendStatus(429); });
  app.get('/api/admin/fault', () => { throw new InfrastructureError('PRIVATE_MARKER_DIAGNOSTIC'); });
  app.use(privateHttpError);
  return app;
}
const headers = { 'x-request-id': 'PRIVATE_MARKER_REQUEST', 'user-agent': 'PRIVATE_MARKER_AGENT',
  authorization: 'Bearer PRIVATE_MARKER_AUTH', cookie: 'PRIVATE_MARKER_COOKIE', 'x-admin-secret': 'PRIVATE_MARKER_SECRET' };
const url = '/api/admin/users/PRIVATE_MARKER_UID/access?cursor=PRIVATE_MARKER_CURSOR';

describe('private administrative HTTP boundary', () => {
  beforeEach(() => { sink.lines.length = 0; sink.crumbs.mockClear(); });
  it.each([['/denied', 403], ['/limit', 429], ['/fault', 500], ['/users/PRIVATE_MARKER_UID/access', 200]] as const)(
    'limits the active logger and telemetry for %s', async (path, status) => {
      const result = await request(fixture()).get('/api/admin' + path + '?cursor=PRIVATE_MARKER_CURSOR').set(headers);
      expect(result.status).toBe(status);
      expect(result.headers['cache-control']).toContain('no-store');
      expect(result.text).not.toContain('PRIVATE_MARKER');
      expect(sink.lines.join('')).not.toContain('PRIVATE_MARKER');
      expect(sink.lines.some(line => JSON.parse(line).res?.statusCode === status)).toBe(true);
      expect(sink.crumbs).not.toHaveBeenCalled();
      if (status === 500) {
        expect(result.body.error.requestId).toBe(result.headers['x-request-id']);
        expect(JSON.parse(sink.lines[0]).requestId).toBe(result.body.error.requestId);
      }
    });
  it.each([['{PRIVATE_MARKER_BAD_JSON',400], [JSON.stringify({ data: 'PRIVATE_MARKER'.repeat(30) }),413]] as const)(
    'prevents parser errors from reaching generic diagnostics (%s)', async (body, status) => {
      const result = await request(fixture()).post(url).set(headers).type('json').send(body);
      expect(result.status).toBe(status);
      expect(result.headers['cache-control']).toContain('no-store');
      expect(result.text + sink.lines.join('')).not.toContain('PRIVATE_MARKER');
      expect(sink.lines).toHaveLength(1);
      expect(sink.crumbs).not.toHaveBeenCalled();
    });
  it('retains the route template for authorized writes without copying input', async () => {
    await request(fixture()).post(url).set(headers).send({ reason: 'PRIVATE_MARKER_BODY' }).expect(200);
    const logs = sink.lines.map(line => JSON.parse(line));
    expect(logs).toContainEqual(expect.objectContaining({ event:'admin.operation', resource:'/api/admin/users/:uid/access' }));
    expect(sink.lines.join('')).not.toContain('PRIVATE_MARKER');
    expect(sink.crumbs).not.toHaveBeenCalled();
  });
  it('blocks private reasons before accepting a feed operation', () => {
    const input = { action:'sync', id:'a'.repeat(24), expectedVersion:'1', reason:'Verificar canal de noticias' };
    expect(feedAction.safeParse(input).success).toBe(true);
    expect(feedAction.safeParse({ ...input, reason:'Contacto lector@example.invalid' }).success).toBe(false);
  });
});
