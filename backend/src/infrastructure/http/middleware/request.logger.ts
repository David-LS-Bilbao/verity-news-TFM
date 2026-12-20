import { randomUUID } from 'node:crypto';
import type { Request, Response } from 'express';
import pinoHttp from 'pino-http';
import { logger } from '../../logger/logger';
import { isPrivateRequest } from './private-http';

// A child logger can be created before Express resolves the route. Never serialize
// the raw URI, params, headers, body or error, even for an unmatched request.
export const requestLogger = pinoHttp({
  logger,
  genReqId: () => randomUUID(),
  customProps: (req: Request) => ({
    requestId: req.id,
    operation: isPrivateRequest(req) ? 'administration' : 'http',
  }),
  serializers: {
    req: req => ({ id: req.id, method: req.method }),
    res: res => ({ statusCode: res.statusCode }),
    err: () => ({ type: 'HttpError' }),
  },
  customLogLevel: (_req: Request, res: Response, err?: Error) =>
    err || res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info',
  customSuccessMessage: () => 'HTTP request completed',
  customErrorMessage: () => 'HTTP request failed',
});
