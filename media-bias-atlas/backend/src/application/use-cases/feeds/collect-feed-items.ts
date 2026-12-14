import type { ExternalFeed } from '../../contracts/IExternalFeedReader';

/** Shared selection for normal sync and atomic MBA admin sync. Only observed dates are admissible. */
export function collectFeedItems(feedId: string, feed: ExternalFeed) {
  const articles: Array<{ feedId: string; title: string; url: string; publishedAt: Date }> = [];
  const items = (feed.items ?? []).slice(0, 100);
  for (const item of items) {
    const title = typeof item?.title === 'string' ? item.title.trim() : '';
    const link = typeof item?.link === 'string' ? item.link.trim() : '';
    if (!title || !link || title.length > 2000 || link.length > 2048 || /[\u0000-\u001f]/.test(title + link)) continue;
    let url: URL;
    try { url = new URL(link); } catch { continue; }
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) continue;
    url.hash = '';
    if (url.href.length > 2048) continue;
    const dateText = item.isoDate || item.pubDate;
    if (typeof dateText !== 'string' || !Number.isFinite(Date.parse(dateText))) continue;
    articles.push({ feedId, title, url: url.href, publishedAt: new Date(dateText) });
  }
  return { articles, fetched: items.length, invalid: items.length - articles.length };
}
