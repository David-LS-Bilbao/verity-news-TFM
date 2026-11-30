'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { parseArgs, previewId, run } = require('./retention-maintenance.cjs');

const url = 'postgresql://user:secret@127.0.0.1:55432/verity_news_integration_test';
const env = { RETENTION_DATABASE_URL: url };
const base = ['verity', '--target', 'disposable-verity', '--endpoint', '127.0.0.1:55432', '--database', 'verity_news_integration_test'];
const reference = '2026-11-30T12:00:00.000Z';
const preview = { referenceDate: new Date(reference), runRetentionCutoff: new Date('2026-06-03T12:00:00.000Z'),
  deletableRuns: 2, scrubbableDebugPayloads: 1 };
const policy = { runRetentionDays: 180, debugPayloadRetentionDays: 30 };

test('plan requires no URL or database', () => {
  assert.equal(parseArgs([], {}).mode, 'plan');
  assert.equal(parseArgs(['plan'], {}).mode, 'plan');
});

test('refuses missing or mismatched database and malformed options before connecting', () => {
  assert.throws(() => parseArgs(['preview', ...base], {}), /RETENTION_DATABASE_URL/);
  assert.throws(() => parseArgs(['preview', 'verity', '--target', 'disposable-verity', '--endpoint', '127.0.0.1:55433',
    '--database', 'verity_news_integration_test'], env), /endpoint mismatch/);
  assert.throws(() => parseArgs(['preview', 'verity', '--target', 'disposable-verity', '--endpoint', '127.0.0.1:55432',
    '--database', 'other'], env), /identity mismatch/);
  assert.throws(() => parseArgs(['preview', ...base, '--reference', '2026-11-30'], env), /exact UTC/);
  assert.throws(() => parseArgs(['preview', ...base, '--approval', 'review-1'], env), /Apply options/);
  assert.throws(() => parseArgs(['preview', ...base, '--target', 'other'], env), /duplicate/);
});

test('apply requires opt-in, preview identity, operator and approval', () => {
  const args = ['apply', ...base, '--reference', reference, '--preview-id', 'a'.repeat(64), '--approval', 'review-123', '--backup-id', 'backup-123', '--operator', 'operator-1'];
  assert.throws(() => parseArgs(args, env), /disabled/);
  assert.throws(() => parseArgs(args.slice(0, -2), { ...env, RETENTION_ALLOW_APPLY: '1' }), /requires preview/);
  assert.equal(parseArgs(args, { ...env, RETENTION_ALLOW_APPLY: '1' }).mode, 'apply');
});

test('preview reads only and disconnects', async () => {
  const input = parseArgs(['preview', ...base, '--reference', reference], env);
  let calls = 0, disconnects = 0;
  const result = await run(input, { makeService: async () => ({
    prisma: { $disconnect: async () => { disconnects++; } },
    service: { previewRetentionPolicies: async () => { calls++; return preview; }, getRetentionPolicy: () => policy,
      enforceRetentionPolicies: async () => { throw Error('must not apply'); } },
  }) });
  assert.equal(result.mode, 'preview');
  assert.equal(result.deletableRuns, 2);
  assert.equal(result.previewId, previewId(input, preview, policy));
  assert.equal(calls, 1);
  assert.equal(disconnects, 1);
  assert.equal(JSON.stringify(result).includes('secret'), false);
});

test('apply refuses changed preview and disconnects without writing', async () => {
  const input = parseArgs(['apply', ...base, '--reference', reference, '--preview-id', 'a'.repeat(64),
    '--approval', 'review-123', '--backup-id', 'backup-123', '--operator', 'operator-1'], { ...env, RETENTION_ALLOW_APPLY: '1' });
  let writes = 0, disconnects = 0;
  await assert.rejects(run(input, { makeService: async () => ({
    prisma: { $disconnect: async () => { disconnects++; } },
    service: { previewRetentionPolicies: async () => preview, getRetentionPolicy: () => policy,
      enforceRetentionPolicies: async () => { writes++; return { deletedRuns: 2, scrubbedDebugPayloads: 1 }; } },
  }) }), /Preview changed/);
  assert.equal(writes, 0);
  assert.equal(disconnects, 1);
});

test('matching preview permits exactly one apply and reports counts', async () => {
  const initial = parseArgs(['preview', ...base, '--reference', reference], env);
  const id = previewId(initial, preview, policy);
  const input = parseArgs(['apply', ...base, '--reference', reference, '--preview-id', id,
    '--approval', 'review-123', '--backup-id', 'backup-123', '--operator', 'operator-1'], { ...env, RETENTION_ALLOW_APPLY: '1' });
  let writes = 0;
  const result = await run(input, { makeService: async () => ({
    prisma: { $disconnect: async () => {} },
    service: { previewRetentionPolicies: async () => preview, getRetentionPolicy: () => policy,
      enforceRetentionPolicies: async () => { writes++; return { deletedRuns: 2, scrubbedDebugPayloads: 1 }; } },
  }) });
  assert.equal(writes, 1);
  assert.equal(result.deletedRuns, 2);
  assert.equal(result.approval, 'review-123');
  assert.equal(result.backupId, 'backup-123');
});
