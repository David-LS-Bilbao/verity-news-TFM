import { describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { actor, fixture, now, reason } from './admin-access.fixture';
import { resolveEffectiveAccess } from '../../../src/application/admin/admin-access.policy';

const validity = { startsAt: now.toISOString(), expiresAt: new Date(now.getTime() + 60000).toISOString() };
function ownFixture() {
  const f = fixture();
  f.profiles.set('actor', { uid: 'actor', basePlan: 'FREE', baseDeepAnalysis: false, override: null, revision: 0 });
  f.accounts.get('actor')!.customClaims!.unrelated = { retained: true };
  const body = async (extra: object = {}) => ({ expectedVersion: (await f.service.access(actor(), 'actor')).data.version, reason, ...extra });
  return { ...f, body };
}
function noIdentityWrites(f: ReturnType<typeof ownFixture>) {
  expect(f.identity.setCustomUserClaims).not.toHaveBeenCalled();
  expect(f.identity.updateUser).not.toHaveBeenCalled();
  expect(f.identity.revokeRefreshTokens).not.toHaveBeenCalled();
}

describe('owner product access on the same verified account', () => {
  it('audits a self-plan grant without changing identity, base plan or administrative authority', async () => {
    const f = ownFixture(), before = structuredClone(f.accounts.get('actor'));
    const result = await f.service.mutate(actor(), 'access', 'actor', randomUUID(), await f.body({ plan: 'PREMIUM', deepAnalysis: true, ...validity }));
    expect(result.data).toMatchObject({ status: 'COMPLETED', actorUid: 'actor', targetUid: 'actor', action: 'access', reason, before: { plan: 'FREE', admin: true, owner: true }, after: { plan: 'PREMIUM', deepAnalysis: true, basePlan: 'FREE', admin: true, owner: true } });
    expect(f.events).toEqual(['intent', 'access', 'complete']); expect(f.barrier()).toBeNull();
    expect(f.accounts.get('actor')).toEqual(before); expect(f.profiles.get('actor')!.basePlan).toBe('FREE'); noIdentityWrites(f);
    expect((await f.service.audit(actor())).data.items[0].id).toBe(result.data.id);
  });
  it('allows independent deep-analysis concession, withdrawal and return to base with expiry', async () => {
    const f = ownFixture();
    for (const deepAnalysis of [true, false, null]) {
      await f.service.mutate(actor(), 'access', 'actor', randomUUID(), await f.body({ plan: null, deepAnalysis, ...validity }));
      const current = (await f.service.access(actor(), 'actor')).data;
      expect(current.plan).toBe('FREE'); expect(current.deepAnalysis).toBe(deepAnalysis === true);
      expect(resolveEffectiveAccess(current.basePlan, current.baseDeepAnalysis, current.override, new Date(validity.expiresAt))).toEqual({ plan: 'FREE', deepAnalysis: false });
    }
    expect(f.operations.size).toBe(3); noIdentityWrites(f);
  });
  it('retains the same idempotent audit and refuses a changed payload or stale version', async () => {
    const f = ownFixture(), key = randomUUID(), body = await f.body({ plan: 'PREMIUM', ...validity });
    const first = await f.service.mutate(actor(), 'access', 'actor', key, body);
    const replay = await f.service.mutate(actor(), 'access', 'actor', key, body);
    expect(replay.data.id).toBe(first.data.id); expect(f.session.saveOverride).toHaveBeenCalledOnce();
    await expect(f.service.mutate(actor(), 'access', 'actor', key, { ...body, plan: 'FREE' })).rejects.toMatchObject({ code: 'IDEMPOTENCY_CONFLICT' });
    await expect(f.service.mutate(actor(), 'access', 'actor', randomUUID(), { ...body, plan: 'FREE' })).rejects.toMatchObject({ code: 'VERSION_CONFLICT' });
    expect(f.operations.size).toBe(1); noIdentityWrites(f);
  });
  it.each(['status', 'revoke-sessions', 'administration'] as const)('keeps self %s protected before intent and external effects', async action => {
    const f = ownFixture(), extra = action === 'status' ? { disabled: true } : action === 'administration' ? { admin: false, capabilities: [] } : {};
    await expect(f.service.mutate(actor(), action, 'actor', randomUUID(), await f.body(extra))).rejects.toMatchObject({ code: 'OWNER_PROTECTED' });
    expect(f.operations.size).toBe(0); noIdentityWrites(f);
  });
  it('does not let another owner change this owner product access', async () => {
    const f = ownFixture(); f.accounts.set('other-owner', { uid: 'other-owner', disabled: false, customClaims: { admin: true, owner: true } });
    const other = actor(); other.token.uid = 'other-owner'; other.account = f.accounts.get('other-owner')!;
    await expect(f.service.mutate(other, 'access', 'actor', randomUUID(), await f.body({ plan: 'PREMIUM', ...validity }))).rejects.toMatchObject({ code: 'OWNER_PROTECTED' });
    expect(f.operations.size).toBe(0); noIdentityWrites(f);
  });
  it('requires ownership in the signed token as well as current account', async () => {
    const f = ownFixture(), old = actor(false, ['users.plan.write']);
    await expect(f.service.mutate(old, 'access', 'actor', randomUUID(), await f.body({ plan: 'PREMIUM', ...validity }))).rejects.toMatchObject({ code: 'OWNER_PROTECTED' });
    expect(f.operations.size).toBe(0); noIdentityWrites(f);
  });
  it('denies a delegate changing their own administrative product access', async () => {
    const f = ownFixture(), delegate = actor(false, ['users.plan.write']); f.accounts.set('actor', delegate.account);
    await expect(f.service.mutate(delegate, 'access', 'actor', randomUUID(), await f.body({ plan: 'PREMIUM', ...validity }))).rejects.toMatchObject({ code: 'CAPABILITY_REQUIRED' });
    expect(f.operations.size).toBe(0); noIdentityWrites(f);
  });
  it.each(['true', null, 1])('does not relax protection for malformed owner %j on the same UID', async claim => {
    const f = ownFixture(), malformed = actor(); malformed.token.owner = claim; f.accounts.get('actor')!.customClaims!.owner = claim; malformed.account = f.accounts.get('actor')!;
    await expect(f.service.mutate(malformed, 'access', 'actor', randomUUID(), await f.body({ plan: 'PREMIUM', ...validity }))).rejects.toMatchObject({ code: 'OWNER_PROTECTED' });
    expect(f.operations.size).toBe(0); noIdentityWrites(f);
  });
  it('rechecks lost ownership inside the coordinator before allowing the exception', async () => {
    const f = ownFixture(), body = await f.body({ plan: 'PREMIUM', ...validity }); f.accounts.get('actor')!.customClaims = { admin: true, owner: false, adminCapabilities: ['users.plan.write'] };
    await expect(f.service.mutate(actor(), 'access', 'actor', randomUUID(), body)).rejects.toMatchObject({ code: 'CAPABILITY_REQUIRED' });
    expect(f.operations.size).toBe(0); noIdentityWrites(f);
  });
  it.each([{ owner: false }, { admin: false }, { capabilities: [] }, { actorUid: 'other' }])('cannot smuggle administrative fields into own access %j', async fields => {
    const f = ownFixture(); await expect(f.service.mutate(actor(), 'access', 'actor', randomUUID(), await f.body({ plan: 'PREMIUM', ...validity, ...fields }))).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    expect(f.operations.size).toBe(0); noIdentityWrites(f);
  });
  it('does not change own access if durable audit intent fails', async () => {
    const f = ownFixture(); vi.mocked(f.session.beginIntent).mockRejectedValueOnce(Error('test audit unavailable'));
    await expect(f.service.mutate(actor(), 'access', 'actor', randomUUID(), await f.body({ plan: 'PREMIUM', ...validity }))).rejects.toThrow('test audit unavailable');
    expect(f.session.saveOverride).not.toHaveBeenCalled(); expect(f.profiles.get('actor')!.override).toBeNull(); noIdentityWrites(f);
  });
});
