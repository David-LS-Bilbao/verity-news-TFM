/**
 * Search Routes (Infrastructure/Presentation Layer)
 * Defines HTTP routes for semantic search endpoints
 */

import { Router } from 'express';
import { SearchController } from '../controllers/search.controller';
import { authenticate } from '../middleware/auth.middleware';

export function createSearchRoutes(searchController: SearchController): Router {
  const router = Router();

  // Paid semantic search requires a verified session before embedding/generation.
  router.get('/', authenticate, (req, res) => searchController.search(req, res));

  return router;
}
