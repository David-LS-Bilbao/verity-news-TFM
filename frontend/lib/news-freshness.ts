/** Reader freshness checks are shared by category and never carry credentials. */
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';
const PUBLIC_CATEGORIES = new Set([
  'general', 'espana', 'internacional', 'economia', 'politica', 'deportes',
  'cultura', 'salud', 'ciencia', 'tecnologia', 'ciencia-tecnologia', 'entretenimiento',
]);

export interface NewsFreshness {
  category: string;
  status: 'updated' | 'cached' | 'disabled' | 'unavailable';
  newArticles: number;
  checkedAt: string | null;
  retryAfterSeconds: number;
}

const pending = new Map<string, Promise<NewsFreshness>>();
export const canRefreshNews = (category: string) => PUBLIC_CATEGORIES.has(category);

/** A failed freshness check must not hide the last saved headlines. */
export function ensureFreshNews(category: string): Promise<NewsFreshness | null> {
  if (!canRefreshNews(category)) return Promise.resolve(null);
  const previous = pending.get(category);
  if (previous) return previous;
  const work = (async (): Promise<NewsFreshness> => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 150_000);
    try {
      const response = await fetch(`${API_BASE_URL}/api/news/refresh`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category }), cache: 'no-store', credentials: 'omit', signal: controller.signal,
      });
      if (!response.ok) throw new Error('Freshness check unavailable');
      const body = await response.json();
      const data = body?.data;
      if (body?.success !== true || data?.category !== category ||
          !['updated', 'cached', 'disabled'].includes(data?.status) ||
          !Number.isSafeInteger(data?.newArticles) || data.newArticles < 0 ||
          !Number.isSafeInteger(data?.retryAfterSeconds) || data.retryAfterSeconds < 0 ||
          !(data?.checkedAt === null || (typeof data?.checkedAt === 'string' && Number.isFinite(Date.parse(data.checkedAt))))) {
        throw new Error('Invalid freshness response');
      }
      return data as NewsFreshness;
    } catch {
      return { category, status: 'unavailable', newArticles: 0, checkedAt: null, retryAfterSeconds: 30 };
    } finally { clearTimeout(timeout); }
  })().finally(() => pending.delete(category));
  pending.set(category, work);
  return work;
}
