import { describe, expect, it, vi } from 'vitest';
import type { UserRecord } from 'firebase-admin/auth';
import type { PrismaClient } from '@prisma/client';
import { FirebaseAdminReader } from '../../../src/infrastructure/admin/firebase-admin-reader';
import { PrismaAdminReader } from '../../../src/infrastructure/admin/prisma-admin-reader';
import { readAdminConfiguration } from '../../../src/infrastructure/admin/admin-dashboard.factory';
import { getRssCatalog } from '../../../src/infrastructure/external/direct-spanish-rss.client';

const raw = () => ({ uid: 'fixture-user', email: 'reader@example.invalid', displayName: 'Reader', emailVerified: true, disabled: false,
  customClaims: { admin: true, owner: true, privateField: 'do-not-serialize-claims' }, passwordHash: 'do-not-serialize-hash', passwordSalt: 'do-not-serialize-salt',
  refreshToken: 'do-not-serialize-token', providerData: [{ providerId: 'google.com', email: 'provider-private@example.invalid' }] }) as unknown as UserRecord;

describe('administrative read adapters', () => {
  it('Firebase list is bounded and returns only selected identity fields', async () => {
    const client = { listUsers: vi.fn(async () => ({ users: [raw()], pageToken: 'next-token' })), getUser: vi.fn(async () => raw()) };
    const result = await new FirebaseAdminReader(client).list(20, 'current-token');
    expect(client.listUsers).toHaveBeenCalledWith(20, 'current-token');
    expect(result).toEqual({ users: [{ uid: 'fixture-user', email: 'reader@example.invalid', displayName: 'Reader', providers: ['google.com'], emailVerified: true, disabled: false, admin: true }], pageToken: 'next-token' });
    expect(JSON.stringify(result)).not.toContain('do-not-serialize'); expect(JSON.stringify(result)).not.toContain('provider-private');
    expect(client.getUser).not.toHaveBeenCalled();
  });
  it('Firebase account detail is sanitized and does not enumerate other identities', async () => {
    const client = { listUsers: vi.fn(), getUser: vi.fn(async () => raw()) };
    const response = await new FirebaseAdminReader(client).get('fixture-user'); expect(response.uid).toBe('fixture-user');
    expect(JSON.stringify(response)).not.toContain('do-not-serialize'); expect(client.listUsers).not.toHaveBeenCalled();
  });
  it.each([['auth/user-not-found',404,'NOT_FOUND'],['auth/internal-error',503,'IDENTITY_UNAVAILABLE']] as const)('Firebase detail error %s is mapped without raw provider data', async (code,status,expected) => {
    const client = { listUsers: vi.fn(), getUser: vi.fn(async () => { throw Object.assign(Error('provider-private'),{code}); }) };
    await expect(new FirebaseAdminReader(client).get('fixture-user')).rejects.toMatchObject({ status, code: expected, message: expected });
  });
  it('invalid provider cursor and malformed identity fail safely', async () => {
    const client = { listUsers: vi.fn(async () => { throw { code: 'auth/invalid-page-token', message: 'provider-private' }; }), getUser: vi.fn() };
    await expect(new FirebaseAdminReader(client).list(20,'bad')).rejects.toMatchObject({status:400,code:'VALIDATION_ERROR'});
    client.listUsers.mockResolvedValueOnce({ users: [{ ...raw(), emailVerified: undefined }], pageToken: undefined } as never);
    await expect(new FirebaseAdminReader(client).list(20)).rejects.toMatchObject({status:503,code:'IDENTITY_UNAVAILABLE'});
  });
  it('Prisma profile projection uses exact UID set and never returns preferences or personal history', async () => {
    const user = { findMany: vi.fn(async () => [{ id: 'fixture-user', subscriptionPlan: 'PREMIUM', preferences: { entitlements: { deepAnalysis: true } }, createdAt: new Date('2026-01-01T00:00:00Z') }]) };
    const reader = new PrismaAdminReader({ user } as unknown as PrismaClient), result = await reader.profilesByIds(['fixture-user']);
    expect(user.findMany).toHaveBeenCalledWith({ where: { id: { in: ['fixture-user'] } }, select: { id:true, subscriptionPlan:true, preferences:true, createdAt:true } });
    expect(result).toEqual([{id:'fixture-user',plan:'PREMIUM',deepAnalysis:true,createdAt:'2026-01-01T00:00:00.000Z'}]);
    expect(JSON.stringify(result)).not.toContain('preferences');
  });
  it('invalid preferences do not infer a feature that runtime profile parsing would deny', async () => {
    const reader = new PrismaAdminReader({ user: { findMany: async () => [{ id:'x',subscriptionPlan:'FREE',preferences:{ unexpected:'field',entitlements:{deepAnalysis:true} },createdAt:new Date() }] } } as unknown as PrismaClient);
    expect((await reader.profilesByIds(['x']))[0]?.deepAnalysis).toBe(false);
  });
  it('database counts use actual unfinished job states and bounded fixed SQL for size', async () => {
    const prisma = { ragEmbeddingJob:{count:vi.fn(async()=>2)},$queryRaw:vi.fn(async()=>[{bytes:1024n}]) };
    const reader = new PrismaAdminReader(prisma as unknown as PrismaClient);
    expect(await reader.countPendingEmbeddingJobs()).toBe(2); expect(prisma.ragEmbeddingJob.count).toHaveBeenCalledWith({where:{state:{in:['IN_FLIGHT','UNCERTAIN']}}});
    expect(await reader.databaseBytes()).toBe(1024);expect(prisma.$queryRaw).toHaveBeenCalledOnce();
    prisma.$queryRaw.mockResolvedValueOnce([{bytes:BigInt(Number.MAX_SAFE_INTEGER)+1n}]);await expect(reader.databaseBytes()).rejects.toThrow('Invalid database size');
  });
  it('configuration is a whitelist of effective policy, never values from private environment', () => {
    const result = readAdminConfiguration({VERITY_LOCAL_PERSISTENT:'true',VERITY_AI_ENABLED:'false',VERITY_BACKGROUND_JOBS_ENABLED:'false',VERITY_SEMANTIC_MODE:'off',FIREBASE_PRIVATE_KEY:'do-not-serialize',ADMIN_API_SECRET:'do-not-serialize'});
    expect(result).toEqual({environment:'local',aiEnabled:false,backgroundJobsEnabled:false,semanticMode:'off'}); expect(JSON.stringify(result)).not.toContain('do-not-serialize');
    expect(readAdminConfiguration({FIREBASE_PROJECT_ID:'example-staging'}).environment).toBe('staging');
    expect(readAdminConfiguration({NODE_ENV:'production'}).environment).toBe('production');
    expect(readAdminConfiguration({VERITY_SEMANTIC_MODE:'do-not-serialize'}).semanticMode).toBe('unknown');
  });
  it('static feed catalog returns fresh copies and never performs a fetch', () => {
    const first=getRssCatalog(), expected=first[0]!.url;first[0]!.url='https://mutated.invalid';first.push({category:'extra',url:'https://extra.invalid'});
    expect(getRssCatalog()[0]!.url).toBe(expected);expect(getRssCatalog()).toHaveLength(first.length-1);
  });
});

vi.mock('../../../src/infrastructure/admin/admin-access.effective',()=>({readAdminAccessOverride:vi.fn(async()=>null)}));
