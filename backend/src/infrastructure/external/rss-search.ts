import type { Feed } from '../../application/admin/feed-management';
import { validateRssUrl } from '../../../../tools/admin/rss.cjs';
import directory from './rss-directory.json';
import { getRssCatalog } from './direct-spanish-rss.client';

type Candidate = {
  name: string; url: string; category: string; country?: string; website?: string;
  source: 'verity' | 'directory';
};
const key = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const originalUrls = new Set(getRssCatalog().map(row => row.url));
const details = new Map(directory.filter(row => row.website).map(row => [key(row.name), row]));

// Suggestions are public metadata, never a request to the publisher or a write.
export function searchRss(feeds: Feed[], query: string, local = false) {
  const needle = key(query);
  if (needle.length < 2) return [];
  const rows = new Map<string, Candidate>();
  const managed = new Set(originalUrls);
  for (const feed of feeds) {
    managed.add(feed.url);
    if (!feed.active || local || rows.has(feed.url)) continue;
    let url: string;
    try { url = validateRssUrl(feed.url); } catch { continue; }
    const meta = details.get(key(feed.name));
    rows.set(url, { name: feed.name, url, category: feed.category, source: 'verity',
      ...(meta ? { country: meta.country, website: meta.website } : {}) });
  }
  for (const { name, url, category, website, country, regions } of directory) {
    // A reference removed, paused or corrected by an operator must not reappear via a static copy.
    if (managed.has(url) || rows.has(url)) continue;
    if (local && !regions?.some(region => key(region) === needle)) continue;
    rows.set(url, { name, url, category, country, source: 'directory', ...(website ? { website } : {}) });
  }
  const rank = ({name, url}: Candidate) => {
    const title = key(name);
    if (local || title === needle) return 0;
    if (title.startsWith(needle)) return 1;
    if (title.includes(needle)) return 2;
    const host = new URL(url).hostname.replace(/^(www|feeds|rss)\./, '');
    return query.includes('.') && key(host).includes(needle) ? 3 : 4;
  };
  const candidates = [...rows.values()];
  const exact = !local && candidates.some(row => rank(row) === 0);
  return candidates.filter(row => rank(row) < (exact ? 1 : 4))
    .sort((a, b) => rank(a) - rank(b) || Number(a.source === 'directory') - Number(b.source === 'directory'))
    .slice(0, 20);
}
