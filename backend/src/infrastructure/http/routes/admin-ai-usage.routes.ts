import { NextFunction, Request, Response, Router } from 'express';
import { AdminAiUsageController } from '../controllers/admin-ai-usage.controller';
import { asyncHandler } from '../middleware/async-handler';
import { requireAdministrator } from '../middleware/admin-auth.middleware';

function requireInternalSecret(req: Request, res: Response, next: NextFunction): void {
  const providedSecret = req.header('x-admin-secret');
  const expectedSecret = process.env.ADMIN_API_SECRET || '';

  if (!expectedSecret || !providedSecret || providedSecret !== expectedSecret) {
    res.status(401).json({
      success: false,
      error: 'Unauthorized',
    });
    return;
  }

  next();
}

export function createAdminAiUsageRoutes(controller: AdminAiUsageController): Router {
  const router = Router();
  router.use(requireAdministrator);

  router.get(
    '/overview',
    requireInternalSecret,
    asyncHandler(controller.getOverview.bind(controller))
  );

  router.get(
    '/runs',
    requireInternalSecret,
    asyncHandler(controller.getRuns.bind(controller))
  );

  router.get(
    '/prompts',
    requireInternalSecret,
    asyncHandler(controller.getPrompts.bind(controller))
  );

  router.get(
    '/compare',
    requireInternalSecret,
    asyncHandler(controller.getComparison.bind(controller))
  );

  return router;
}
