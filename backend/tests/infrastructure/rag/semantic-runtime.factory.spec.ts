import fs from 'node:fs';
import type { PrismaClient } from '@prisma/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSemanticRuntime } from '../../../src/infrastructure/rag/semantic-runtime.factory';
import { DisabledSemanticRetrieval, SemanticEvidenceService } from '../../../src/application/services/semantic-evidence.service';
import { AiDisabledError } from '../../../src/domain/errors/infrastructure.error';
const valid = () => ({ VERITY_SEMANTIC_MODE: 'parallel', GEMINI_API_KEY: 'fixture-injected-key', VERITY_LOCAL_AI_TEST_BUDGET: 'verity-v2-tests-2026-11-13-eur4', FIREBASE_PROJECT_ID: 'verity-news-staging-768c7', INTEGRATION_DATABASE_DISPOSABLE: '1', VERITY_TEST_DATABASE_URL: 'postgresql://fixture:fixture@127.0.0.1:55432/verity_news_integration_test?schema=public' });
function prismaTrap() {
 const accesses: PropertyKey[] = [];
 return { accesses, prisma: new Proxy({}, { get(_target, key) { accesses.push(key); throw new Error('Factory must not touch a database'); } }) as PrismaClient };
}
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
async function assertDisabled(runtime: ReturnType<typeof createSemanticRuntime>, accesses: PropertyKey[], network: ReturnType<typeof vi.fn>) {
 expect(runtime).toBeInstanceOf(DisabledSemanticRetrieval);
 await expect(runtime.searchIds('Consulta', 5)).rejects.toBeInstanceOf(AiDisabledError);
 await expect(runtime.answerArticle({ articleId: 'fixture', title: 'Titulo', url: 'https://example.test', question: 'Pregunta' })).rejects.toMatchObject({ code: 'AI_DISABLED', statusCode: 503 });
 expect(accesses).toEqual([]); expect(network).not.toHaveBeenCalled();
}
describe('semantic runtime factory capability gates', () => {
 it.each([undefined, 'off'])('defaults to a disabled runtime for mode %s without inspecting credentials or budget', async mode => {
  const { prisma, accesses } = prismaTrap(), network = vi.fn(); vi.stubGlobal('fetch', network);
  const env: Record<string, string | undefined> = { VERITY_SEMANTIC_MODE: mode };
  for (const key of ['GEMINI_API_KEY', 'VERITY_LOCAL_AI_TEST_BUDGET']) Object.defineProperty(env, key, { get() { throw new Error('Disabled mode must not inspect a paid capability'); } });
  await assertDisabled(createSemanticRuntime(prisma, true, env), accesses, network);
 });
 it('master disabled takes precedence over credentials and local budget even with parallel mode', async () => {
  const { prisma, accesses } = prismaTrap(), network = vi.fn(); vi.stubGlobal('fetch', network);
  const env: Record<string, string | undefined> = { VERITY_SEMANTIC_MODE: 'parallel' }; Object.defineProperty(env, 'GEMINI_API_KEY', { get() { throw new Error('No key read while master disabled'); } });
  await assertDisabled(createSemanticRuntime(prisma, false, env), accesses, network);
 });
 it.each([undefined, ''])('missing key %s disables before even evaluating the budget permission', async key => {
  const { prisma, accesses } = prismaTrap(), network = vi.fn(); vi.stubGlobal('fetch', network);
  const env: Record<string, string | undefined> = { VERITY_SEMANTIC_MODE: 'parallel', GEMINI_API_KEY: key }; Object.defineProperty(env, 'VERITY_LOCAL_AI_TEST_BUDGET', { get() { throw new Error('No capability read without key'); } });
  await assertDisabled(createSemanticRuntime(prisma, true, env), accesses, network);
 });
 it('a key without an explicit budget remains disabled and never consults staging configuration', async () => {
  const { prisma, accesses } = prismaTrap(), network = vi.fn(); vi.stubGlobal('fetch', network);
  const env: Record<string, string | undefined> = { VERITY_SEMANTIC_MODE: 'parallel', GEMINI_API_KEY: 'fixture' }; Object.defineProperty(env, 'FIREBASE_PROJECT_ID', { get() { throw new Error('No staging lookup without capability'); } });
  await assertDisabled(createSemanticRuntime(prisma, true, env), accesses, network);
 });
 it.each(['', 'PARALLEL', 'parallel ', 'legacy'])('rejects invalid mode %j rather than silently enabling a retired fallback', mode => {
  const { prisma, accesses } = prismaTrap(), network = vi.fn(); vi.stubGlobal('fetch', network);
  const env = { VERITY_SEMANTIC_MODE: mode }; Object.defineProperty(env, 'GEMINI_API_KEY', { get() { throw new Error('Invalid mode must fail first'); } });
  for (const enabled of [false, true]) expect(() => createSemanticRuntime(prisma, enabled, env)).toThrow('Invalid semantic read mode');
  expect(accesses).toEqual([]); expect(network).not.toHaveBeenCalled();
 });
 it.each([{ VERITY_LOCAL_AI_TEST_BUDGET: 'closed-old-approval' }, { FIREBASE_PROJECT_ID: 'verity-production' }, { FIREBASE_PROJECT_ID: undefined }, { INTEGRATION_DATABASE_DISPOSABLE: '0' }, { VERITY_TEST_DATABASE_URL: 'postgresql://fixture:fixture@remote.test:55432/verity_news_integration_test' }, { VERITY_TEST_DATABASE_URL: 'postgresql://fixture:fixture@127.0.0.1:5432/development' }, { VERITY_TEST_DATABASE_URL: 'postgresql://fixture:fixture@127.0.0.1:55432/verity_news_integration_test?sslmode=require' }, { DATABASE_URL: 'postgresql://fixture:fixture@127.0.0.1:5432/development' }])('refuses a partial or unsafe staging capability before DB/network: %j', changes => {
  const { prisma, accesses } = prismaTrap(), network = vi.fn(); vi.stubGlobal('fetch', network);
  expect(() => createSemanticRuntime(prisma, true, { ...valid(), ...changes })).toThrow(AiDisabledError); expect(accesses).toEqual([]); expect(network).not.toHaveBeenCalled();
 });
 it('constructs the fully permitted real runtime lazily without a DB operation, network or canonical ledger access', () => {
  const { prisma, accesses } = prismaTrap(), network = vi.fn(); vi.stubGlobal('fetch', network);
  const read = vi.spyOn(fs, 'readFileSync').mockImplementation(() => { throw new Error('No file read during construction'); });
  const stat = vi.spyOn(fs, 'lstatSync').mockImplementation(() => { throw new Error('No ledger inspection during construction'); });
  const open = vi.spyOn(fs, 'openSync').mockImplementation(() => { throw new Error('No file open during construction'); });
  let runtime: ReturnType<typeof createSemanticRuntime>;
  let fileOperations: number[] = [];
  try { runtime = createSemanticRuntime(prisma, true, valid()); fileOperations = [read.mock.calls.length, stat.mock.calls.length, open.mock.calls.length]; }
  finally { read.mockRestore(); stat.mockRestore(); open.mockRestore(); }
  expect(runtime).toBeInstanceOf(SemanticEvidenceService); expect(accesses).toEqual([]); expect(network).not.toHaveBeenCalled();
  expect(fileOperations).toEqual([0, 0, 0]);
 });
});
