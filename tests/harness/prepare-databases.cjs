'use strict';
const path = require('node:path');
const { createRequire } = require('node:module');
const { spawnSync } = require('node:child_process');
const { requireIntegrationDatabase } = require('./database-guard.cjs');

async function prepare(module, env = process.env) {
  const url = requireIntegrationDatabase({ module, env });
  const root = path.resolve(__dirname, '../..');
  const directory = path.join(root, module === 'verity' ? 'backend' : 'media-bias-atlas/backend');
  const localRequire = createRequire(path.join(directory, 'package.json'));
  const { Client } = localRequire('pg');
  const client = new Client({ connectionString: url });
  try {
    await client.connect();
    const { rows } = await client.query('select current_database() as database, current_user as owner');
    const expected = module === 'verity'
      ? { database: 'verity_news_integration_test', owner: 'verity_integration' }
      : { database: 'media_bias_atlas_integration_test', owner: 'mba_integration' };
    if (rows[0].database !== expected.database || rows[0].owner !== expected.owner) {
      throw new Error('Preparación bloqueada: base o propietario distintos del compose de pruebas.');
    }
  } finally { await client.end(); }
  const result = spawnSync(process.execPath, [path.join(directory, 'node_modules/prisma/build/index.js'), 'migrate', 'deploy'], {
    cwd: directory,
    env: { ...env, DATABASE_URL: url, DIRECT_URL: url, DATABASE_URL_UNPOOLED: url, CHECKPOINT_DISABLE: '1' },
    encoding: 'utf8', timeout: 120000,
  });
  const output = ((result.stdout || '') + (result.stderr || '')).replace(/postgres(?:ql)?:\/\/[^\s"']+/g, '<URL_DB_OMITIDA>');
  process.stdout.write(output);
  if (result.error || result.status !== 0) throw new Error('No se completaron las migraciones de la base de pruebas.');
}
if (require.main === module) {
  prepare(process.argv[2]).catch((error) => { console.error(error.message); process.exitCode = 1; });
}
module.exports = { prepare };
