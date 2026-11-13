import { RequestHandler } from 'express';

function readLimit(name: string, fallback: number, max: number): number {
  const value = process.env[name];
  if (value === undefined || value === '') return fallback;
  if (value.trim() !== value || !/^\d+$/.test(value) || Number(value) < 1 || Number(value) > max) {
    throw new Error(`${name} must be an integer between 1 and ${max}`);
  }
  return Number(value);
}

function checkedLimit(value: number, name: string, max: number): number {
  if (!Number.isSafeInteger(value) || value < 1 || value > max) throw new Error(`${name} must be an integer between 1 and ${max}`);
  return value;
}

/** Per-process protection; a shared limiter/queue is required before multiple replicas. */
export function createAdminOperationLimits(options?: { writesPerMinute: number; maxConcurrent: number; now?: () => number }) {
  const writesPerMinute = checkedLimit(options?.writesPerMinute === undefined ? readLimit('MBA_ADMIN_WRITES_PER_MINUTE', 10, 1000) : options.writesPerMinute, 'MBA_ADMIN_WRITES_PER_MINUTE', 1000);
  const maxConcurrent = checkedLimit(options?.maxConcurrent === undefined ? readLimit('MBA_ADMIN_MAX_CONCURRENT_OPERATIONS', 1, 10) : options.maxConcurrent, 'MBA_ADMIN_MAX_CONCURRENT_OPERATIONS', 10);
  const now = options?.now ?? Date.now;
  const windows = new Map<string, { start: number; count: number }>();
  let inFlight = 0;
  const rate: RequestHandler = (_req, res, next) => {
    const uid = res.locals.adminActor?.uid;
    if (!uid) { res.status(403).json({ error: 'Administrator permission required' }); return; }
    const time = now();
    for (const [key, entry] of windows) if (time - entry.start >= 60000) windows.delete(key);
    let window = windows.get(uid);
    if (!window) { window = { start: time, count: 0 }; windows.set(uid, window); }
    if (window.count >= writesPerMinute) {
      res.setHeader('Retry-After', Math.max(1, Math.ceil((60000 - (time - window.start)) / 1000)));
      res.status(429).json({ error: 'Administrative write limit reached' }); return;
    }
    window.count++; next();
  };
  const heavy = (handler: RequestHandler): RequestHandler => (req, res, next) => {
    if (inFlight >= maxConcurrent) {
      res.setHeader('Retry-After', '1'); res.status(429).json({ error: 'An administrative operation is already running' }); return;
    }
    inFlight++;
    // The work owns the slot, including after a client disconnect.
    void Promise.resolve().then(() => handler(req, res, next)).catch(next).finally(() => { inFlight--; });
  };
  return { rate, heavy };
}
