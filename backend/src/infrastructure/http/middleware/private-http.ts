import { randomUUID } from 'node:crypto';
import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import { DomainError } from '../../../domain/errors/domain.error';
import { ExternalAPIError } from '../../../domain/errors/infrastructure.error';

export function isPrivateUrl(url: string): boolean {
  return /\/api\/(?:admin|ingest|analyze\/batch|sources\/(?:cache-stats|clear-cache))(?:[/?#]|$)/i.test(url);
}
export function isPrivateRequest(req: { originalUrl?: string; url?: string }): boolean {
  return isPrivateUrl(req.originalUrl || req.url || '');
}

export const protectPrivateHttp: RequestHandler = (req, res, next) => {
  if (isPrivateRequest(req)) res.setHeader('Cache-Control', 'private, no-store');
  next();
};

const parserStatuses = new Map<string, number>([
  ['entity.parse.failed', 400], ['request.aborted', 400], ['request.size.invalid', 400],
  ['entity.too.large', 413], ['parameters.too.many', 413],
  ['charset.unsupported', 415], ['encoding.unsupported', 415],
]);

// Run before Sentry's generic Express error capture. Only static public messages
// and a server-generated support reference leave this boundary.
export const privateHttpError: ErrorRequestHandler = (error, req, res, next) => {
  const parserStatus = parserStatuses.get(error?.type);
  if (!parserStatus && !isPrivateRequest(req)) return next(error);
  if (res.headersSent) { res.end(); return; }
  const status = parserStatus ?? (
    error instanceof ZodError ? 400 :
    error instanceof ExternalAPIError ? 503 :
    error instanceof DomainError && [400, 401, 403, 404, 409, 429].includes(error.httpStatusCode)
      ? error.httpStatusCode : 500
  );
  const requestId = typeof req.id === 'string' && /^[a-f0-9-]{36}$/i.test(req.id) ? req.id : randomUUID();
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Request-ID', requestId);
  res.status(status).json({ success: false, error: {
    code: status >= 500 ? 'SOURCE_UNAVAILABLE' : status === 400 ? 'VALIDATION_ERROR' : 'REQUEST_REJECTED',
    message: status >= 500 ? 'No se pudo completar la operación.' : 'No se pudo procesar la solicitud.',
    requestId,
  } });
};
