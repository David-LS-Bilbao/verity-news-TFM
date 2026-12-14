import { Router, type RequestHandler } from 'express';
import type { AdminAccessController } from '../controllers/admin-access.controller';
import { requireAdministrator } from '../middleware/admin-auth.middleware';
import { createAdminOperationGuard } from '../middleware/admin-operation.middleware';

export function createAdminAccessRoutes(controller: AdminAccessController, authorize: RequestHandler = requireAdministrator, operationGuard: ReturnType<typeof createAdminOperationGuard> = createAdminOperationGuard()): Router {
  const router = Router();
  router.get('/authority', authorize, controller.authority);
  router.get('/users/:uid/access', authorize, controller.access);
  router.get('/audit', authorize, controller.audit);
  router.get('/operations/:id', authorize, controller.operation);
  router.patch('/users/:uid/access', authorize, operationGuard(controller.mutation('access')));
  router.post('/users/:uid/status', authorize, operationGuard(controller.mutation('status')));
  router.post('/users/:uid/revoke-sessions', authorize, operationGuard(controller.mutation('revoke-sessions')));
  router.post('/users/:uid/administration', authorize, operationGuard(controller.mutation('administration')));
  return router;
}
