/** No actor, status or server-managed counters are accepted from a browser. */
export interface Feed {
  id: string;
  version: string;
  name: string;
  category: string;
  url: string;
  active: boolean;
}

export type FeedAction = { reason: string } & (
  { action: 'sync'; id: string; expectedVersion: string } |
  { action: 'feed'; id: string | null; expectedVersion: string | null } & Omit<Feed, 'id' | 'version'>
);
export interface Operation {
  id: string;
  actorUid: string;
  status: 'PENDING' | 'COMPLETED' | 'FAILED' | 'PARTIAL';
}

export class FeedError extends Error {
  constructor(readonly status: 400 | 404 | 409 | 503, readonly code: string) { super(code); }
}

export function prepareFeed(feeds: Feed[], input: FeedAction, newId: () => string) {
  const prior = feeds.find(f => f.id === input.id);
  if (!prior && input.id !== null) throw new FeedError(404, 'NOT_FOUND');
  if ((prior?.version ?? null) !== input.expectedVersion) throw new FeedError(409, 'VERSION_CONFLICT');
  if (input.action === 'sync') {
    if (!prior?.active) throw new FeedError(409, 'FEED_PAUSED');
    return { before: prior, next: prior };
  }
  if (feeds.some(f => f.id !== input.id && f.category === input.category && f.url === input.url)) {
    throw new FeedError(409, 'DUPLICATE_FEED');
  }
  if ((!prior && feeds.length >= 200) ||
      feeds.filter(f => f.category === input.category && f.id !== input.id).length >= 16) {
    throw new FeedError(409, 'CATALOG_LIMIT');
  }
  return { before: prior ?? null, next: {
    id: prior?.id ?? newId(), version: String(Number(prior?.version ?? '0') + 1),
    name: input.name, category: input.category, url: input.url, active: input.active,
  } };
}
