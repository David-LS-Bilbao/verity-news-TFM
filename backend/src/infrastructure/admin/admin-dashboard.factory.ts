import type { PrismaClient } from '@prisma/client';
import { createHash } from 'node:crypto';
import { AdminDashboardService } from '../../application/admin/admin-dashboard.service';
import type { AdminConfiguration, AdminEnvironment } from '../../application/admin/admin-dashboard.types';
import { AdminDashboardController } from '../http/controllers/admin-dashboard.controller';
import { firebaseAuth } from '../external/firebase.admin';
import { getRssCatalog } from '../external/direct-spanish-rss.client';
import { identifyPublisher } from '../../domain/services/publisher-identity';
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
  const catalog = () => getRssCatalog().map(feed => ({ ...feed,
    id: createHash('sha256').update(feed.category+'\0'+feed.url).digest('hex').slice(0, 24),
    publisher: identifyPublisher(feed.url)?.name ?? new URL(feed.url).hostname }));
  return new AdminDashboardController(new AdminDashboardService(new PrismaAdminReader(prisma), new FirebaseAdminReader(firebaseAuth), catalog, () => readAdminConfiguration()));
}
