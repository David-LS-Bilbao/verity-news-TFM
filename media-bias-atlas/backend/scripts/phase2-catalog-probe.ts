/** Full configured RSS inventory and bounded read-only probe for V2 phase 2. */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import Parser from 'rss-parser';
import { manualOutletSeedCatalog } from './data/manualOutletSeedCatalog';
import { downloadPublicFeed, parsePublicFeedUrl } from '../src/infrastructure/network/safe-feed-reader';

const ROOT = path.resolve(__dirname, '../../..');
const OUTPUT = path.join(ROOT, 'tmp/real-sources');
const MAX_WORKERS = 4;
const sha = (value: string) => createHash('sha256').update(value).digest('hex');

type Reference = { module: 'verity'; category: string } |
  { module: 'mba'; country: string; outlet: string; label: string };
type Entry = { url: string; host: string; references: Reference[] };

function verityCatalog(): Array<{ url: string; category: string }> {
  const file = path.join(ROOT, 'backend/src/infrastructure/external/direct-spanish-rss.client.ts');
  const text = fs.readFileSync(file, 'utf8');
  const body = text.split('const RSS_SOURCES:', 2)[1]?.split('const CATEGORIES', 2)[0];
  if (!body) throw new Error('Verity RSS catalog not found');
  const entries: Array<{ url: string; category: string }> = [];
  let category = '';
  for (const line of body.split(/\r?\n/)) {
    const header = line.match(/^  ([a-z]+): \[/);
    if (header) { category = header[1]; continue; }
    if (/^  \],/.test(line)) { category = ''; continue; }
    const feed = line.match(/^    '(https:\/\/[^']+)'/);
    if (feed) {
      if (!category) throw new Error('Unclassified Verity RSS URL');
      entries.push({ url: feed[1], category });
    }
  }
  if (new Set(entries.map(x => x.category)).size !== 11 || entries.length !== 83) {
    throw new Error('Verity RSS inventory changed; review parser and scope before sending requests');
  }
  return entries;
}

function inventory(): { entries: Entry[]; counts: Record<string, number> } {
  const map = new Map<string, Entry>();
  const add = (url: string, reference: Reference) => {
    const parsed = parsePublicFeedUrl(url);
    let entry = map.get(parsed.href);
    if (!entry) { entry = { url: parsed.href, host: parsed.hostname, references: [] }; map.set(parsed.href, entry); }
    entry.references.push(reference);
  };
  const verity = verityCatalog();
  for (const entry of verity) add(entry.url, { module: 'verity', category: entry.category });
  let mba = 0;
  for (const [country, seed] of Object.entries(manualOutletSeedCatalog)) {
    for (const outlet of seed.outlets) for (const feed of outlet.feeds) {
      add(feed.url, { module: 'mba', country, outlet: outlet.name, label: feed.label });
      mba++;
    }
  }
  if (Object.keys(manualOutletSeedCatalog).length !== 5 || mba !== 85) {
    throw new Error('MBA RSS inventory changed; review scope before sending requests');
  }
  return { entries: [...map.values()], counts: { verityEntries: verity.length, mbaEntries: mba, uniqueUrls: map.size, countries: 5, verityCategories: 11 } };
}

function category(error: unknown): string {
  const message = error instanceof Error ? error.message : '';
  if (/timeout/i.test(message)) return 'timeout';
  if (/public destination|unsafe/i.test(message)) return 'unsafe-destination';
  if (/redirect limit/i.test(message)) return 'redirect-limit';
  if (/2 MiB limit/i.test(message)) return 'body-limit';
  if (/HTTP response rejected/i.test(message)) return 'http-rejected';
  if (/XML|RSS|Atom|Invalid character|Non-whitespace/i.test(message)) return 'parse-error';
  if (/ENOTFOUND|EAI_AGAIN|DNS/i.test(message)) return 'dns-error';
  if (/ECONN|ETIMEDOUT|socket|fetch/i.test(message)) return 'network-error';
  return 'other-error';
}

function plan() {
  const { counts } = inventory();
  return {
    version: 'verity-v2-rss-catalog-probe/v1', mode: 'read-only', counts,
    feedChecks: counts.uniqueUrls, invocationsPerUniqueFeed: 1,
    maxRedirectsPerFeed: 3, maxHttpRequestsPossible: counts.uniqueUrls * 4,
    maxWorkers: MAX_WORKERS, perHostSerial: true, perHostPauseMs: 200,
    maxBytesPerFeed: 2 * 1024 * 1024, timeoutMsPerHop: 8000,
    databaseWrites: 0, jinaCalls: 0, paidAiCalls: 0,
    excludes: ['Google News dynamic searches', 'local discovered feeds', 'article body extraction', 'database ingestion'],
  };
}

async function probe(entry: Entry, parser: Parser) {
  const xml = await downloadPublicFeed(entry.url);
  const parsed = await parser.parseString(xml);
  const items = parsed.items ?? [];
  const valid = items.filter(item => Boolean(item.title?.trim() && item.link?.trim()));
  const dates = items.map(item => Date.parse(item.isoDate || item.pubDate || '')).filter(Number.isFinite);
  return {
    status: items.length ? 'parsed' : 'empty', items: items.length, validItems: valid.length,
    newestPublishedAt: dates.length ? new Date(Math.max(...dates)).toISOString() : null,
    bytes: Buffer.byteLength(xml), sha256: sha(xml),
    sample: valid.slice(0, 2).map(item => ({
      title: item.title!.slice(0, 250), url: item.link!,
      publishedAt: item.isoDate || item.pubDate || null,
    })),
  };
}

async function run() {
  const { entries, counts } = inventory();
  const parser = new Parser();
  const results: Array<Record<string, unknown> | undefined> = Array(entries.length);
  const locks = new Map<string, Promise<void>>();
  let cursor = 0;
  const worker = async () => {
    while (cursor < entries.length) {
      const index = cursor++;
      const entry = entries[index];
      const previous = locks.get(entry.host) || Promise.resolve();
      let release!: () => void;
      const hold = new Promise<void>(resolve => { release = resolve; });
      locks.set(entry.host, previous.then(() => hold));
      await previous;
      try {
        try {
          results[index] = { ...entry, ...(await probe(entry, parser)) };
        } catch (error) {
          results[index] = { ...entry, status: 'failed', reason: category(error) };
        }
      } finally {
        await new Promise(resolve => setTimeout(resolve, 200));
        release();
      }
    }
  };
  await Promise.all(Array.from({ length: MAX_WORKERS }, worker));
  const summary: Record<string, number> = {};
  for (const result of results) summary[String(result!.status)] = (summary[String(result!.status)] || 0) + 1;
  const report = {
    ...plan(), checkedAt: new Date().toISOString(), feedEvaluations: entries.length,
    counts, summary, results, articleBodiesSaved: false,
  };
  fs.mkdirSync(OUTPUT, { recursive: true });
  const file = path.join(OUTPUT, `catalog-phase2-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
  fs.writeFileSync(file, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
  return { report: path.relative(ROOT, file), counts, summary, feedEvaluations: entries.length, paidAiCalls: 0, databaseWrites: 0 };
}

async function main(args: string[]) {
  if (args.length === 0 || (args.length === 1 && args[0] === 'plan')) {
    console.log(JSON.stringify(plan(), null, 2));
    return;
  }
  if (args.length !== 1 || args[0] !== 'run') throw new Error('Use plan or run');
  console.log(JSON.stringify(await run()));
}

export { inventory, plan, run };
if (require.main === module) main(process.argv.slice(2)).catch(() => {
  console.error('Catalog probe failed; no private data logged.'); process.exitCode = 1;
});
