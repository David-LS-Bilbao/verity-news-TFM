import 'server-only';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { AdminLocalStatus, AdminMetric, AdminSourceState } from '@/lib/admin/types';

const PROFILE = 'verity-local-persistent/v1';
type Json = Record<string, unknown>;
type SnapshotName = 'storage-status.json' | 'policy.json' | 'backup-last.json' | 'retention-preview.json' | 'admin-budget-status.json';
interface LocalEnvironment { LOCALAPPDATA?: string; VERITY_LOCAL_PERSISTENT?: string }
interface Dependencies {
  env?: LocalEnvironment;
  now?: () => Date;
  readSnapshot?: (name: SnapshotName) => Promise<unknown>;
}
function record(value: unknown): Json | null { return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Json : null; }
function numeric(value: unknown): value is number { return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0; }
function instant(value: unknown): value is string { return typeof value === 'string' && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value; }
function freshness(value: unknown, now: Date, maxAge: number): AdminSourceState {
  if (!instant(value) || Date.parse(value) > now.getTime() + 300_000) return 'unavailable';
  return now.getTime() - Date.parse(value) > maxAge ? 'stale' : 'available';
}
async function readFileSnapshot(env: LocalEnvironment, name: SnapshotName): Promise<unknown> {
  if (!env.LOCALAPPDATA || !path.isAbsolute(env.LOCALAPPDATA)) throw new Error('Local profile unavailable');
  const root = path.join(env.LOCALAPPDATA, 'VerityNewsV2');
  for (let folder = root; ; folder = path.dirname(folder)) {
    const stat = await fs.lstat(folder);
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error('Local snapshot directory refused');
    if (path.dirname(folder) === folder) break;
  }
  const filename = path.join(root, name), stat = await fs.lstat(filename);
  if (!stat.isFile() || stat.isSymbolicLink() || stat.size > 262_144) throw new Error('Local snapshot refused');
  return JSON.parse(await fs.readFile(filename, 'utf8'));
}
/** Called only after server-side administrator authorization. Reads fixed monitor snapshots only. */
export async function readLocalAdminStatus(dependencies: Dependencies = {}): Promise<AdminLocalStatus> {
  const env: LocalEnvironment = dependencies.env ?? { LOCALAPPDATA: process.env.LOCALAPPDATA, VERITY_LOCAL_PERSISTENT: process.env.VERITY_LOCAL_PERSISTENT }, now = (dependencies.now ?? (() => new Date()))();
  const metrics: Record<string, AdminMetric> = {};
  const definitions: Array<[string, AdminMetric['unit']]> = [
    ['databaseBudgetBytes','bytes'],['usedBytes','bytes'],['remainingBytes','bytes'],['backupBytes','bytes'],
    ['freeSystemBytes','bytes'],['freeBackupBytes','bytes'],['minFreeBytes','bytes'],['newsRetentionDays','count'],
    ['dailyCopies','count'],['weeklyCopies','count'],['backupVerifiedAt','datetime'],['retentionEligibleArticles','count'],['protectedFavorites','count'],['previewCutoff','datetime'],
    ['budgetCapMicrosEUR','microEUR'],['budgetReservedMicrosEUR','microEUR'],['budgetRemainingMicrosEUR','microEUR'],
  ];
  for (const [key, unit] of definitions) metrics[key] = { value:null, unit, state:'unavailable', source:'local.monitor', asOf:null };
  const result: AdminLocalStatus = { metrics, storageState:'unknown', retentionMode:'unknown' };
  if (env.VERITY_LOCAL_PERSISTENT !== 'true') return result;
  const reader = dependencies.readSnapshot ?? (name => readFileSnapshot(env, name));
  const read = async (name: SnapshotName) => { try { return record(await reader(name)); } catch { return null; } };
  const [storage, policy, backup, preview, budget] = await Promise.all([
    read('storage-status.json'),read('policy.json'),read('backup-last.json'),read('retention-preview.json'),read('admin-budget-status.json'),
  ]);
  const put = (key: string, value: unknown, state: AdminSourceState, asOf: unknown, source = 'local.monitor') => {
    const valid = metrics[key].unit === 'datetime' ? instant(value) : metrics[key].unit === 'microEUR' ? typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 : numeric(value);
    if (valid && (state === 'available' || state === 'stale') && instant(asOf)) metrics[key] = { ...metrics[key], value:metrics[key].unit === 'microEUR' ? String(value) : value as string | number, state, source, asOf };
  };
  if (storage?.profile === PROFILE) {
    const state = freshness(storage.checkedAt, now, 120_000);
    for (const key of ['databaseBudgetBytes','usedBytes','remainingBytes','backupBytes']) put(key, storage[key], state, storage.checkedAt);
    if (typeof storage.state === 'string' && ['normal','warning','retention_due','blocked'].includes(storage.state) && state !== 'unavailable') result.storageState = storage.state as AdminLocalStatus['storageState'];
    const filesystems = record(storage.measurements)?.filesystems;
    if (Array.isArray(filesystems)) for (const [key, name] of [['freeSystemBytes','profile-state'],['freeBackupBytes','backup-storage']]) {
      const item = filesystems.map(record).find(x => x?.name === name); put(key, item?.freeBytes, state, storage.checkedAt);
    }
  }
  if (policy?.version === 'verity-local-storage-policy/v1' && storage?.profile === PROFILE) {
    const state = freshness(storage.checkedAt, now, 120_000);
    for (const key of ['minFreeBytes','newsRetentionDays','dailyCopies','weeklyCopies']) put(key,policy[key],state,storage.checkedAt);
  }
  if (backup?.verified === true) put('backupVerifiedAt',backup.createdAt,freshness(backup.createdAt,now,26*3_600_000),backup.createdAt);
  if (preview?.profile === PROFILE && preview.mode === 'preview') {
    put('protectedFavorites',preview.protectedFavorites,freshness(preview.reference,now,26*3_600_000),preview.reference);
    put('previewCutoff',preview.cutoff,freshness(preview.reference,now,26*3_600_000),preview.reference);
    result.retentionMode = 'preview'; put('retentionEligibleArticles',preview.eligibleArticles,freshness(preview.reference,now,26*3_600_000),preview.reference);
  }
  if (budget?.version === 'verity-admin-budget-snapshot/v1' && budget.profile === PROFILE && budget.state === 'available'
    && budget.capMicrosEUR === 4_000_000 && numeric(budget.reservedMicrosEUR) && numeric(budget.remainingMicrosEUR)
    && Number.isSafeInteger(budget.reservedMicrosEUR) && Number.isSafeInteger(budget.remainingMicrosEUR)
    && budget.reservedMicrosEUR + budget.remainingMicrosEUR === budget.capMicrosEUR) {
    const state = freshness(budget.observedAt, now, 120_000);
    for (const [key, field] of [['budgetCapMicrosEUR','capMicrosEUR'],['budgetReservedMicrosEUR','reservedMicrosEUR'],['budgetRemainingMicrosEUR','remainingMicrosEUR']]) put(key,budget[field],state,budget.observedAt,'canonical-budget.snapshot');
  }
  return result;
}
