import { isSafeReason } from '../../../../../tools/admin/reason.cjs';
import { z } from 'zod';

export class FeedCommandError extends Error {
  constructor(readonly status: number, readonly code: string) { super(code); }
}

const text = (min: number, max: number) => z.string().trim().min(min).max(max)
  .refine(value => !/[\u0000-\u001f\u007f]/.test(value) && Array.from(value).length >= min);
const id = z.uuid();
const version = z.string().regex(/^[0-9a-f]{64}$/);
const base = { reason: text(10, 500).refine(isSafeReason), id: id.nullable(), expectedVersion: version.nullable() };
const address = text(1, 2048);
const input = z.discriminatedUnion('action', [
  z.strictObject({ ...base, action: z.literal('outlet'), countryId: id, name: text(2, 120), websiteUrl: address.nullable() }),
  z.strictObject({ ...base, action: z.literal('feed'), outletId: id, category: text(1, 80).nullable(), url: address, active: z.boolean() }),
  z.strictObject({ ...base, action: z.literal('sync'), id, expectedVersion: version }),
]).refine(data => (data.id === null) === (data.expectedVersion === null));

export type FeedCommand = z.infer<typeof input>;
export type FeedOutcome = {
  id: string;
  actorUid: string;
  target: string;
  status: 'PENDING' | 'COMPLETED' | 'PARTIAL' | 'FAILED';
};

export function parseFeedCommand(value: unknown, key: unknown, validateUrl: (url: string) => string) {
  const request = input.safeParse(value);
  const requestKey = id.safeParse(key);
  if (!request.success || !requestKey.success) throw new FeedCommandError(400, 'VALIDATION_ERROR');
  const command = request.data;
  try {
    if (command.action === 'outlet' && command.websiteUrl) command.websiteUrl = validateUrl(command.websiteUrl);
    if (command.action === 'feed') command.url = validateUrl(command.url);
  } catch { throw new FeedCommandError(400, 'VALIDATION_ERROR'); }
  return { command, key: requestKey.data.toLowerCase() };
}
