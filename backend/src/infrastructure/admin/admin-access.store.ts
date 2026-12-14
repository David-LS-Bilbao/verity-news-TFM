import { Pool, type PoolClient, type QueryResultRow } from 'pg';
import { randomUUID } from 'node:crypto';
import type { AdminAccessOverride, AdminAccessProfile, AdminAccessSession, AdminAccessSnapshot, AdminAccessStore, AdminOperationInput, StoredAdminOperation } from '../../application/admin/admin-access.types';
import { AdminAccessError } from '../../application/admin/admin-access.types';
import { UserPreferencesSchema } from '../http/schemas/user-profile.schema';

interface RawProfile extends QueryResultRow { uid: string; base_plan: 'FREE' | 'PREMIUM'; preferences: unknown; version: number | null; plan: 'FREE' | 'PREMIUM' | null; deep_analysis: boolean | null; starts_at: Date | null; expires_at: Date | null }
interface RawOperation extends QueryResultRow { id: string; actor_uid: string; target_uid: string; action: StoredAdminOperation['action']; reason: string; status: StoredAdminOperation['status']; created_at: Date; completed_at: Date | null; result_code: string | null; before_json: AdminAccessSnapshot | null; after_json: AdminAccessSnapshot | null; payload_hash: string; idempotency_key: string }
const operation = (row: RawOperation): StoredAdminOperation => ({ id: row.id, actorUid: row.actor_uid, targetUid: row.target_uid, action: row.action, reason: row.reason, status: row.status, createdAt: row.created_at.toISOString(), completedAt: row.completed_at?.toISOString() ?? null, resultCode: row.result_code, before: row.before_json, after: row.after_json, payloadHash: row.payload_hash, idempotencyKey: row.idempotency_key });
async function profile(connection: Pick<Pool, 'query'> | PoolClient, uid: string): Promise<AdminAccessProfile | null> {
  const result = await connection.query<RawProfile>('SELECT u.id AS uid, u.subscription_plan::text AS base_plan, u.preferences, a.version, a.plan::text AS plan, a.deep_analysis, a.starts_at, a.expires_at FROM users u LEFT JOIN admin_user_access a ON a.user_id = u.id WHERE u.id = $1', [uid]);
  const row = result.rows[0]; if (!row) return null;
  const preferences = UserPreferencesSchema.safeParse(row.preferences);
  return { uid: row.uid, basePlan: row.base_plan, baseDeepAnalysis: preferences.success && preferences.data.entitlements?.deepAnalysis === true,
    revision: row.version ?? 0, override: row.starts_at ? { plan: row.plan, deepAnalysis: row.deep_analysis, startsAt: row.starts_at.toISOString(), expiresAt: row.expires_at?.toISOString() ?? null } : null };
}
class PgAdminAccessSession implements AdminAccessSession {
  constructor(private readonly client: PoolClient, private readonly alive: () => boolean) {}
  private connection(): PoolClient { if (!this.alive()) throw new AdminAccessError(503, 'COORDINATION_UNAVAILABLE'); return this.client; }
  getProfile(uid: string) { return profile(this.connection(), uid); }
  async findOperation(actorUid: string, key: string) { const result = await this.connection().query<RawOperation>('SELECT * FROM admin_operations WHERE actor_uid = $1 AND idempotency_key = $2::uuid', [actorUid, key]); return result.rows[0] ? operation(result.rows[0]) : null; }
  async barrier() { const result = await this.connection().query<{ active_operation_id: string | null }>('SELECT active_operation_id FROM admin_authority_state WHERE id = $1', ['global']); if (result.rows.length !== 1) throw new AdminAccessError(503, 'COORDINATION_UNAVAILABLE'); return result.rows[0]!.active_operation_id; }
  private async transaction<T>(action: (connection: PoolClient) => Promise<T>): Promise<T> {
    const connection = this.connection(); await connection.query('BEGIN');
    try { const result = await action(connection); await connection.query('COMMIT'); return result; }
    catch (error) { try { await connection.query('ROLLBACK'); } catch { /* No retry/lease recovery. */ } throw error; }
  }
  async beginIntent(input: AdminOperationInput) {
    return this.transaction(async connection => {
      const state = await connection.query<{ active_operation_id: string | null }>('SELECT active_operation_id FROM admin_authority_state WHERE id = $1 FOR UPDATE', ['global']);
      if (state.rows.length !== 1 || state.rows[0]!.active_operation_id !== null) throw new AdminAccessError(503, 'COORDINATION_UNAVAILABLE');
      const id = randomUUID();
      const created = await connection.query<RawOperation>('INSERT INTO admin_operations (id, actor_uid, target_uid, action, reason, payload_hash, idempotency_key, before_json, status) VALUES ($1::uuid, $2, $3, $4, $5, $6, $7::uuid, $8::jsonb, $9) RETURNING *', [id, input.actorUid, input.targetUid, input.action, input.reason, input.payloadHash, input.idempotencyKey, JSON.stringify(input.before), 'PENDING']);
      await connection.query('UPDATE admin_authority_state SET active_operation_id = $1::uuid, updated_at = NOW() WHERE id = $2', [id, 'global']);
      return operation(created.rows[0]!);
    });
  }
  async checkpoint(id: string) { if (await this.barrier() !== id) throw new AdminAccessError(503, 'COORDINATION_UNAVAILABLE'); }
  async saveOverride(uid: string, revision: number, override: AdminAccessOverride, expectedBase: { plan: 'FREE' | 'PREMIUM'; deepAnalysis: boolean }) {
    await this.transaction(async connection => {
      await connection.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [uid]);
      const current = await profile(connection, uid);
      if (!current || current.revision !== revision || current.basePlan !== expectedBase.plan || current.baseDeepAnalysis !== expectedBase.deepAnalysis) throw new AdminAccessError(409, 'VERSION_CONFLICT');
    const result = await this.connection().query('INSERT INTO admin_user_access (user_id, version, plan, deep_analysis, starts_at, expires_at) SELECT $1, 1, $2::"SubscriptionPlan", $3, $4::timestamptz, $5::timestamptz WHERE $6::integer = 0 OR EXISTS (SELECT 1 FROM admin_user_access WHERE user_id = $1 AND version = $6::integer) ON CONFLICT (user_id) DO UPDATE SET version = admin_user_access.version + 1, plan = EXCLUDED.plan, deep_analysis = EXCLUDED.deep_analysis, starts_at = EXCLUDED.starts_at, expires_at = EXCLUDED.expires_at, updated_at = NOW() WHERE admin_user_access.version = $6::integer RETURNING version', [uid, override.plan, override.deepAnalysis, override.startsAt, override.expiresAt, revision]);
    if (result.rows.length !== 1) throw new AdminAccessError(409, 'VERSION_CONFLICT');
    });
  }
  async fail(id: string, code: string, after: AdminAccessSnapshot | null) {
    return this.transaction(async connection => {
      const result = await connection.query<RawOperation>('UPDATE admin_operations SET status = $2, after_json = $3::jsonb, result_code = $4, completed_at = NOW() WHERE id = $1::uuid AND status = $5 RETURNING *', [id, 'FAILED', after === null ? null : JSON.stringify(after), code, 'PENDING']);
      if (result.rows.length !== 1) throw new AdminAccessError(503, 'AUDIT_UNAVAILABLE');
      const released = await connection.query('UPDATE admin_authority_state SET active_operation_id = NULL, updated_at = NOW() WHERE id = $1 AND active_operation_id = $2::uuid', ['global', id]);
      if (released.rowCount !== 1) throw new AdminAccessError(503, 'COORDINATION_UNAVAILABLE');
      return operation(result.rows[0]!);
    });
  }
  async complete(id: string, after: AdminAccessSnapshot) {
    return this.transaction(async connection => {
      const result = await connection.query<RawOperation>('UPDATE admin_operations SET status = $2, after_json = $3::jsonb, result_code = $4, completed_at = NOW() WHERE id = $1::uuid AND status = $5 RETURNING *', [id, 'COMPLETED', JSON.stringify(after), 'COMPLETED', 'PENDING']);
      if (result.rows.length !== 1) throw new AdminAccessError(503, 'AUDIT_UNAVAILABLE');
      const released = await connection.query('UPDATE admin_authority_state SET active_operation_id = NULL, updated_at = NOW() WHERE id = $1 AND active_operation_id = $2::uuid', ['global', id]);
      if (released.rowCount !== 1) throw new AdminAccessError(503, 'COORDINATION_UNAVAILABLE');
      return operation(result.rows[0]!);
    });
  }
  async uncertain(id: string, status: 'PARTIAL' | 'RECONCILIATION_REQUIRED', code: string, after: AdminAccessSnapshot | null) {
    // Deliberately keep active_operation_id. A restart, timeout or lost session must not authorize the next write.
    const result = await this.connection().query<RawOperation>('UPDATE admin_operations SET status = $2, after_json = $3::jsonb, result_code = $4, completed_at = NOW() WHERE id = $1::uuid AND status = $5 RETURNING *', [id, status, after === null ? null : JSON.stringify(after), code, 'PENDING']);
    if (result.rows.length !== 1) throw new AdminAccessError(503, 'AUDIT_UNAVAILABLE'); return operation(result.rows[0]!);
  }
}
/** Pool is a dedicated session-capable connection, not a transaction-mode connection pooler. */
export class PgAdminAccessStore implements AdminAccessStore {
  constructor(readonly pool: Pool) {}
  getProfile(uid: string) { return profile(this.pool, uid); }
  async isReady() { try { const result = await this.pool.query<{ active_operation_id: string | null }>('SELECT active_operation_id FROM admin_authority_state WHERE id = $1', ['global']); return result.rows.length === 1 && result.rows[0]!.active_operation_id === null; } catch { return false; } }
  async getOperation(id: string) { const result = await this.pool.query<RawOperation>('SELECT * FROM admin_operations WHERE id = $1::uuid', [id]); return result.rows[0] ? operation(result.rows[0]) : null; }
  async listOperations(limit: number, cursor?: { createdAt: string; id: string }) {
    const result = cursor ? await this.pool.query<RawOperation>('SELECT * FROM admin_operations WHERE (created_at, id) < ($1::timestamptz, $2::uuid) ORDER BY created_at DESC, id DESC LIMIT $3::integer', [cursor.createdAt, cursor.id, limit]) : await this.pool.query<RawOperation>('SELECT * FROM admin_operations ORDER BY created_at DESC, id DESC LIMIT $1::integer', [limit]);
    return result.rows.map(operation);
  }
  async coordinated<T>(action: (session: AdminAccessSession) => Promise<T>): Promise<T> {
    let client: PoolClient;
    try { client = await this.pool.connect(); } catch { throw new AdminAccessError(503, 'COORDINATION_UNAVAILABLE'); }
    let locked = false, alive = true;
    const lost = () => { alive = false; }; client.on('error', lost); client.on('end', lost);
    try {
      const result = await client.query<{ locked: boolean }>('SELECT pg_try_advisory_lock(192837465, 812398475) AS locked');
      locked = result.rows[0]?.locked === true; if (!locked) throw new AdminAccessError(503, 'COORDINATION_UNAVAILABLE');
      return await action(new PgAdminAccessSession(client, () => alive));
    } finally {
      if (locked && alive) { try { await client.query('SELECT pg_advisory_unlock(192837465, 812398475)'); } catch { alive = false; } }
      client.removeListener('error', lost); client.removeListener('end', lost); client.release(!alive);
    }
  }
}
