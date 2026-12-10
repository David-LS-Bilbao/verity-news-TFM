import { internationalSections } from './feed-category-rules.json';

/** Use the publisher's explicit section, never nationality keywords in a headline. */
export function isAllowedFeedCategory(category: string | null | undefined, articleUrl: string): boolean {
  if (!['espana', 'nacional'].includes(category?.trim().toLowerCase() || '')) return true;
  try {
    const url = new URL(articleUrl);
    return ['http:', 'https:'].includes(url.protocol) &&
      !internationalSections.includes(url.pathname.split('/').filter(Boolean)[0]?.toLowerCase() || '');
  } catch { return false; }
}
