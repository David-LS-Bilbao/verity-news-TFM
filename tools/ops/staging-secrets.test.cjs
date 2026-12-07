'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { prepare } = require('../../deploy/v2/run-with-secrets.cjs');

const files = Object.freeze({
  '/run/secrets/verity_db_url': 'postgresql://verity_v2:fixture@verity-db:5432/verity_v2\n',
  '/run/secrets/mba_db_url': 'postgresql://mba_v2:fixture@mba-db:5432/mba_v2\n',
  '/run/secrets/firebase_private_key': 'fixture-private-key\n',
  '/run/secrets/admin_api_secret': 'fixture-admin-secret\n',
});
const read = file => { if (!(file in files)) throw Error('missing fixture'); return files[file]; };
const base = () => ({ NODE_ENV: 'production', FIREBASE_PROJECT_ID: 'verity-news-staging-768c7',
  FIREBASE_CLIENT_EMAIL: 'fixture@verity-news-staging-768c7.iam.gserviceaccount.com',
  DATABASE_URL_FILE: '/run/secrets/verity_db_url', FIREBASE_PRIVATE_KEY_FILE: '/run/secrets/firebase_private_key',
  ADMIN_API_SECRET_FILE: '/run/secrets/admin_api_secret', VERITY_BACKGROUND_JOBS_ENABLED: 'false',
  VERITY_VECTOR_BOOTSTRAP_ENABLED: 'false', VERITY_PRICING_BOOTSTRAP_ENABLED: 'false', VERITY_AI_ENABLED: 'false' });

test('staging API reads only mounted secrets and disables automatic work', () => {
  const result = prepare('verity-api', base(), read);
  assert.equal(result.script, '/workspace/backend/dist/index.js');
  assert.equal(result.env.DATABASE_URL, files['/run/secrets/verity_db_url'].trim());
  assert.equal(result.env.FIREBASE_PRIVATE_KEY, 'fixture-private-key');
  assert.equal(result.env.ADMIN_API_SECRET, 'fixture-admin-secret');
  assert.equal(result.env.DATABASE_URL_FILE, undefined);
  assert.equal(result.env.FIREBASE_PRIVATE_KEY_FILE, undefined);
});

test('wrong project, database, startup policy or inline secret refuses before a child starts', () => {
  const invalid = [
    { FIREBASE_PROJECT_ID: 'verity-news-485812' },
    { FIREBASE_CLIENT_EMAIL: 'fixture@another.iam.gserviceaccount.com' },
    { VERITY_AI_ENABLED: 'true' },
    { VERITY_BACKGROUND_JOBS_ENABLED: undefined },
    { DATABASE_URL: 'postgresql://verity_v2:fixture@verity-db/verity_v2' },
    { DATABASE_URL_FILE: '/tmp/other' },
    { DIRECT_URL: 'postgresql://verity_v2:fixture@production-db:5432/verity_v2' },
    { DATABASE_URL_UNPOOLED: 'postgresql://verity_v2:fixture@production-db:5432/verity_v2' },
  ];
  for (const patch of invalid) assert.throws(() => prepare('verity-api', { ...base(), ...patch }, read));
  const wrongDb = file => file === '/run/secrets/verity_db_url' ? 'postgresql://verity_v2:fixture@production-db:5432/verity_v2' : read(file);
  assert.throws(() => prepare('verity-api', base(), wrongDb));
});

test('MBA and migration modes use separate destinations with no implicit provider', () => {
  const mba = { ...base(), DATABASE_URL_FILE: '/run/secrets/mba_db_url', MBA_PRICING_BOOTSTRAP_ENABLED: 'false', BIAS_AI_PROVIDER: 'disabled' };
  assert.equal(prepare('mba-api', mba, read).script, '/workspace/media-bias-atlas/backend/dist/index.js');
  assert.deepEqual(prepare('mba-migrate', mba, read).args, ['migrate', 'deploy']);
  assert.deepEqual(prepare('verity-migrate', base(), read).args, ['migrate', 'deploy']);
  assert.throws(() => prepare('mba-api', { ...mba, BIAS_AI_PROVIDER: 'gemini' }, read));
  assert.throws(() => prepare('mba-api', { ...mba, DATABASE_URL_FILE: '/run/secrets/verity_db_url' }, read));
});

test('web needs its private admin secret and no arbitrary command is accepted', () => {
  const web = prepare('verity-web', { NODE_ENV: 'production', ADMIN_API_SECRET_FILE: '/run/secrets/admin_api_secret' }, read);
  assert.equal(web.script, '/workspace/frontend/server.js');
  assert.equal(web.env.ADMIN_API_SECRET, 'fixture-admin-secret');
  assert.throws(() => prepare('verity-web', { NODE_ENV: 'production' }, read));
  assert.throws(() => prepare('shell', base(), read));
  assert.throws(() => prepare('verity-api', { ...base(), NODE_ENV: 'development' }, read));
});
