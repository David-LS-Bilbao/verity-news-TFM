/** Legacy clients receive a migration response only after the original authorization checks. */
import { Router, Request, Response, NextFunction } from 'express';
import { IngestController } from '../controllers/ingest.controller';
import { requireAdministrator, requireAdministrativeCapability } from '../middleware/admin-auth.middleware';
// No unaudited write path, even with a valid legacy cron secret.
function retired(_req: Request, res: Response) {
  res.status(410).json({ success: false, error: { code: 'USE_FEED_MANAGEMENT', message: 'Utiliza Administración de fuentes.' } });
}
import {
  globalIngestRateLimiter,
  categoryIngestRateLimiter,
  statusCheckRateLimiter,
  publicTriggerRateLimiter,
} from '../middleware/rate-limit.middleware';

function requireCronSecret(req: Request, res: Response, next: NextFunction): void {
  const providedSecret = req.header('x-cron-secret');
  const expectedSecret = process.env.CRON_SECRET || '';

  if (!expectedSecret || !providedSecret || providedSecret !== expectedSecret) {
    res.status(401).json({
      success: false,
      error: 'Unauthorized',
    });
    return;
  }

  next();
}

export function createIngestRoutes(_ingestController: IngestController): Router {
  const router = Router();

  router.post(
    '/trigger',
    requireAdministrator,
    requireAdministrativeCapability('sources.sync'),
    publicTriggerRateLimiter, // 1 req/5min to prevent abuse
    retired
  );

  router.post(
    '/news',
    requireAdministrator,
    requireAdministrativeCapability('sources.sync'),
    requireCronSecret,
    categoryIngestRateLimiter, // Apply moderate rate limiting
    retired
  );

  router.post(
    '/all',
    requireAdministrator,
    requireAdministrativeCapability('sources.sync'),
    requireCronSecret,
    globalIngestRateLimiter, // Apply strict rate limiting (CRITICAL)
    retired
  );

  router.get(
    '/status',
    requireAdministrator,
    requireCronSecret,
    statusCheckRateLimiter, // Apply lenient rate limiting
    retired
  );

  return router;
}
