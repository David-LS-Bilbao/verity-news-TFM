import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { isSafeReason, visibleReason } from '../../../../tools/admin/reason.cjs';
import { ALL_CAPABILITIES, hasCapability, inspectAuthority } from '../../../../tools/admin/permissions.cjs';
import type { AdminAccessAction, AdminAccessPayload, AdminAccessSnapshot, AdminAccessStore, AdminIdentity, AdminIdentityAccount, AdminIdentityWriter, AdminOperation, StoredAdminOperation } from './admin-access.types';
import { AdminAccessError } from './admin-access.types';
import { snapshot } from './admin-access.policy';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const uidValid = (uid: unknown): uid is string => typeof uid === 'string' && uid.length > 0 && uid.length <= 128 && !/[\u0000-\u001f\u007f]/.test(uid) && uid !== '.' && uid !== '..';
const object = (value: unknown): Record<string, unknown> => { if (!value || typeof value !== 'object' || Array.isArray(value)) throw new AdminAccessError(400, 'VALIDATION_ERROR'); return value as Record<string, unknown>; };
const iso = (value: unknown): value is string => typeof value === 'string' && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
function delegated(account: AdminIdentityAccount): string[] {
  const claims = account.customClaims ?? {};
  if (claims.admin !== true) return [];
  if (claims.owner === true) return [...ALL_CAPABILITIES];
  const values = claims.adminCapabilities;
  return Array.isArray(values) && values.length <= ALL_CAPABILITIES.length && new Set(values).size === values.length && values.every(value => typeof value === 'string' && (ALL_CAPABILITIES as readonly string[]).includes(value)) ? values : [];
}
function actorValid(identity: AdminIdentity): void {
  if (!identity?.token || !identity.account || !uidValid(identity.token.uid) || identity.account.uid !== identity.token.uid || identity.account.disabled !== false) throw new AdminAccessError(401, 'IDENTITY_INVALID');
  if (identity.token.admin !== true || identity.account.customClaims?.admin !== true) throw new AdminAccessError(403, 'CAPABILITY_REQUIRED');
}
function allowed(identity: AdminIdentity, action: AdminAccessAction, now: Date): void {
  actorValid(identity);
  const authority = inspectAuthority(identity.token, identity.account, now.getTime());
  const capability = action === 'access' ? 'users.plan.write' : action === 'status' ? 'users.status.write' : 'users.sessions.revoke';
  if (action === 'administration' ? !authority.owner : !hasCapability(authority, capability)) throw new AdminAccessError(403, 'CAPABILITY_REQUIRED');
  if (action !== 'access' && authority.reauthenticationRequired) throw new AdminAccessError(403, 'REAUTH_REQUIRED');
  if (action === 'administration' && authority.mfaRequired) throw new AdminAccessError(403, 'MFA_REQUIRED');
}
export function parseAdminAccessMutation(action: AdminAccessAction, input: unknown): AdminAccessPayload {
  const value = object(input), common = ['expectedVersion', 'reason'];
  const fields = action === 'access' ? ['plan', 'deepAnalysis', 'startsAt', 'expiresAt'] : action === 'status' ? ['disabled'] : action === 'administration' ? ['admin', 'capabilities'] : [];
  if (Object.keys(value).some(key => ![...common, ...fields].includes(key)) || typeof value.expectedVersion !== 'string' || !/^[a-f0-9]{64}$/.test(value.expectedVersion) || !isSafeReason(value.reason)) throw new AdminAccessError(400, 'VALIDATION_ERROR');
  const parsed: AdminAccessPayload = { expectedVersion: value.expectedVersion, reason: value.reason };
  if (action === 'access') {
    if ((!Object.hasOwn(value, 'plan') && !Object.hasOwn(value, 'deepAnalysis')) || !iso(value.startsAt) || (value.expiresAt !== null && !iso(value.expiresAt)) || (typeof value.expiresAt === 'string' && Date.parse(value.expiresAt) <= Date.parse(value.startsAt))) throw new AdminAccessError(400, 'VALIDATION_ERROR');
    if (Object.hasOwn(value, 'plan')) { if (value.plan !== null && value.plan !== 'FREE' && value.plan !== 'PREMIUM') throw new AdminAccessError(400, 'VALIDATION_ERROR'); parsed.plan = value.plan; }
    if (Object.hasOwn(value, 'deepAnalysis')) { if (value.deepAnalysis !== null && typeof value.deepAnalysis !== 'boolean') throw new AdminAccessError(400, 'VALIDATION_ERROR'); parsed.deepAnalysis = value.deepAnalysis; }
    parsed.startsAt = value.startsAt; parsed.expiresAt = value.expiresAt as string | null;
  } else if (action === 'status') {
    if (typeof value.disabled !== 'boolean') throw new AdminAccessError(400, 'VALIDATION_ERROR'); parsed.disabled = value.disabled;
  } else if (action === 'administration') {
    if (typeof value.admin !== 'boolean' || !Array.isArray(value.capabilities) || value.capabilities.length > ALL_CAPABILITIES.length || new Set(value.capabilities).size !== value.capabilities.length || value.capabilities.some(capability => typeof capability !== 'string' || !(ALL_CAPABILITIES as readonly string[]).includes(capability)) || (!value.admin && value.capabilities.length !== 0)) throw new AdminAccessError(400, 'VALIDATION_ERROR');
    parsed.admin = value.admin; parsed.capabilities = [...value.capabilities].sort();
  }
  return parsed;
}
export function publicAdminOperation(value: StoredAdminOperation): AdminOperation {
  const { id, actorUid, targetUid, action, reason, status, createdAt, completedAt, resultCode, before, after } = value;
  return { id, actorUid, targetUid, action, reason: visibleReason(reason), status, createdAt, completedAt, resultCode, before, after };
}
export class AdminAccessService {
  constructor(private readonly store: AdminAccessStore, private readonly identity: AdminIdentityWriter, private readonly now: () => Date = () => new Date(), private readonly externalTimeoutMs = 10000, private readonly wait: (milliseconds: number) => Promise<void> = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds))) {
    if (!Number.isSafeInteger(externalTimeoutMs) || externalTimeoutMs < 1 || externalTimeoutMs > 60000) throw Error('Invalid administrative timeout');
  }
  private envelope<T>(data: T) { const observedAt = this.now().toISOString(); return { success: true as const, data, meta: { schemaVersion: 'verity-admin/v1' as const, observedAt, period: { from: null, to: null, timezone: 'UTC' as const }, sources: [{ key: 'verity', state: 'available' as const, asOf: observedAt }], partial: false } }; }
  async authority(identity: AdminIdentity) {
    actorValid(identity); const authority = inspectAuthority(identity.token, identity.account, this.now().getTime());
    return this.envelope({ ...authority, writesAvailable: (authority.owner || authority.capabilities.length > 0) && await this.store.isReady() });
  }
  private async account(uid: string): Promise<AdminIdentityAccount> {
    try { const account = await this.identity.getUser(uid); if (!account || account.uid !== uid || typeof account.disabled !== 'boolean') throw Error('Invalid identity source'); return account; }
    catch (error) { if (error && typeof error === 'object' && 'code' in error && error.code === 'auth/user-not-found') throw new AdminAccessError(404, 'NOT_FOUND'); throw new AdminAccessError(503, 'IDENTITY_UNAVAILABLE'); }
  }
  private async current(uid: string, reader: Pick<AdminAccessStore, 'getProfile'>): Promise<AdminAccessSnapshot> {
    const account = await this.account(uid), profile = await reader.getProfile(uid);
    if (!profile) throw new AdminAccessError(404, 'NOT_FOUND');
    return snapshot(profile, account, delegated(account), this.now());
  }
  async access(identity: AdminIdentity, uid: string) { actorValid(identity); if (!uidValid(uid)) throw new AdminAccessError(400, 'VALIDATION_ERROR'); return this.envelope(await this.current(uid, this.store)); }
  async operation(identity: AdminIdentity, id: string) {
    actorValid(identity); if (!uuid.test(id)) throw new AdminAccessError(400, 'VALIDATION_ERROR');
    const operation = await this.store.getOperation(id); if (!operation) throw new AdminAccessError(404, 'NOT_FOUND'); return this.envelope(publicAdminOperation(operation));
  }
  async audit(identity: AdminIdentity, limit = 20, cursor?: string) {
    actorValid(identity); if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) throw new AdminAccessError(400, 'VALIDATION_ERROR');
    let after: { id: string; createdAt: string } | undefined;
    if (cursor !== undefined) {
      try { if (!/^[A-Za-z0-9_-]{1,512}$/.test(cursor)) throw Error('cursor'); const bytes = Buffer.from(cursor, 'base64url'); if (bytes.toString('base64url') !== cursor) throw Error('cursor'); const parsed = object(JSON.parse(bytes.toString('utf8'))); if (Object.keys(parsed).sort().join(',') !== 'createdAt,id' || typeof parsed.id !== 'string' || !uuid.test(parsed.id) || !iso(parsed.createdAt)) throw Error('cursor'); after = { id: parsed.id, createdAt: parsed.createdAt }; }
      catch { throw new AdminAccessError(400, 'VALIDATION_ERROR'); }
    }
    const rows = await this.store.listOperations(limit + 1, after), items = rows.slice(0, limit).map(publicAdminOperation), last = items.at(-1);
    return this.envelope({ items, nextCursor: rows.length > limit && last ? Buffer.from(JSON.stringify({ createdAt: last.createdAt, id: last.id })).toString('base64url') : null });
  }
  private async external(operation: () => Promise<unknown>): Promise<void> {
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try { await Promise.race([operation(), new Promise<never>((_, reject) => { timeout = setTimeout(() => reject(Error('Administrative provider timeout')), this.externalTimeoutMs); })]); }
    finally { if (timeout) clearTimeout(timeout); }
  }
  private async revoke(uid: string, operationId: string, session: import('./admin-access.types').AdminAccessSession): Promise<void> {
    // Firebase compares whole-second auth_time with validSince. Cross a second boundary so all
    // sessions authenticated before this request's revocation phase are older than the cutoff.
    const cutoff = Math.floor(this.now().getTime() / 1000) * 1000 + 1000;
    await this.wait(Math.max(0, cutoff - this.now().getTime()) + 100);
    await session.checkpoint(operationId);
    await this.external(() => this.identity.revokeRefreshTokens(uid));
    const account = await this.account(uid), actual = Date.parse(account.tokensValidAfterTime ?? '');
    if (!Number.isFinite(actual) || actual < cutoff) throw Error('Session revocation cutoff not confirmed');
  }
  async mutate(identity: AdminIdentity, action: AdminAccessAction, uid: string, key: string, raw: unknown) {
    allowed(identity, action, this.now());
    if (!uidValid(uid) || !uuid.test(key)) throw new AdminAccessError(400, 'VALIDATION_ERROR');
    const payload = parseAdminAccessMutation(action, raw);
    if (payload.expiresAt && Date.parse(payload.expiresAt) <= this.now().getTime()) throw new AdminAccessError(400, 'VALIDATION_ERROR');
    const payloadHash = createHash('sha256').update(JSON.stringify({ action, uid, payload })).digest('hex');
    const value = await this.store.coordinated(async session => {
      // Repeat the current role check after serialization, never dispatch using a stale account snapshot.
      const actor = { token: identity.token, account: await this.account(identity.token.uid) };
      allowed(actor, action, this.now());
      const previous = await session.findOperation(actor.token.uid, key);
      if (previous) { if (previous.payloadHash !== payloadHash || previous.targetUid !== uid || previous.action !== action) throw new AdminAccessError(409, 'IDEMPOTENCY_CONFLICT'); return previous; }
      if (await session.barrier()) throw new AdminAccessError(503, 'COORDINATION_UNAVAILABLE');
      const target = await this.account(uid);
      const targetClaims = target.customClaims ?? {};
      const authority = inspectAuthority(actor.token, actor.account, this.now().getTime());
      // Only a verified owner may change their own product access, never their authority/status.
      // Other owners and malformed owner-shaped targets retain the original protection.
      const ownProductAccess = action === 'access' && uid === actor.token.uid && authority.owner &&
        targetClaims.admin === true && targetClaims.owner === true && target.disabled === false;
      if (targetClaims.owner !== undefined && targetClaims.owner !== false && !ownProductAccess) throw new AdminAccessError(409, 'OWNER_PROTECTED');
      if (!authority.owner && (targetClaims.admin === true || uid === actor.token.uid)) throw new AdminAccessError(403, 'CAPABILITY_REQUIRED');
      const profile = await session.getProfile(uid); if (!profile) throw new AdminAccessError(404, 'NOT_FOUND');
      const before = snapshot(profile, target, delegated(target), this.now());
      if (payload.expectedVersion !== before.version) throw new AdminAccessError(409, 'VERSION_CONFLICT');
      let claims: Record<string, unknown> | undefined;
      if (action === 'administration') {
        if (uid === actor.token.uid) throw new AdminAccessError(409, 'OWNER_PROTECTED');
        claims = { ...targetClaims };
        if (payload.admin) { claims.admin = true; claims.adminCapabilities = payload.capabilities; }
        else { delete claims.admin; delete claims.adminCapabilities; }
        if (Buffer.byteLength(JSON.stringify(claims), 'utf8') > 1000) throw new AdminAccessError(400, 'CLAIMS_TOO_LARGE');
      }
      // beginIntent commits both the audit and durable barrier before any external write.
      const operation = await session.beginIntent({ actorUid: actor.token.uid, targetUid: uid, action, reason: payload.reason, payloadHash, idempotencyKey: key, before });
      let phase: 'write' | 'revoke' | 'readback' = 'write';
      try {
        await session.checkpoint(operation.id);
        if (action === 'access') {
          await session.saveOverride(uid, profile.revision, { plan: payload.plan === undefined ? profile.override?.plan ?? null : payload.plan, deepAnalysis: payload.deepAnalysis === undefined ? profile.override?.deepAnalysis ?? null : payload.deepAnalysis, startsAt: payload.startsAt!, expiresAt: payload.expiresAt! }, { plan: profile.basePlan, deepAnalysis: profile.baseDeepAnalysis });
        } else if (action === 'status') {
          await this.external(() => this.identity.updateUser(uid, { disabled: payload.disabled! }));
        } else if (action === 'administration') {
          await this.external(() => this.identity.setCustomUserClaims(uid, claims!));
          // Confirm claim removal first, so later requests already deny if revocation fails.
          const written = await this.account(uid);
          if (!isDeepStrictEqual(written.customClaims ?? {}, claims)) throw Error('Administrative role readback mismatch');
          if (!payload.admin) { phase = 'revoke'; await this.revoke(uid, operation.id, session); }
        } else { phase = 'revoke'; await this.revoke(uid, operation.id, session); }
        phase = 'readback'; await session.checkpoint(operation.id);
        const after = await this.current(uid, session);
        if ((action === 'status' && after.disabled !== payload.disabled) || (action === 'administration' && (after.admin !== payload.admin || JSON.stringify(after.capabilities) !== JSON.stringify(payload.admin ? payload.capabilities : []))) ||
            (action === 'access' && (after.override?.plan !== (payload.plan === undefined ? profile.override?.plan ?? null : payload.plan) || after.override?.deepAnalysis !== (payload.deepAnalysis === undefined ? profile.override?.deepAnalysis ?? null : payload.deepAnalysis) || after.override?.startsAt !== payload.startsAt || after.override?.expiresAt !== payload.expiresAt))) throw Error('Administrative readback mismatch');
        return await session.complete(operation.id, after);
      } catch (error) {
        if (action === 'access' && error instanceof AdminAccessError && error.code === 'VERSION_CONFLICT') {
          let after: AdminAccessSnapshot | null = null; try { after = await this.current(uid, session); } catch { /* No private errors. */ }
          return session.fail(operation.id, 'VERSION_CONFLICT', after);
        }
        // No retries or guessed rollback: a pending/partial operation fences all later writes.
        let after: AdminAccessSnapshot | null = null; try { after = await this.current(uid, session); } catch { /* No private error is recorded. */ }
        try { return await session.uncertain(operation.id, phase === 'revoke' && action === 'administration' && after?.admin === false ? 'PARTIAL' : 'RECONCILIATION_REQUIRED', phase === 'revoke' ? 'SESSION_REVOCATION_UNCERTAIN' : 'MUTATION_UNCERTAIN', after); }
        catch { throw new AdminAccessError(503, 'AUDIT_UNAVAILABLE'); }
      }
    });
    return this.envelope(publicAdminOperation(value));
  }
}
