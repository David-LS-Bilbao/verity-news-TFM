// Explicit operator entry point for AI observability retention. No dotenv or default database.
'use strict';
const path = require('node:path');
const crypto = require('node:crypto');
const { createRequire } = require('node:module');

const ROOT = path.resolve(__dirname, '../..');
const MODULES = Object.freeze({ verity: 'backend', mba: 'media-bias-atlas/backend' });

function parseArgs(argv, env = process.env) {
  if (argv.length === 0 || argv[0] === 'plan') return { mode: 'plan' };
  const [mode, module, ...rest] = argv;
  if (!['preview', 'apply'].includes(mode) || !Object.hasOwn(MODULES, module)) throw Error('Choose preview|apply and verity|mba');
  if (rest.length % 2) throw Error('Options require values');
  const options = {};
  for (let i = 0; i < rest.length; i += 2) {
    const key = rest[i];
    if (!['--target', '--endpoint', '--database', '--reference', '--preview-id', '--approval', '--backup-id', '--operator'].includes(key) ||
        Object.hasOwn(options, key)) throw Error('Invalid or duplicate option');
    options[key] = rest[i + 1];
  }
  if (!env.RETENTION_DATABASE_URL) throw Error('RETENTION_DATABASE_URL is required');
  const url = new URL(env.RETENTION_DATABASE_URL);
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname || !url.pathname.slice(1)) throw Error('Invalid database URL');
  if (!options['--endpoint'] || url.host !== options['--endpoint']) throw Error('Database endpoint mismatch');
  if (!options['--database'] || decodeURIComponent(url.pathname.slice(1)) !== options['--database']) throw Error('Database identity mismatch');
  if (!options['--target'] || !/^[a-zA-Z0-9][a-zA-Z0-9_-]{2,63}$/.test(options['--target'])) throw Error('Target label required');
  if (mode === 'apply') {
    if (env.RETENTION_ALLOW_APPLY !== '1') throw Error('Apply is disabled');
    if (!options['--reference'] || !options['--preview-id'] || !options['--approval'] || !options['--backup-id'] || !options['--operator']) throw Error('Apply requires preview, approval, backup and operator');
    if (!/^[a-f0-9]{64}$/.test(options['--preview-id']) || !/^[a-zA-Z0-9_-]{3,80}$/.test(options['--approval']) ||
        !/^[a-zA-Z0-9_-]{3,80}$/.test(options['--backup-id']) ||
        !/^[a-zA-Z0-9_.@-]{3,100}$/.test(options['--operator'])) throw Error('Invalid approval metadata');
  } else if (options['--preview-id'] || options['--approval'] || options['--backup-id'] || options['--operator']) throw Error('Apply options are not valid for preview');
  const reference = options['--reference'] ? new Date(options['--reference']) : new Date();
  if (!Number.isFinite(reference.getTime()) || (options['--reference'] && reference.toISOString() !== options['--reference'])) throw Error('Reference must be an exact UTC timestamp');
  return { mode, module, target: options['--target'], endpoint: options['--endpoint'], database: options['--database'], url: env.RETENTION_DATABASE_URL,
    reference, previewId: options['--preview-id'], approval: options['--approval'], backupId: options['--backup-id'], operator: options['--operator'] };
}

function previewId(input, preview, policy) {
  const canonical = JSON.stringify({ module: input.module, target: input.target, endpoint: input.endpoint, database: input.database,
    reference: preview.referenceDate.toISOString(), cutoff: preview.runRetentionCutoff.toISOString(),
    deletableRuns: preview.deletableRuns, scrubbableDebugPayloads: preview.scrubbableDebugPayloads,
    runRetentionDays: policy.runRetentionDays, debugPayloadRetentionDays: policy.debugPayloadRetentionDays });
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

async function makeService(input) {
  const directory = path.join(ROOT, MODULES[input.module]);
  const localRequire = createRequire(path.join(directory, 'package.json'));
  const { PrismaClient } = localRequire('@prisma/client');
  let prisma;
  if (input.module === 'verity') {
    const { PrismaPg } = localRequire('@prisma/adapter-pg');
    prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: input.url }) });
  } else prisma = new PrismaClient({ datasources: { db: { url: input.url } } });
  const { AIObservabilityService } = localRequire(path.join(directory, 'dist/infrastructure/observability/ai-observability.service.js'));
  return { prisma, service: new AIObservabilityService(prisma, process.env) };
}

async function run(input, dependencies = {}) {
  if (input.mode === 'plan') return { mode: 'plan', defaultAction: 'no database access',
    requirements: ['explicit database URL, endpoint, database name and target label', 'built backend',
      'apply additionally requires allow flag, matching preview ID, approval, backup ID and operator'] };
  const connection = await (dependencies.makeService || makeService)(input);
  try {
    const preview = await connection.service.previewRetentionPolicies(input.reference);
    const policy = connection.service.getRetentionPolicy();
    const id = previewId(input, preview, policy);
    if (input.mode === 'preview') return { mode: 'preview', module: input.module, target: input.target,
      database: input.database, reference: preview.referenceDate.toISOString(), cutoff: preview.runRetentionCutoff.toISOString(),
      policy, deletableRuns: preview.deletableRuns, scrubbableDebugPayloads: preview.scrubbableDebugPayloads, previewId: id };
    if (id !== input.previewId) throw Error('Preview changed; apply refused');
    const result = await connection.service.enforceRetentionPolicies(input.reference);
    return { mode: 'apply', module: input.module, target: input.target, database: input.database,
      reference: preview.referenceDate.toISOString(), previewId: id, approval: input.approval, backupId: input.backupId, operator: input.operator,
      deletedRuns: result.deletedRuns, scrubbedDebugPayloads: result.scrubbedDebugPayloads };
  } finally { await connection.prisma.$disconnect(); }
}

if (require.main === module) {
  run(parseArgs(process.argv.slice(2))).then(result => process.stdout.write(JSON.stringify(result) + '\n'))
    .catch(() => { process.stderr.write('Retention maintenance failed; inspect private operator logs.\n'); process.exitCode = 1; });
}

module.exports = { parseArgs, previewId, run };
