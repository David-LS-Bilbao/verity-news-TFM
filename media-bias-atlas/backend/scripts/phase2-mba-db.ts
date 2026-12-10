/** Replay metadata sampled from real RSS through the MBA feed sync use case into a disposable DB. */
import fs from 'node:fs';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';
import { manualOutletSeedCatalog } from './data/manualOutletSeedCatalog';
import { SyncFeedArticlesUseCase } from '../src/application/use-cases/feeds/SyncFeedArticlesUseCase';
import { PrismaRssFeedRepository } from '../src/infrastructure/database/PrismaRssFeedRepository';
import { PrismaArticleRepository } from '../src/infrastructure/database/PrismaArticleRepository';
import { IExternalFeedReader } from '../src/application/contracts/IExternalFeedReader';
import { SafeFeedReader } from '../src/infrastructure/network/safe-feed-reader';

const ROOT = path.resolve(__dirname, '../../..');
const guard = require(path.join(ROOT, 'tests/harness/database-guard.cjs'));
const db = guard.requireIntegrationDatabase({ module: 'mba', env: process.env });
if (process.env.BIAS_AI_PROVIDER !== 'disabled') throw new Error('MBA AI must be disabled');
const file = path.resolve(process.argv[2] || '');
if (!file.startsWith(path.join(ROOT, 'tmp/real-sources') + path.sep) || fs.statSync(file).size > 2_000_000) {
  throw new Error('Only a bounded local RSS catalog report is accepted');
}
const report = JSON.parse(fs.readFileSync(file, 'utf8'));
if (report.version !== 'verity-v2-rss-catalog-probe/v1' || report.counts?.mbaEntries !== 85 || ![153, 154].includes(report.counts?.uniqueUrls ?? 154) || report.results?.length !== (report.counts?.uniqueUrls ?? 154) || report.paidAiCalls !== 0) {
  throw new Error('RSS report does not match the reviewed catalog');
}
const rowByUrl = new Map(report.results.map((row: any) => [row.url, row]));
const live = process.argv[3] === 'live';
if (process.argv[3] && !live) throw new Error('MBA phase 2 mode refused');

async function main() {
  const prisma = new PrismaClient({ datasources: { db: { url: db } } });
  try {
    const identity = await prisma.$queryRawUnsafe<Array<{ database: string; owner: string }>>('select current_database() as database, current_user as owner');
    if (identity[0]?.database !== 'media_bias_atlas_integration_test' || identity[0]?.owner !== 'mba_integration') throw new Error('Unexpected database identity');
    if (await prisma.rssFeed.count() !== 0 || await prisma.article.count() !== 0) throw new Error('Database is not empty');
    const replayReader: IExternalFeedReader = {
      async read(url) {
        const row: any = rowByUrl.get(new URL(url).href);
        if (!row || row.status !== 'parsed') throw new Error('Feed was unavailable during the live probe');
        return { items: row.sample.map((item: any) => ({ title: item.title, link: item.url, pubDate: item.publishedAt || undefined })) };
      },
    };
    const reader: IExternalFeedReader = live ? new SafeFeedReader() : replayReader;
    const useCase = new SyncFeedArticlesUseCase(new PrismaRssFeedRepository(prisma), new PrismaArticleRepository(prisma), reader);
    const outcomes: Array<{ country: string; outlet: string; feedUrl: string; status: string; fetched: number; inserted: number; skipped: number; secondInserted: number | null }> = [];
    for (const [countryCode, seed] of Object.entries(manualOutletSeedCatalog)) {
      const country = await prisma.country.create({ data: seed.country });
      for (const outletSeed of seed.outlets) {
        const outlet = await prisma.outlet.create({ data: { countryId: country.id, name: outletSeed.name, description: outletSeed.description, websiteUrl: outletSeed.websiteUrl } });
        for (const feedSeed of outletSeed.feeds) {
          const feed = await prisma.rssFeed.create({ data: { outletId: outlet.id, url: feedSeed.url, category: feedSeed.category, isActive: true } });
          const first = await useCase.execute(feed.id);
          const second = live ? null : await useCase.execute(feed.id);
          outcomes.push({ country: countryCode, outlet: outletSeed.name, feedUrl: feedSeed.url, status: first.status,
            fetched: first.fetched, inserted: first.inserted, skipped: first.skipped, secondInserted: second?.inserted ?? null });
          if (second && (first.status !== second.status || second.inserted !== 0)) throw new Error('Feed sync idempotence failed');
        }
      }
    }
    const counts = { countries: await prisma.country.count(), outlets: await prisma.outlet.count(), feeds: await prisma.rssFeed.count(), articles: await prisma.article.count(), checked: await prisma.rssFeed.count({ where: { lastCheckedAt: { not: null } } }) };
    if (counts.countries !== 5 || counts.feeds !== 85 || counts.checked !== 85 || counts.articles < 1) throw new Error('Catalog persistence incomplete');
    const saved = await prisma.article.findMany({ select: { url: true, publishedAt: true } });
    const invalidLinks = saved.filter(item => { try { return !['http:', 'https:'].includes(new URL(item.url).protocol); } catch { return true; } }).length;
    const invalidDates = saved.filter(item => !Number.isFinite(item.publishedAt.getTime())).length;
    if (invalidLinks || invalidDates) throw new Error('Invalid MBA article metadata persisted');
    console.log(JSON.stringify({ module: 'mba', status: 'passed', counts,
      mode: live ? 'live-reader' : 'sample-replay', invalidLinks, invalidDates,
      successFeeds: outcomes.filter(x => x.status === 'success').length,
      failedFeeds: outcomes.filter(x => x.status === 'failed').length,
      zeroInsertFeeds: outcomes.filter(x => x.status === 'success' && x.inserted === 0).length,
      outcomes,
      firstInserted: outcomes.reduce((sum, x) => sum + x.inserted, 0),
      secondInserted: live ? null : outcomes.reduce((sum, x) => sum + (x.secondInserted ?? 0), 0),
      secondPassPerformed: !live,
      paidAiCalls: 0,
    }));
  } finally { await prisma.$disconnect(); }
}
main().catch(() => { console.error('MBA RSS DB replay failed; no private data logged.'); process.exitCode = 1; });
