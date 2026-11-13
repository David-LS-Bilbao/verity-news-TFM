import { RequestHandler } from 'express';
import { createModuleLogger } from '../../logger/logger';
const logger = createModuleLogger('AdministrativeAudit');
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Logs route templates, never URLs, query strings, bodies, or credentials. */
export const auditAdminOperation: RequestHandler = (req, res, next) => {
  const operation = `${req.method} ${req.route?.path ?? '/admin/ai-usage'}`;
  const resource = req.params.articleId ?? req.params.feedId ?? req.params.outletId;
  res.once('finish', () => logger.info({
    actorUid: res.locals.adminActor?.uid ?? null,
    operation,
    resourceId: resource ? (uuid.test(resource) ? resource : '[invalid identifier]') : null,
    status: res.statusCode,
    result: res.statusCode < 400 ? 'completed' : 'denied_or_failed',
  }, 'Administrative operation result'));
  next();
};
