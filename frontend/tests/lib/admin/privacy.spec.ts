import { describe, expect, it, vi, afterEach } from 'vitest';
import { privateReason, visibleReason } from '@/lib/admin/reason';
import { isSafeReason } from '../../../../tools/admin/reason.cjs';
import { initSentryClient } from '@/sentry.client.config';
import { initSentryServer } from '@/sentry.server.config';

const init = vi.hoisted(() => vi.fn());
vi.mock('@sentry/nextjs', () => ({ init }));
afterEach(() => { vi.unstubAllEnvs(); init.mockReset(); });

describe('admin privacy at the browser and proxy boundary', () => {
  it.each([
    'Revisión del límite mensual', 'Correo lector@example.invalid', 'Teléfono 612 345 678',
    'Contacto 12345678Z', 'Clave: ejemplo', 'Authorization: Basic demo',
    'Revisión con https://test:local@feed.invalid/rss', 'Revisar el catálogo RSS',
    'Actualizar el plan de base', 'Bearer marcador', 'Contraseña = ejemplo',
    'Revisar acceso \u200btemporal', 'ｔｏｋｅｎ＝muestra',
  ])('agrees with the server on privacy of %s', reason => {
    expect(privateReason(reason)).toBe(!isSafeReason(reason));
    expect(visibleReason(reason)).toBe(isSafeReason(reason) ? reason : 'Motivo oculto por privacidad');
  });

  it.each([initSentryClient, initSentryServer])('keeps administrative navigation and requests out of telemetry', configure => {
    vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN','https://fixture.invalid');
    vi.stubEnv('SENTRY_DSN','https://fixture.invalid');
    configure();
    const config = init.mock.calls[0][0];
    for (const url of ['/admin', '/admin/users', '/api/internal/admin/users/example', '/api/internal/ai-usage/runs']) {
      const event = { request: { url } };
      expect(config.beforeBreadcrumb({ data: { url } })).toBeNull();
      expect(config.beforeBreadcrumb({ data: { from: url, to: '/' } })).toBeNull();
      expect(config.beforeSend(event, {})).toBeNull();
      expect(config.beforeSendTransaction({transaction:'GET ' + url})).toBeNull();
    }
    const news = { request:{url:'/news'} };
    expect(config.beforeSend(news, {})).toBe(news);
  });
});
