import type { Prisma, PrismaClient } from '@prisma/client';
import { createHash, randomUUID } from 'node:crypto';
import type { ExternalFeed } from '../../application/contracts/IExternalFeedReader';
import { FeedCommandError, type FeedCommand, type FeedOutcome } from '../../application/admin/feed-command';
import { collectFeedItems } from '../../application/use-cases/feeds/collect-feed-items';
import { feedView, outletView, readFeedManagement } from './feed-view';
import { checkFeedSpace, readRss, withLocalWriter } from './feed-runtime';

type Tx = Prisma.TransactionClient;
type Result = FeedOutcome & { fingerprint: string };
type Counts = { valid: number; created: number; repeated: number; failed: number };
type Precondition = ReturnType<typeof feedView> | ReturnType<typeof outletView> | null;

async function precondition(tx: Tx, input: FeedCommand): Promise<Precondition> {
  const prior = input.id === null ? null : input.action === 'outlet'
    ? await tx.outlet.findUnique({ where: { id: input.id } }).then(row => row && outletView(row))
    : await tx.rssFeed.findUnique({ where: { id: input.id } }).then(row => row && feedView(row));
  if (input.id && !prior) throw new FeedCommandError(404, 'NOT_FOUND');
  if (prior && prior.version !== input.expectedVersion) throw new FeedCommandError(409, 'VERSION_CONFLICT');
  if (input.action === 'sync') {
    if (!prior || !('active' in prior) || !prior.active) throw new FeedCommandError(409, 'FEED_PAUSED');
    if (!prior.url) throw new FeedCommandError(400, 'VALIDATION_ERROR');
  } else if (input.action === 'feed') {
    // Reparenting would silently move previously analyzed articles into another outlet's sample.
    if (prior && (!('outletId' in prior) || prior.outletId !== input.outletId)) {
      throw new FeedCommandError(400, 'VALIDATION_ERROR');
    }
    if (!input.id && await tx.rssFeed.count() >= 1000) throw new FeedCommandError(409, 'CATALOG_LIMIT');
    if (!await tx.outlet.count({ where: { id: input.outletId } })) throw new FeedCommandError(404, 'NOT_FOUND');
    const duplicate = await tx.rssFeed.findFirst({ where: { url: input.url, ...(input.id && { id: { not: input.id } }) } });
    if (duplicate) throw new FeedCommandError(409, 'DUPLICATE_FEED');
  } else {
    if (!input.id && await tx.outlet.count() >= 500) throw new FeedCommandError(409, 'CATALOG_LIMIT');
    if (!await tx.country.count({ where: { id: input.countryId } })) throw new FeedCommandError(404, 'NOT_FOUND');
    const duplicate = await tx.outlet.findFirst({ where: { countryId: input.countryId,
      name: { equals: input.name, mode: 'insensitive' }, ...(input.id && { id: { not: input.id } }) } });
    if (duplicate) throw new FeedCommandError(409, 'DUPLICATE_OUTLET');
  }
  return prior;
}

async function begin(tx: Tx, actor: string, key: string, input: FeedCommand) {
  const fingerprint = createHash('sha256').update(JSON.stringify(input)).digest('hex');
  // Short lock only for admission. Once committed, PENDING blocks other effects during I/O.
  const [lock] = await tx.$queryRaw<{ acquired: boolean }[]>`SELECT pg_try_advisory_xact_lock(476211, 1) AS acquired`;
  if (!lock?.acquired) throw new FeedCommandError(409, 'OPERATION_IN_PROGRESS');
  const [existing] = await tx.$queryRaw<Result[]>`
    SELECT id, actor_uid AS "actorUid", status, target, fingerprint FROM mba_feed_operations
    WHERE actor_uid=${actor} AND request_key=${key}::uuid`;
  if (existing) {
    if (existing.fingerprint !== fingerprint) throw new FeedCommandError(409, 'IDEMPOTENCY_CONFLICT');
    const { id, actorUid, status, target } = existing;
    return { replay: true as const, operation: { id, actorUid, status, target } };
  }
  const pending = await tx.$queryRaw`SELECT id FROM mba_feed_operations WHERE status='PENDING' LIMIT 1`;
  if (!Array.isArray(pending) || pending.length) throw new FeedCommandError(409, 'OPERATION_IN_PROGRESS');
  const prior = await precondition(tx, input);
  const target = input.id ?? randomUUID(), id = randomUUID();
  const inserted = await tx.$executeRaw`
    INSERT INTO mba_feed_operations(id, actor_uid, request_key, fingerprint, action, target, reason, status, before_state)
    VALUES (${id}::uuid, ${actor}, ${key}::uuid, ${fingerprint}, ${input.action}, ${target}, ${input.reason},
            'PENDING', ${JSON.stringify(prior)}::jsonb)`;
  if (inserted !== 1) throw new FeedCommandError(503, 'AUDIT_UNAVAILABLE');
  return { replay: false as const, target, id, url: prior && 'url' in prior ? prior.url : null };
}

