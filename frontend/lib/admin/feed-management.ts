export type FeedDomain = 'verity' | 'mba';

export interface FeedItem {
  id: string;
  outletId?: string;
  name?: string;
  url: string;
  category: string | null;
  active: boolean;
  version: string;
}

export interface ManagedOutlet {
  id: string;
  countryId: string;
  name: string;
  websiteUrl: string | null;
  version: string;
  sampleSize: number | null;
  firstPublishedAt: string | null;
  lastPublishedAt: string | null;
}

export interface FeedManagementData {
  categories?: string[];
  countries?: { id: string; code: string; name: string }[];
  outlets?: ManagedOutlet[];
  feeds: FeedItem[];
  history: {
    id: string;
    feedId: string;
    runId?: string;
    feedVersion?: string;
    operationId?: string | null;
    startedAt: string;
    finishedAt: string | null;
    status: string;
    valid: number | null;
    created: number | null;
    repeated: number | null;
    failed: number | null;
    error: string | null;
  }[];
  audit: {
    id: string;
    actorUid: string;
    action: string;
    target: string;
    reason: string;
    status: string;
    startedAt: string;
  }[];
}

export type FeedManagementRequest = {
  id: string | null;
  expectedVersion: string | null;
  reason: string;
} & (
  | { action: 'sync' }
  | { action: 'outlet'; countryId: string; name: string; websiteUrl: string | null }
  | { action: 'feed'; url: string; active: boolean; category: string | null; name?: string; outletId?: string }
);

export interface FeedOperation {
  id: string;
  status: 'COMPLETED' | 'FAILED' | 'PARTIAL' | 'PENDING';
  actorUid: string;
}

export const feedResource = (domain: FeedDomain) => '/api/internal/admin/feed-management/' + domain;
