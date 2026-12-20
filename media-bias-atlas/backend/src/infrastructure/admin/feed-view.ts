import type { Outlet, PrismaClient, RssFeed } from '@prisma/client';
import { createHash } from 'node:crypto';
import { visibleReason } from '../../../../../tools/admin/reason.cjs';
import { validateRssUrl } from '../../../../../tools/admin/rss.cjs';

const version = (row: unknown) => createHash('sha256').update(JSON.stringify(row)).digest('hex');
const publicAddress = (url: string | null) => {
  if (!url) return null;
  try { return validateRssUrl(url); } catch { return null; }
};

// Revisions include update time, so restoring a former value cannot revive a stale form.
export function outletView({ id, countryId, name, websiteUrl, updatedAt }: Outlet) {
  return { id, countryId, name, websiteUrl: publicAddress(websiteUrl),
    version: version([id, countryId, name, websiteUrl, updatedAt]) };
}
export function feedView({ id, outletId, category, url, isActive, updatedAt }: RssFeed) {
  return { id, outletId, category, url: publicAddress(url) ?? '', active: isActive,
    version: version([id, outletId, category, url, isActive, updatedAt]) };
}

type Sample = { outletId: string; sampleSize: number; firstPublishedAt: Date; lastPublishedAt: Date };
type History = {
  id: string; feedId: string; startedAt: Date; finishedAt: Date | null; status: string;
  valid: number | null; created: number | null; repeated: number | null; failed: number | null; error: string | null;
};
type Audit = { id: string; actorUid: string; action: string; target: string; reason: string; status: string; startedAt: Date };

/** Read one snapshot. Public D4 and this aggregate count the same completed, labeled political cohort. */
export async function readFeedManagement(db: PrismaClient) {
  const [countries, outlets, feeds, samples, history, audit] = await db.$transaction([
    db.country.findMany({ select: { id: true, code: true, name: true }, orderBy: { code: 'asc' }, take: 251 }),
    db.outlet.findMany({ orderBy: [{ name: 'asc' }, { id: 'asc' }], take: 501 }),
    db.rssFeed.findMany({ orderBy: [{ outletId: 'asc' }, { id: 'asc' }], take: 1001 }),
    db.$queryRaw<Sample[]>`
      SELECT f.outlet_id AS "outletId", count(*)::int AS "sampleSize",
             min(a.published_at) AS "firstPublishedAt", max(a.published_at) AS "lastPublishedAt"
      FROM rss_feeds f JOIN articles a ON a.feed_id=f.id
      JOIN article_bias_analysis b ON a.id=b.article_id
      WHERE a.is_political AND b.status='COMPLETED' AND b.ideology_label IS NOT NULL
      GROUP BY f.outlet_id`,
    db.$queryRaw<History[]>`
      SELECT id, target AS "feedId", started_at AS "startedAt", finished_at AS "finishedAt",
             status, valid, created, repeated, failed, error
      FROM mba_feed_operations WHERE action='sync' ORDER BY started_at DESC, id DESC LIMIT 50`,
    db.$queryRaw<Audit[]>`
      SELECT id, actor_uid AS "actorUid", action, target, reason, status, started_at AS "startedAt"
      FROM mba_feed_operations ORDER BY started_at DESC, id DESC LIMIT 50`,
  ], { isolationLevel: 'RepeatableRead' });
  const sampleByOutlet = new Map(samples.map(item => [item.outletId, item]));
  const feedList = feeds.slice(0, 1000).map(feedView);
  return {
    partial: countries.length > 250 || outlets.length > 500 || feeds.length > 1000 ||
      feedList.some(f => !f.url) || outlets.some(o => o.websiteUrl && !publicAddress(o.websiteUrl)),
    data: {
      countries: countries.slice(0, 250),
      outlets: outlets.slice(0, 500).map(row => {
        const sample = sampleByOutlet.get(row.id);
        return { ...outletView(row), sampleSize: sample?.sampleSize ?? 0,
          firstPublishedAt: sample?.firstPublishedAt ?? null, lastPublishedAt: sample?.lastPublishedAt ?? null };
      }),
      feeds: feedList, history, audit: audit.map(row => ({ ...row, reason: visibleReason(row.reason) })),
    },
  };
}
