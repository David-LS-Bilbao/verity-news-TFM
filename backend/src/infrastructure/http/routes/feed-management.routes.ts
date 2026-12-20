import { Router, type RequestHandler, type Response } from 'express';
import { z } from 'zod';
import { isSafeReason } from '../../../../../tools/admin/reason.cjs';
import { validateRssUrl } from '../../../../../tools/admin/rss.cjs';
import { FeedError } from '../../../application/admin/feed-management';
import { categories, type FeedStore } from '../../admin/feeds.store';
import { requireAdministrator, requireAdministrativeCapability } from '../middleware/admin-auth.middleware';
import { guardAdminOperation } from '../middleware/admin-operation.middleware';

const reason = z.string().trim().min(10).max(500).regex(/^[^\x00-\x1f\x7f]+$/u)
  .refine(isSafeReason);
const id = z.string().regex(/^[a-f0-9]{24}$/);
const version = z.string().regex(/^(0|[1-9][0-9]{0,9})$/);
const url = z.string().max(1024).transform((raw, ctx) => {
  try {
    const canonical = validateRssUrl(raw);
    if (canonical.length <= 1024) return canonical;
  } catch { /* No private URL in the response. */ }
  ctx.addIssue({ code: 'custom', message: 'Invalid feed' });
  return z.NEVER;
});
export const feedAction = z.union([
  z.strictObject({ action: z.literal('sync'), id, expectedVersion: version, reason }),
  z.strictObject({
    action: z.literal('feed'), id: id.nullable(), expectedVersion: version.nullable(), reason,
    name: z.string().trim().min(1).max(120).regex(/^[^\x00-\x1f\x7f]+$/u),
    category: z.enum(categories), active: z.boolean(), url,
  }).refine(data => (data.id === null) === (data.expectedVersion === null)),
]);
function errorResponse(res: Response, error: unknown) {
  const failure = error instanceof FeedError ? error : new FeedError(503, 'AUDIT_UNAVAILABLE');
  res.status(failure.status).json({ success: false, error: { code: failure.code, message: 'Operación de fuentes no disponible.' } });
}
function envelope(data: unknown) {
  const generatedAt = new Date().toISOString();
  return { success: true, data, meta: {
    schemaVersion: 'verity-admin/v1', generatedAt, observedAt: generatedAt, partial: false,
    period: { from: null, to: null, timezone: 'UTC' },
    sources: [{ key: 'verity', state: 'available', asOf: generatedAt }],
  } };
}

export function createFeedRoutes(store: Pick<FeedStore, 'read' | 'write'>, authorize: RequestHandler = requireAdministrator) {
  const router = Router();
  router.use((_req, res, next) => { res.setHeader('Cache-Control', 'private, no-store'); next(); });
  router.get('/', authorize, async (req, res) => {
    try {
      if (Object.keys(req.query).length) throw new FeedError(400, 'VALIDATION_ERROR');
      res.json(envelope(await store.read()));
    } catch (error) { errorResponse(res, error); }
  });
  const permission: RequestHandler = (req, res, next) => requireAdministrativeCapability(
    req.body?.action === 'sync' ? 'sources.sync' : 'sources.write'
  )(req, res, next);
  router.post('/', authorize, permission, guardAdminOperation(async (req, res) => {
    try {
      const key = z.uuid().safeParse(req.header('Idempotency-Key'));
      const input = feedAction.safeParse(req.body);
      if (!req.is('application/json') || Object.keys(req.query).length || !key.success || !input.success) {
        throw new FeedError(400, 'VALIDATION_ERROR');
      }
      const operation = await store.write(res.locals.adminActor.uid, key.data, input.data);
      res.status(operation.status === 'PENDING' ? 202 : 200).json(envelope(operation));
    } catch (error) { errorResponse(res, error); }
  }));
  return router;
}
