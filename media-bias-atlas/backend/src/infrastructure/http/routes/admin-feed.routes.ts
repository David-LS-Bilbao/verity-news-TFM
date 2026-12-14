import { Router, type RequestHandler, type Response } from 'express';
import { validateRssUrl } from '../../../../../../tools/admin/rss.cjs';
import { FeedCommandError, parseFeedCommand } from '../../../application/admin/feed-command';
import { MbaFeedManagement } from '../../admin/feed-management';
import { prisma } from '../../database/prismaClient';
import { auditAdminOperation } from '../middleware/admin-audit';
import { type createAdminOperationLimits } from '../middleware/admin-operation-limits';
import { requireAdmin, requireAdministrativeCapability } from '../middleware/require-admin';

function respond(res: Response, data: unknown, partial = false, http = 200) {
  const generatedAt = new Date().toISOString();
  res.status(http).json({ success: true, data, meta: { schemaVersion: 'verity-admin/v1',
    generatedAt, observedAt: generatedAt, partial,
    period: { from: null, to: null, timezone: 'UTC' },
    sources: [{ key: 'mba', state: 'available', asOf: generatedAt }] } });
}

function reject(res: Response, error: unknown) {
  const failure = error instanceof FeedCommandError ? error : new FeedCommandError(503, 'AUDIT_UNAVAILABLE');
  res.status(failure.status).json({ success: false, error: { code: failure.code, message: 'Operación MBA no disponible.' } });
}

const scope: RequestHandler = (req, res, next) => {
  const capability = req.body?.action === 'sync' ? 'sources.sync' : 'mba.write';
  requireAdministrativeCapability(capability)(req, res, next);
};

export function createFeedRoutes(limits: ReturnType<typeof createAdminOperationLimits>,
    service: Pick<MbaFeedManagement, 'list' | 'execute'> = new MbaFeedManagement(prisma)) {
  const router = Router();
  router.get('/feed-management', auditAdminOperation, requireAdmin, async (req, res) => {
    try {
      if (Object.keys(req.query).length) throw new FeedCommandError(400, 'VALIDATION_ERROR');
      const result = await service.list();
      respond(res, result.data, result.partial);
    } catch (error) { reject(res, error); }
  });
  router.post('/feed-management', auditAdminOperation, requireAdmin, scope, limits.rate, async (req, res) => {
    try {
      if (Object.keys(req.query).length || !req.is('application/json')) throw new FeedCommandError(400, 'VALIDATION_ERROR');
      const { command, key } = parseFeedCommand(req.body, req.get('Idempotency-Key'), validateRssUrl);
      const result = await service.execute(res.locals.adminActor.uid, key, command);
      const { id, actorUid, status } = result;
      respond(res, { id, actorUid, status }, status === 'PARTIAL', status === 'PENDING' ? 202 : 200);
    } catch (error) { reject(res, error); }
  });
  return router;
}

export const retiredFeedWrite: RequestHandler = (_req, res) => {
  res.status(410).json({ success: false, error: { code: 'USE_FEED_MANAGEMENT',
    message: 'Utiliza /api/admin/feed-management con motivo, versión y referencia de operación.' } });
};

export const requireOnlineAi: RequestHandler = (_req, res, next) => {
  if (process.env.VERITY_UAT_OFFLINE_AI === 'true' || process.env.VERITY_LOCAL_PERSISTENT === 'true' ||
      !['gemini', 'google-gemini'].includes((process.env.BIAS_AI_PROVIDER ?? '').trim().toLowerCase())) {
    res.status(503).json({ success: false, error: { code: 'AI_OFFLINE', message: 'IA desactivada.' } });
    return;
  }
  next();
};
