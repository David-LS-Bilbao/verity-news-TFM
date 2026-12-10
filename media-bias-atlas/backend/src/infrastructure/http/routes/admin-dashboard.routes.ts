import { Router } from 'express';
import { ReadMbaAdminOverview, type AdminEnvironment, type MbaAdminOverviewReader } from '../../../application/admin/read-admin-overview';
import { PrismaMbaAdminOverviewReader, mbaAdminEnvironment, type MbaAdminOverviewDatabase } from '../../admin/prisma-admin-overview-reader';
import { prisma } from '../../database/prismaClient';
import { createRequireAdmin, type AdminIdentityVerifier } from '../middleware/require-admin';
import { auditAdminOperation } from '../middleware/admin-audit';

interface AdminDashboardDependencies {
  database?: MbaAdminOverviewDatabase;
  reader?: MbaAdminOverviewReader;
  getIdentity?: () => AdminIdentityVerifier;
  environment?: AdminEnvironment;
  now?: () => Date;
}

/** GET-only route; all database access occurs after current Firebase authorization. */
export function createAdminDashboardRoutes(dependencies: AdminDashboardDependencies = {}): Router {
  const router = Router();
  const overview = new ReadMbaAdminOverview(
    dependencies.reader ?? new PrismaMbaAdminOverviewReader(dependencies.database ?? prisma),
    dependencies.environment ?? mbaAdminEnvironment(),
    dependencies.now,
  );
  const authorize = createRequireAdmin(dependencies.getIdentity);
  router.get('/overview', auditAdminOperation, authorize, (req, res) => {
    if (Object.keys(req.query).length) {
      res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'This overview does not accept query filters.' } });
      return;
    }
    void overview.execute().then(body => res.json(body)).catch(() => {
      res.status(503).json({ success: false, error: { code: 'DATA_UNAVAILABLE', message: 'Administrative overview unavailable.' } });
    });
  });
  return router;
}
