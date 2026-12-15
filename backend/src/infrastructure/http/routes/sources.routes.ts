/**
 * Sources Routes (Infrastructure Layer)
 *
 * FEATURE: RSS AUTO-DISCOVERY (Sprint 9 & 32)
 * Rutas para gestión de fuentes RSS.
 * Sprint 32: Descubrimiento automático de fuentes locales.
 */

import { Router } from 'express';
import { SourcesController } from '../controllers/sources.controller';
import { authenticate } from '../middleware/auth.middleware';
import { requireAdministrator, requireAdministrativeCapability } from '../middleware/admin-auth.middleware';

export function createSourcesRoutes(controller: SourcesController): Router {
  const router = Router();

  /**
   * POST /api/sources/discover
   * Busca por nombre en el catálogo, con descubrimiento IA opcional en clientes heredados.
   *
   * Body: { query: string, catalogOnly?: boolean }
   * Response: { success: true, data: { query: string, rssUrl: string, matches?: RssMatch[] } }
   */
  router.post('/discover', authenticate, async (req, res) => {
    await controller.discover(req, res);
  });

  /**
   * POST /api/sources/discover-local
   * Descubre periódicos locales/regionales con Gemini + Caché (Sprint 32)
   *
   * Body: { location: string, limit?: number }
   * Response: { success: true, data: { sources: [...], fromCache: boolean, location: string } }
   */
  router.post('/discover-local', authenticate, async (req, res) => {
    await controller.discoverLocal(req, res);
  });

  /**
   * GET /api/sources/cache-stats
   * Obtiene estadísticas del caché de descubrimiento local
   */
  router.get('/cache-stats', requireAdministrator, async (req, res) => {
    await controller.getCacheStats(req, res);
  });

  /**
   * POST /api/sources/clear-cache
   * Limpia el caché de descubrimiento local (admin/debugging)
   */
  router.post('/clear-cache', requireAdministrator, requireAdministrativeCapability('sources.write'), async (req, res) => {
    await controller.clearCache(req, res);
  });

  return router;
}
