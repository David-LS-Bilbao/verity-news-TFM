// Full CLI + PostgreSQL backup/restore smoke, only inside the CI-owned disposable database.
'use strict';
const path = require('node:path');
const fs = require('node:fs');
const { randomUUID } = require('node:crypto');
const { createRequire } = require('node:module');
const { spawnSync } = require('node:child_process');
const { TARGETS } = require('../ci/integration.cjs');
const { requireIntegrationDatabase } = require('../../tests/harness/database-guard.cjs');

const ROOT = path.resolve(__dirname, '../..');
const COMPOSE = path.join(ROOT, 'tests/harness/compose.integration.yml');
const CLI = path.join(__dirname, 'retention-maintenance.cjs');
const MONITOR = path.join(__dirname, 'retention-monitor.cjs');
const REFERENCE = '2026-11-30T12:00:00.000Z';
const DAY = 86400000;

function subprocess(executable, args, env = process.env, expectedSuccess = true) {
  const result = spawnSync(executable, args, { cwd: ROOT, env, encoding: 'utf8', timeout: 60000, maxBuffer: 1024 * 1024, shell: false });
  if (result.error || result.signal || (expectedSuccess ? result.status !== 0 : result.status === 0)) {
    throw Error('Disposable retention subprocess failed its expected outcome');
  }
  return result;
}

function client(module, url) {
  const localRequire = createRequire(path.join(ROOT, TARGETS[module].directory, 'package.json'));
  const { PrismaClient } = localRequire('@prisma/client');
  if (module === 'verity') {
    const { PrismaPg } = localRequire('@prisma/adapter-pg');
    return new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
  }
  return new PrismaClient({ datasources: { db: { url } } });
}

function snapshot(rows) {
  return JSON.stringify(rows, (_, value) => typeof value === 'bigint' ? value.toString() : value);
}

