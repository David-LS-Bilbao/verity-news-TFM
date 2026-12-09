/** One bounded pass through Verity's actual direct-RSS adapter, without DB or providers. */
import fs from 'node:fs';
import path from 'node:path';
import { DirectSpanishRssClient } from '../src/infrastructure/external/direct-spanish-rss.client';

const ROOT = path.resolve(__dirname, '../..');
const categories = ['general','economia','deportes','tecnologia','ciencia','politica','internacional','cultura','salud','espana','entretenimiento'];

async function main() {
  const client = new DirectSpanishRssClient();
  const originalLog = console.log, originalWarn = console.warn;
  const results: Array<Record<string, unknown>> = [];
  const feeds: Array<Record<string, unknown>> = [];
  let activeCategory = '';
  const originalFetch = (client as any).fetchSingleFeed.bind(client);
  (client as any).fetchSingleFeed = async (url: string, name: string, id: string) => {
    try {
      const articles = await originalFetch(url, name, id);
      feeds.push({ category: activeCategory, url, name, status: 'parsed', items: articles.length,
        validLinks: articles.filter((article: {url: string}) => {
          try { return ['http:', 'https:'].includes(new URL(article.url).protocol); } catch { return false; }
        }).length,
        validDates: articles.filter((article: {publishedAt: string}) => Number.isFinite(Date.parse(article.publishedAt))).length });
      return articles;
    } catch (error) {
      let cause: unknown = error;
      for (let depth = 0; depth < 4; depth++) {
        const nested = (cause as {cause?: unknown})?.cause;
        if (!(nested instanceof Error)) break;
        cause = nested;
      }
      const message = String((cause as Error)?.message ?? '').toLowerCase();
      const httpCode = message.match(/(?:status code|http)\s*:?\s*([45]\d\d)/)?.[1];
      const reason = httpCode ? `http-${httpCode}`
        : /timeout|timed out|abort/.test(message) ? 'timeout'
        : /xml|parse|feed|invalid char|attribute without value|not recognized as rss/.test(message) ? 'invalid-feed'
        : /getaddrinfo|enotfound|econn|certificate|socket/.test(message) ? 'network-or-tls' : 'other';
      feeds.push({ category: activeCategory, url, name, status: 'failed', reason });
      throw error;
    }
  };
  try {
    for (const category of categories) {
      activeCategory = category;
      const observed = { expected: 0, succeeded: 0, failed: 0 };
      console.log = (...args) => {
        const line = String(args[0] ?? '');
        const count = line.match(/Category: [a-z]+ \((\d+) sources\)/);
        if (count) observed.expected = Number(count[1]);
        if (line.includes('✅') && line.includes('available, taking')) observed.succeeded++;
      };
      console.warn = (...args) => {
        const line = String(args[0] ?? '');
        if (line.includes('failed:')) observed.failed++;
      };
      try {
        const response = await client.fetchTopHeadlines({ category, pageSize: 20 });
        results.push({ category, ...observed, returned: response.articles.length,
          returnedSources: new Set(response.articles.map(article => article.source.id)).size,
          validArticleLinks: response.articles.filter(article => {
            try { return ['http:', 'https:'].includes(new URL(article.url).protocol); } catch { return false; }
          }).length });
      } catch {
        results.push({ category, ...observed, returned: 0, returnedSources: 0, validArticleLinks: 0, outcome: 'failed' });
      }
    }
  } finally { console.log = originalLog; console.warn = originalWarn; }
  const report = { version: 'verity-v2-direct-rss-adapter/v1', checkedAt: new Date().toISOString(),
    categories: results, feeds, feedsAttempted: results.reduce((sum, item) => sum + Number(item.expected), 0),
    feedsSucceeded: results.reduce((sum, item) => sum + Number(item.succeeded), 0),
    feedsFailed: results.reduce((sum, item) => sum + Number(item.failed), 0),
    paidAiCalls: 0, databaseWrites: 0 };
  fs.mkdirSync(path.join(ROOT, 'tmp/real-sources'), { recursive: true });
  const file = path.join(ROOT, 'tmp/real-sources/verity-adapter-' + new Date().toISOString().replace(/[:.]/g, '-') + '.json');
  fs.writeFileSync(file, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
  originalLog(JSON.stringify({ report: path.relative(ROOT, file), feedsAttempted: report.feedsAttempted,
    feedsSucceeded: report.feedsSucceeded, feedsFailed: report.feedsFailed,
    categories: results.map(item => ({ category: item.category, returned: item.returned, returnedSources: item.returnedSources })) }));
}
main().then(() => process.exit(0)).catch(() => {
  console.error('Verity RSS adapter probe failed; no private data logged.'); process.exitCode = 1;
});
