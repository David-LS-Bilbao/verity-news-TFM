/**
 * Health Routes Unit Tests
 */

import { describe, it, expect, vi } from 'vitest';
import type { Router } from 'express';

describe('health.routes', () => {
  const getRouteHandler = (router: Router, path: string) => {
    const layer = (router as any).stack.find((item: any) => item.route?.path === path);
    return layer?.route?.stack?.[0]?.handle;
  };

  it('registra rutas de health base, check y readiness', async () => {
    const healthController = {
      check: vi.fn(),
      readiness: vi.fn(),
    };

    const mod = await import('../../../../src/infrastructure/http/routes/health.routes');
    const router = mod.createHealthRoutes(healthController as any);

    const healthHandler = getRouteHandler(router, '/');
    const checkHandler = getRouteHandler(router, '/check');
    const readinessHandler = getRouteHandler(router, '/readiness');

    const req = {} as any;
    const res = {} as any;

    healthHandler(req, res);
    checkHandler(req, res);
    readinessHandler(req, res);

    expect(healthController.check).toHaveBeenCalledTimes(2);
    expect(healthController.check).toHaveBeenCalledWith(req, res);
    expect(healthController.readiness).toHaveBeenCalledWith(req, res);
  });

  it('no publica el endpoint temporal de diagnóstico de Sentry', async () => {
    const mod = await import('../../../../src/infrastructure/http/routes/health.routes');
    const router = mod.createHealthRoutes({} as any);
    expect(getRouteHandler(router, '/test-sentry-breadcrumbs')).toBeUndefined();
  });
});