async function run(module, env = process.env) {
  if (!Object.hasOwn(TARGETS, module)) throw Error('Choose disposable verity or mba');
  const target = TARGETS[module];
  if (env.INTEGRATION_DATABASE_DISPOSABLE !== '1' || env.DATABASE_URL !== target.url) throw Error('Disposable target required');
  requireIntegrationDatabase({ module, env });
  const prisma = client(module, target.url);
  const ids = Array.from({ length: 4 }, () => randomUUID());
  const extraId = randomUUID();
  const reference = new Date(REFERENCE);
  const cutoff = new Date(reference.getTime() - 180 * DAY);
  const database = new URL(target.url).pathname.slice(1);
  const endpoint = new URL(target.url).host;
  const label = 'disposable-' + module;
  const user = module === 'verity' ? 'verity_integration' : 'mba_integration';
  const project = 'verity-ci-integration-' + module;
  const marker = path.join(ROOT, 'tmp', project + '.owned');
  if (!/^[0-9a-f-]{36}$/.test(env.RETENTION_DISPOSABLE_TOKEN || '') ||
      fs.readFileSync(marker, 'utf8') !== project + '\n' + env.RETENTION_DISPOSABLE_TOKEN) {
    throw Error('Owned disposable project required');
  }
  const archive = '/tmp/retention-disposable-' + module + '.dump';
  const statusFile = path.join(ROOT, 'tmp', 'retention-smoke-' + module + '-' + env.RETENTION_DISPOSABLE_TOKEN + '.json');
  const compose = ['compose', '-p', project, '-f', COMPOSE, 'exec', '-T', target.service];
  const base = [module, '--target', label, '--endpoint', endpoint, '--database', database, '--reference', REFERENCE];
  const cliEnv = { ...env, RETENTION_DATABASE_URL: target.url };
  const cli = (action, args = [], extraEnv = {}, success = true) =>
    subprocess(process.execPath, [CLI, action, ...base, ...args], { ...cliEnv, ...extraEnv }, success);
  const where = { id: { in: ids } };
  try {
    if (await prisma.aiOperationRun.count() !== 0) throw Error('Disposable database must have no AI runs');
    await prisma.aiOperationRun.createMany({ data: ids.map((id, index) => ({
      id, module, operationKey: 'retention-disposable-fixture', requestId: 'request-' + id,
      correlationId: 'correlation-' + id, metadataJson: { fixture: true, index },
      debugPayloadJson: { fixture: true, index },
      createdAt: index === 0 ? new Date(cutoff.getTime() - 1) : index === 1 ? cutoff : new Date(reference.getTime() - DAY),
      debugPayloadExpiresAt: index === 2 ? reference : new Date(reference.getTime() - 1),
    })) });
    process.stdout.write('retention-smoke: fixture ready\n');
    const before = snapshot(await prisma.aiOperationRun.findMany({ where, orderBy: { id: 'asc' } }));
    subprocess('docker', [...compose, 'pg_dump', '-U', user, '-d', database, '-a', '-Fc', '-t', 'public.ai_operation_runs', '-f', archive], env);
    subprocess('docker', [...compose, 'pg_restore', '-l', archive], env);
    process.stdout.write('retention-smoke: backup verified\n');
    const preview = JSON.parse(cli('preview').stdout);
    if (preview.deletableRuns !== 1 || preview.scrubbableDebugPayloads !== 2 ||
        snapshot(await prisma.aiOperationRun.findMany({ where, orderBy: { id: 'asc' } })) !== before) {
      throw Error('Disposable preview changed rows or counts');
    }
    process.stdout.write('retention-smoke: preview verified\n');
    const applyArgs = ['--preview-id', preview.previewId, '--approval', 'disposable-fixture',
      '--backup-id', 'disposable-pg-dump', '--operator', 'ci-retention'];
    cli('apply', applyArgs, {}, false); // Missing opt-in must fail without writing.
    await prisma.aiOperationRun.create({ data: { id: extraId, module, operationKey: 'retention-disposable-fixture',
      requestId: 'request-' + extraId, correlationId: 'correlation-' + extraId,
      createdAt: new Date(cutoff.getTime() - 2) } });
    cli('apply', applyArgs, { RETENTION_ALLOW_APPLY: '1' }, false); // Stale preview must fail.
    if (await prisma.aiOperationRun.count() !== 5) throw Error('Stale preview made a write');
    await prisma.aiOperationRun.delete({ where: { id: extraId } });
    process.stdout.write('retention-smoke: failure signals verified\n');
    const applied = JSON.parse(cli('apply', applyArgs, { RETENTION_ALLOW_APPLY: '1' }).stdout);
    if (applied.deletedRuns !== 1 || applied.scrubbedDebugPayloads !== 2 ||
        await prisma.aiOperationRun.count() !== 3) throw Error('Disposable application count mismatch');
    process.stdout.write('retention-smoke: application verified\n');
    await prisma.aiOperationRun.deleteMany({ where });
    subprocess('docker', [...compose, 'pg_restore', '--exit-on-error', '--data-only', '--table', 'ai_operation_runs',
      '-U', user, '-d', database, archive], env);
    if (snapshot(await prisma.aiOperationRun.findMany({ where, orderBy: { id: 'asc' } })) !== before) {
      throw Error('Disposable PostgreSQL restore did not reproduce the fixture');
    }
    process.stdout.write('retention-smoke: restore verified\n');
    const monitorEnv = { ...cliEnv, RETENTION_STATUS_FILE: statusFile, RETENTION_MAX_AGE_HOURS: '24',
      RETENTION_EXPECTED_MODULE: module, RETENTION_EXPECTED_TARGET: label };
    const monitored = JSON.parse(subprocess(process.execPath, [MONITOR, 'preview', ...base], monitorEnv).stdout);
    if (monitored.status !== 'ok' ||
        JSON.parse(subprocess(process.execPath, [MONITOR, 'check'], monitorEnv).stdout).status !== 'ok') {
      throw Error('Disposable monitor did not record a healthy preview');
    }
    fs.writeFileSync(statusFile, JSON.stringify({ module, target: label, lastStatus: 'passed',
      lastSuccessAt: '2020-01-01T00:00:00.000Z' }));
    const overdue = JSON.parse(subprocess(process.execPath, [MONITOR, 'check'], monitorEnv, false).stdout);
    if (overdue.alert !== 'retention_preview_overdue') throw Error('Missed schedule did not alert');
    process.stdout.write('retention-smoke: monitor signals verified\n');
    return { module, preview: 'passed', application: 'passed', backupRestore: 'passed', failureSignals: 'passed' };
  } finally {
    if (fs.existsSync(statusFile)) fs.unlinkSync(statusFile);
    try { await prisma.aiOperationRun.deleteMany({ where: { id: { in: [...ids, extraId] } } }); }
    finally { await prisma.$disconnect(); }
  }
}

if (require.main === module) {
  run(process.argv[2]).then(result => process.stdout.write(JSON.stringify(result) + '\n'))
    .catch(() => { process.stderr.write('Disposable retention smoke failed.\n'); process.exitCode = 1; });
}
module.exports = { run };
