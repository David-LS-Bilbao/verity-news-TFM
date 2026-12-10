/** Shared, bounded RSS freshness for reader actions. This class has no AI capability. */
export const READABLE_NEWS_CATEGORIES = [
  'general', 'espana', 'internacional', 'economia', 'politica', 'deportes',
  'cultura', 'salud', 'ciencia', 'tecnologia', 'ciencia-tecnologia', 'entretenimiento',
] as const;

export type FreshnessCategory = typeof READABLE_NEWS_CATEGORIES[number];
type SourceCategory = Exclude<FreshnessCategory, 'ciencia-tecnologia'>;

export interface NewsFreshnessResult {
  category: FreshnessCategory;
  status: 'updated' | 'cached' | 'disabled';
  newArticles: number;
  checkedAt: string | null;
  retryAfterSeconds: number;
}

export interface NewsFreshnessUpdate {
  success: boolean;
  newArticles: number;
  errors: number;
  totalFetched?: number;
}

export class FreshNewsUnavailableError extends Error {
  readonly code = 'NEWS_FRESHNESS_UNAVAILABLE';
  constructor(readonly retryAfterSeconds: number = 30) {
    super('News sources are temporarily unavailable');
    this.name = 'FreshNewsUnavailableError';
  }
}

const SUPPORTED = new Set<string>(READABLE_NEWS_CATEGORIES);
const FRESH_FOR_MS = 5 * 60_000;
const FAILURE_BACKOFF_MS = 30_000;
const MAX_ACTIVE_UPDATES = 2;

/**
 * One instance is shared by the server's reader controller. Category-only state
 * bounds memory and queue size; no identity, client URL or force flag is accepted.
 */
export class EnsureNewsFreshnessUseCase {
  private readonly checked = new Map<SourceCategory, number>();
  private readonly failedUntil = new Map<SourceCategory, number>();
  private readonly pending = new Map<SourceCategory, Promise<NewsFreshnessResult>>();
  private readonly waiting: Array<() => void> = [];
  private active = 0;
  private readonly now: () => number;

  constructor(
    private readonly updater: ((category: string) => Promise<NewsFreshnessUpdate>) | null,
    options: { now?: () => number } = {},
  ) {
    this.now = options.now ?? Date.now;
  }

  execute(category: string): Promise<NewsFreshnessResult> {
    if (!SUPPORTED.has(category)) return Promise.reject(new Error('Unsupported news freshness category'));
    const selected = category as FreshnessCategory;
    if (!this.updater) return Promise.resolve({ category: selected, status: 'disabled', newArticles: 0, checkedAt: null, retryAfterSeconds: 0 });
    if (selected === 'ciencia-tecnologia') return this.combined();
    return this.source(selected);
  }

  private async combined(): Promise<NewsFreshnessResult> {
    const results = await Promise.all([this.source('ciencia'), this.source('tecnologia')]);
    return {
      category: 'ciencia-tecnologia',
      status: results.some(result => result.status === 'updated') ? 'updated' : 'cached',
      newArticles: results.reduce((sum, result) => sum + result.newArticles, 0),
      // Both sections must be fresh; the earlier check determines the next refresh.
      checkedAt: results.map(result => result.checkedAt!).sort()[0],
      retryAfterSeconds: Math.min(...results.map(result => result.retryAfterSeconds)),
    };
  }

  private source(category: SourceCategory): Promise<NewsFreshnessResult> {
    const running = this.pending.get(category);
    if (running) return running;
    const now = this.now(), checkedAt = this.checked.get(category);
    if (checkedAt !== undefined && now < checkedAt + FRESH_FOR_MS) {
      return Promise.resolve({
        category, status: 'cached', newArticles: 0,
        checkedAt: new Date(checkedAt).toISOString(),
        retryAfterSeconds: Math.ceil((checkedAt + FRESH_FOR_MS - now) / 1000),
      });
    }
    const failedUntil = this.failedUntil.get(category);
    if (failedUntil !== undefined && now < failedUntil) {
      return Promise.reject(new FreshNewsUnavailableError(Math.ceil((failedUntil - now) / 1000)));
    }
    // Defer work until after registering it so simultaneous calls share the job.
    const task = Promise.resolve().then(() => this.update(category)).finally(() => { this.pending.delete(category); });
    this.pending.set(category, task);
    return task;
  }

  private acquire(): Promise<void> {
    if (this.active < MAX_ACTIVE_UPDATES) { this.active++; return Promise.resolve(); }
    // Only eleven fixed source categories can be pending, with one job each.
    return new Promise(resolve => { this.waiting.push(resolve); });
  }

  private release(): void {
    const next = this.waiting.shift();
    if (next) next(); // Transfer the occupied slot directly to the waiting job.
    else this.active--;
  }

  private async update(category: SourceCategory): Promise<NewsFreshnessResult> {
    await this.acquire();
    try {
      const result = await this.updater!(category);
      if (result.success !== true || result.errors !== 0 || !Number.isSafeInteger(result.newArticles) || result.newArticles < 0) {
        throw new Error('RSS update did not complete');
      }
      const checkedAt = this.now();
      this.checked.set(category, checkedAt);
      this.failedUntil.delete(category);
      return { category, status: 'updated', newArticles: result.newArticles, checkedAt: new Date(checkedAt).toISOString(), retryAfterSeconds: FRESH_FOR_MS / 1000 };
    } catch {
      this.failedUntil.set(category, this.now() + FAILURE_BACKOFF_MS);
      throw new FreshNewsUnavailableError(FAILURE_BACKOFF_MS / 1000);
    } finally { this.release(); }
  }
}
