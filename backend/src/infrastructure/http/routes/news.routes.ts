/**
 * News Routes (Infrastructure/Presentation Layer)
 * Defines HTTP routes for news article endpoints.
 *
 * PRIVACY: Favorite endpoints require authentication.
 * GET endpoints use optional auth to enrich with per-user data.
 */

import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { NewsRefreshController } from '../controllers/news-refresh.controller';
import { NewsController } from '../controllers/news.controller';
import { authenticate, optionalAuthenticate } from '../middleware/auth.middleware';

export class NewsRoutes {
  static get routes(): Router {
    const router = Router();
    return router;
  }

  static createRoutes(newsController: NewsController, freshness?: NewsRefreshController): Router {
    const router = Router();

    // Bounded per-IP checks share a process-wide per-category freshness cache.
    router.post('/refresh', rateLimit({ windowMs: 60_000, max: 30, standardHeaders: true, legacyHeaders: false,
      message: { success: false, error: 'Too many news freshness checks' } }), (req, res) => {
      if (!freshness) { res.status(503).json({ success: false, error: 'News refresh unavailable' }); return; }
      return freshness.refresh(req, res);
    });

    // PATCH /api/news/:id/favorite - Toggle favorite (REQUIRES AUTH for per-user isolation)
    router.patch('/:id/favorite', authenticate, newsController.toggleFavorite.bind(newsController));

    // GET /api/news/search - Search news with Waterfall strategy (Sprint 19)
    // IMPORTANT: Must be BEFORE /:id route to avoid route collision
    router.get('/search', optionalAuthenticate, newsController.search.bind(newsController));

    // GET /api/news - Get all news (optional auth for per-user favorite enrichment)
    router.get('/', optionalAuthenticate, newsController.getNews.bind(newsController));

    // GET /api/news/:id - Get single article (optional auth for per-user favorite status)
    router.get('/:id', optionalAuthenticate, newsController.getNewsById.bind(newsController));

    return router;
  }
}

// Legacy export for backward compatibility
export function createNewsRoutes(newsController: NewsController, freshness?: NewsRefreshController): Router {
  return NewsRoutes.createRoutes(newsController, freshness);
}