async function finish(tx: Tx, id: string, status: Exclude<FeedOutcome['status'], 'PENDING'>,
    after: Precondition, counts?: Counts, error?: string): Promise<FeedOutcome> {
  const [operation] = await tx.$queryRaw<FeedOutcome[]>`
    UPDATE mba_feed_operations SET status=${status}, finished_at=clock_timestamp(),
       after_state=${JSON.stringify(after)}::jsonb, error=${error ?? null}, valid=${counts?.valid ?? null},
       created=${counts?.created ?? null}, repeated=${counts?.repeated ?? null}, failed=${counts?.failed ?? null}
    WHERE id=${id}::uuid AND status='PENDING'
    RETURNING id, actor_uid AS "actorUid", target, status`;
  if (!operation) throw new FeedCommandError(503, 'AUDIT_UNAVAILABLE');
  return operation;
}

async function commit(tx: Tx, id: string, target: string, input: FeedCommand, items: ExternalFeed | null) {
  await precondition(tx, input);
  const where = { id: target };
  if (input.action === 'outlet') {
    const data = { countryId: input.countryId, name: input.name, websiteUrl: input.websiteUrl };
    if (input.id) await tx.outlet.update({ where, data });
    else await tx.outlet.create({ data: { id: target, ...data } });
    const row = await tx.outlet.findUniqueOrThrow({ where });
    if (row.name !== data.name || row.countryId !== data.countryId || row.websiteUrl !== data.websiteUrl) throw Error();
    return finish(tx, id, 'COMPLETED', outletView(row));
  }
  if (input.action === 'feed') {
    const data = { outletId: input.outletId, url: input.url, category: input.category, isActive: input.active };
    if (input.id) await tx.rssFeed.update({ where, data });
    else await tx.rssFeed.create({ data: { id: target, ...data } });
    const row = await tx.rssFeed.findUniqueOrThrow({ where });
    if (row.url !== data.url || row.category !== data.category || row.outletId !== data.outletId ||
        row.isActive !== data.isActive) throw Error();
    return finish(tx, id, 'COMPLETED', feedView(row));
  }
  if (!items) throw Error();
  const { articles, invalid } = collectFeedItems(target, items);
  const created = articles.length
    ? (await tx.article.createMany({ data: articles, skipDuplicates: true })).count : 0;
  const checkedAt = new Date();
  await tx.rssFeed.update({ where, data: { lastCheckedAt: checkedAt } });
  const row = await tx.rssFeed.findUniqueOrThrow({ where });
  if (row.lastCheckedAt?.getTime() !== checkedAt.getTime()) throw Error();
  const counts = { valid: articles.length, created, repeated: articles.length - created, failed: invalid };
  const status = invalid ? (articles.length ? 'PARTIAL' : 'FAILED') : 'COMPLETED';
  return finish(tx, id, status, feedView(row), counts, invalid ? 'INVALID_ITEMS' : undefined);
}

export class MbaFeedManagement {
  constructor(private readonly db: PrismaClient, private readonly read = readRss) {}
  list() { return readFeedManagement(this.db); }

  execute(actor: string, key: string, input: FeedCommand): Promise<FeedOutcome> {
    return withLocalWriter(async () => {
      const intent = await this.db.$transaction(tx => begin(tx, actor, key, input));
      if (intent.replay) return intent.operation;
      let error = 'WRITE_FAILED';
      try {
        let items: ExternalFeed | null = null;
        if (input.action === 'sync') {
          error = 'LOCAL_STORAGE_BLOCKED';
          checkFeedSpace();
          error = 'RSS_UNAVAILABLE';
          if (!intent.url) throw Error();
          items = await this.read(intent.url);
          error = 'LOCAL_STORAGE_BLOCKED';
          checkFeedSpace();
        }
        error = 'WRITE_FAILED';
        return await this.db.$transaction(tx => commit(tx, intent.id, intent.target, input, items),
          { isolationLevel: 'Serializable' });
      } catch {
        // Effects and completion share a transaction. Never overwrite a commit whose ACK was lost.
        // If this cannot be recorded, PENDING remains fenced instead of retrying automatically.
        return this.db.$transaction(tx => finish(tx, intent.id, 'FAILED', null, undefined, error));
      }
    });
  }
}
