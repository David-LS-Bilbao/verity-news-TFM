import type { Request, Response } from 'express';
import { z } from 'zod';
import { READABLE_NEWS_CATEGORIES, type EnsureNewsFreshnessUseCase } from '../../../application/use-cases/ensure-news-freshness.usecase';

const refreshSchema = z.object({ category: z.enum(READABLE_NEWS_CATEGORIES) }).strict();

/** Readers can check shared RSS freshness; they cannot force a global ingest or enable AI. */
export class NewsRefreshController {
  constructor(private readonly freshness: Pick<EnsureNewsFreshnessUseCase, 'execute'>) {}

  async refresh(req: Request, res: Response): Promise<void> {
    res.setHeader('Cache-Control', 'no-store');
    const parsed = refreshSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, error: 'Invalid news category' });
      return;
    }
    try {
      const data = await this.freshness.execute(parsed.data.category);
      res.status(200).json({ success: true, data });
    } catch (error) {
      const seconds = (error as { retryAfterSeconds?: unknown })?.retryAfterSeconds;
      res.setHeader('Retry-After', String(typeof seconds === 'number' && seconds > 0 && seconds <= 300 ? Math.ceil(seconds) : 30));
      res.status(503).json({ success: false, error: 'News sources are temporarily unavailable' });
    }
  }
}
