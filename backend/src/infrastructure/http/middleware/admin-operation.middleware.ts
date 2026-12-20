import { Request, Response, NextFunction, RequestHandler } from 'express';
import { logger } from '../../logger/logger';

type Operation = (req: Request, res: Response, next: NextFunction) => Promise<unknown>;

function positiveInteger(value: string | undefined, fallback: number, max: number): number {
  if (value === undefined || value === '') return fallback;
  const parsed = Number(value);
  if (value.trim() !== value || !/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(parsed) || parsed < 1 || parsed > max) {
    throw new Error('Invalid administrative operation limit');
  }
  return parsed;
}

function checkedLimit(value: number, max: number): number {
  if (!Number.isSafeInteger(value) || value < 1 || value > max) throw new Error('Invalid administrative operation limit');
  return value;
}

/** One process owns its heavy slots; release follows the actual operation promise, never socket close. */
export function createAdminOperationGuard(options: { writesPerMinute?: number; concurrency?: number; now?: () => number } = {}) {
  const limit = checkedLimit(options.writesPerMinute === undefined ? positiveInteger(process.env.VERITY_ADMIN_WRITES_PER_MINUTE, 10, 1000) : options.writesPerMinute, 1000);
  const concurrency = checkedLimit(options.concurrency === undefined ? positiveInteger(process.env.VERITY_ADMIN_MAX_CONCURRENT_OPERATIONS, 1, 10) : options.concurrency, 10);
  const now = options.now ?? Date.now;
  const windows = new Map<string, { start: number; count: number }>();
  let active = 0;

  return (operation: Operation): RequestHandler => async (req, res, next): Promise<void> => {
    const actor = res.locals.adminActor as { uid: string } | undefined;
    if (!actor?.uid) { res.status(401).json({ success: false, error: 'Authentication required' }); return; }
    const timestamp = now();
    for (const [uid, window] of windows) {
      if (timestamp - window.start >= 60000) windows.delete(uid);
    }
    const window = windows.get(actor.uid) ?? { start: timestamp, count: 0 };
    if (window.count >= limit || active >= concurrency) {
      res.setHeader('Retry-After', String(active >= concurrency ? 1 : Math.max(1, Math.ceil((60000 - timestamp + window.start) / 1000))));
      res.status(429).json({ success: false, error: 'Administrative operation limit reached' });
      return;
    }
    window.count += 1; windows.set(actor.uid, window); active += 1;
    try {
      await operation(req, res, next);
    } catch (error) {
      next(error);
    } finally {
      active -= 1;
      logger.info({ event: 'admin.operation', actorUid: actor.uid, operation: req.method, resource: typeof req.route?.path === 'string' ? req.route.path : 'administration', statusCode: res.statusCode }, 'Administrative operation completed');
    }
  };
}

export const guardAdminOperation = createAdminOperationGuard();
