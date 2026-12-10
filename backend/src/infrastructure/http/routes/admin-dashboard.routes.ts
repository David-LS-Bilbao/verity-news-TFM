import { Router, type RequestHandler } from 'express';
import type { AdminDashboardController } from '../controllers/admin-dashboard.controller';
import { requireAdministrator } from '../middleware/admin-auth.middleware';
/** All reads authorize before touching either the database or the Firebase directory. */
export function createAdminDashboardRoutes(controller: AdminDashboardController, authorize: RequestHandler = requireAdministrator): Router {
  const router = Router();
  router.use(authorize);
  router.get('/overview', controller.overview);
  router.get('/users', controller.users);
  router.get('/users/:uid', controller.user);
  router.get('/access-policies', controller.policies);
  router.get('/sources', controller.sources);
  router.get('/configuration', controller.configuration);
  return router;
}
