import type { PrismaClient } from '@prisma/client';
import { operationalPlans } from './operational-plans';
import { effectiveFeeds } from './feeds.store';
import { AdminDashboardService } from '../../application/admin/admin-dashboard.service';
import type { AdminConfiguration, AdminEnvironment } from '../../application/admin/admin-dashboard.types';
import { AdminDashboardController } from '../http/controllers/admin-dashboard.controller';
import { firebaseAuth } from '../external/firebase.admin';
import { readRuntimePolicy } from '../config/runtime-policy';
import { PrismaAdminReader } from './prisma-admin-reader';
import { FirebaseAdminReader } from './firebase-admin-reader';

export function adminEnvironment(env: NodeJS.ProcessEnv): AdminEnvironment {
  if (env.VERITY_LOCAL_PERSISTENT === 'true') return 'local';
  if (env.FIREBASE_VALIDATION_ENVIRONMENT === 'staging' || env.FIREBASE_PROJECT_ID?.includes('staging')) return 'staging';
  return env.NODE_ENV === 'production' ? 'production' : 'unknown';
}
export function readAdminConfiguration(env: NodeJS.ProcessEnv = process.env): AdminConfiguration {
  const policy = readRuntimePolicy(env), mode = env.VERITY_SEMANTIC_MODE ?? 'off';
  return { environment: adminEnvironment(env), aiEnabled: policy.aiEnabled, backgroundJobsEnabled: policy.backgroundJobsEnabled,
    semanticMode: ['off', 'parallel'].includes(mode) ? mode : 'unknown' };
}
export function createAdminDashboardController(prisma: PrismaClient) {
  const catalog = async () => (await effectiveFeeds(prisma)).filter(feed => feed.active)
    .map(({ id, category, url, name }) => ({ id, category, url, publisher: name }));
  return new AdminDashboardController(new AdminDashboardService(new PrismaAdminReader(prisma), new FirebaseAdminReader(firebaseAuth), catalog, () => readAdminConfiguration(), undefined, operationalPlans));
}
