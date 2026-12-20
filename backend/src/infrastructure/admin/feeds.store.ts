import { visibleReason } from '../../../../tools/admin/reason.cjs';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { Prisma, PrismaClient } from '@prisma/client';
import { type Feed, type FeedAction, type Operation, FeedError, prepareFeed } from '../../application/admin/feed-management';
import { getRssCatalog, getSourceFromUrl } from '../external/direct-spanish-rss.client';

type Database = Pick<Prisma.TransactionClient, '$queryRaw'>;
export type Dispatch = (operationId: string) => Promise<unknown>;
const hash = (value: string) => createHash('sha256').update(value).digest('hex');
const defaults: Feed[] = getRssCatalog().map(({ category, url }) => ({
  id: hash(category + '\0' + url).slice(0, 24), version: '0',
  category, url, name: getSourceFromUrl(url).name, active: true,
}));
export const categories = [...new Set(defaults.map(feed => feed.category))];

/** Same read model for B, D, scheduled, manual and reader-triggered refreshes. Never bootstrap on GET. */
export async function effectiveFeeds(db: Database): Promise<Feed[]> {
  const values = new Map(defaults.map(feed => [feed.id, { ...feed }]));
  const rows = await db.$queryRaw<Feed[]>`SELECT id, version::text, name, category, url, active
    FROM rss_feed_overrides ORDER BY id LIMIT 201`;
  for (const feed of rows) values.set(feed.id, feed);
  if (values.size > 200) throw new FeedError(503, 'DATA_UNAVAILABLE');
  return [...values.values()];
}

/** Short transaction only. External I/O never holds the catalogue lock. */
export async function lockCatalog(tx: Database) {
  await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(681237, 4)`;
}

export class FeedStore {
  constructor(private readonly db: PrismaClient, private readonly dispatch?: Dispatch) {}

  async read() {
    return this.db.$transaction(async tx => {
      const feeds = await effectiveFeeds(tx);
      const history = await tx.$queryRaw`SELECT id, feed_id AS "feedId", run_id AS "runId",
        version::text AS "feedVersion", operation_id AS "operationId", started_at AS "startedAt",
        finished_at AS "finishedAt", status, valid, created, repeated, failed, error
        FROM rss_feed_attempts ORDER BY started_at DESC, id DESC LIMIT 100`;
      const audit = await tx.$queryRaw<{ id: string; actorUid: string; action: string; target: string; reason: string; status: string; startedAt: Date }[]>`SELECT id, actor_uid AS "actorUid", action, target, reason,
        status, started_at AS "startedAt" FROM rss_feed_operations ORDER BY started_at DESC, id DESC LIMIT 50`;
      return { categories, feeds, history, audit: audit.map(row => ({ ...row, reason: visibleReason(row.reason) })) };
    }, { isolationLevel: 'RepeatableRead' });
  }

  async write(actorUid: string, key: string, input: FeedAction): Promise<Operation> {
    // Zod returns a strictly shaped object in schema field order.
    const fingerprint = hash(JSON.stringify(input));
    const reservation = await this.db.$transaction(async tx => {
      await lockCatalog(tx);
      const [existing] = await tx.$queryRaw<Array<Operation & { fingerprint: string }>>`
        SELECT id, status, actor_uid AS "actorUid", payload_hash AS fingerprint
        FROM rss_feed_operations WHERE actor_uid=${actorUid} AND idempotency_key=${key}::uuid`;
      if (existing) {
        if (existing.fingerprint !== fingerprint) throw new FeedError(409, 'IDEMPOTENCY_CONFLICT');
        return { id: existing.id, dispatch: false };
      }
      const { before, next } = prepareFeed(await effectiveFeeds(tx), input, () => randomBytes(12).toString('hex'));
      const id = randomUUID();
      if (input.action === 'sync' && !this.dispatch) throw new FeedError(503, 'COORDINATION_UNAVAILABLE');
      const [busy] = await tx.$queryRaw<unknown[]>`SELECT 1 FROM rss_feed_operations
        WHERE target=${next.id} AND status='PENDING'`;
      if (busy) throw new FeedError(409, 'COORDINATION_UNAVAILABLE');
      await tx.$executeRaw`INSERT INTO rss_feed_operations
        (id, actor_uid, action, target, reason, idempotency_key, payload_hash, before_json, status)
        VALUES (${id}::uuid, ${actorUid}, ${input.action}, ${next.id}, ${input.reason},
          ${key}::uuid, ${fingerprint}, ${JSON.stringify(before)}::jsonb, 'PENDING')`;
      if (input.action === 'sync') return { id, dispatch: true };

      // One local transaction: if the audit, write or readback fails there is no committed edit.
      await tx.$executeRaw`INSERT INTO rss_feed_overrides(id, name, category, url, active, version)
        VALUES (${next.id}, ${next.name}, ${next.category}, ${next.url}, ${next.active}, 1)
        ON CONFLICT (id) DO UPDATE SET name=EXCLUDED.name, category=EXCLUDED.category, url=EXCLUDED.url,
        active=EXCLUDED.active, version=rss_feed_overrides.version+1`;
      const stored = (await effectiveFeeds(tx)).find(item => item.id === next.id);
      if (!stored || Object.entries(next).some(([k, v]) => stored[k as keyof Feed] !== v)) {
        throw new FeedError(503, 'AUDIT_UNAVAILABLE');
      }
      await tx.$executeRaw`UPDATE rss_feed_operations SET after_json=${JSON.stringify(stored)}::jsonb,
        status='COMPLETED', finished_at=clock_timestamp() WHERE id=${id}::uuid`;
      return { id, dispatch: false };
    });
    if (reservation.dispatch) {
      try { await this.dispatch!(reservation.id); }
      catch {
        // A worker might have committed and lost its reply. Fail only when it has not claimed the intent.
        await this.db.$transaction(async tx => {
          await lockCatalog(tx);
          await tx.$executeRaw`UPDATE rss_feed_operations SET status='FAILED', finished_at=clock_timestamp()
            WHERE id=${reservation.id}::uuid AND status='PENDING'
            AND NOT EXISTS (SELECT 1 FROM rss_feed_attempts WHERE operation_id=${reservation.id}::uuid)`;
        });
      }
    }
    const [result] = await this.db.$queryRaw<Operation[]>`SELECT id, status, actor_uid AS "actorUid"
      FROM rss_feed_operations WHERE id=${reservation.id}::uuid AND actor_uid=${actorUid}`;
    if (!result) throw new FeedError(503, 'AUDIT_UNAVAILABLE');
    return result;
  }
}
