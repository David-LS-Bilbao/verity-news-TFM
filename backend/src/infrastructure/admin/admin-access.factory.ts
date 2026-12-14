import { Pool } from 'pg';
import type { AdminIdentityWriter } from '../../application/admin/admin-access.types';
import { AdminAccessService } from '../../application/admin/admin-access.service';
import { AdminAccessController } from '../http/controllers/admin-access.controller';
import { PgAdminAccessStore } from './admin-access.store';

const pools = new Set<Pool>();
/** The connection must be session-capable: local profile pins the same direct dedicated PostgreSQL. */
export function createAdminAccessController(identity: AdminIdentityWriter, databaseUrl: string | undefined = process.env.DIRECT_URL ?? process.env.DATABASE_URL): AdminAccessController {
  if (!databaseUrl) throw Error('Explicit administrative database required');
  const pool = new Pool({ connectionString: databaseUrl, max: 4, connectionTimeoutMillis: 10000, idleTimeoutMillis: 30000, allowExitOnIdle: true });
  pool.on('error', () => { /* Individual operations fail closed; connection errors never log credentials. */ });
  pools.add(pool);
  return new AdminAccessController(new AdminAccessService(new PgAdminAccessStore(pool), identity));
}
export async function closeAdminAccessStores(): Promise<void> { const closing = [...pools]; pools.clear(); await Promise.all(closing.map(pool => pool.end())); }
