'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const os = require('node:os');
const { check } = require('../../deploy/v2/preflight.cjs');
const digest = 'a'.repeat(64), secret = key => path.join(os.tmpdir(), `verity-v2-${key.toLowerCase()}`);
const base = () => ({
  VERITY_V2_PGVECTOR_IMAGE: `pgvector/pgvector:pg16@sha256:${digest}`,
  VERITY_V2_POSTGRES_IMAGE: `postgres:16-alpine@sha256:${digest}`,
  VERITY_V2_VERITY_API_IMAGE: `example.invalid/verity-api@sha256:${digest}`,
  VERITY_V2_MBA_API_IMAGE: `example.invalid/mba-api@sha256:${digest}`,
  VERITY_V2_VERITY_WEB_IMAGE: `example.invalid/verity-web@sha256:${digest}`,
  VERITY_V2_PUBLIC_ORIGIN: 'https://staging.example.test',
  VERITY_V2_PUBLIC_API_URL: 'https://api.staging.example.test',
  VERITY_V2_FIREBASE_CLIENT_EMAIL: 'fixture@verity-news-staging-768c7.iam.gserviceaccount.com',
  VERITY_V2_UI_PORT: '18081', VERITY_V2_API_PORT: '18082',
  ...Object.fromEntries(['VERITY_V2_DB_PASSWORD_FILE', 'VERITY_V2_MBA_DB_PASSWORD_FILE', 'VERITY_V2_DB_URL_FILE', 'VERITY_V2_MBA_DB_URL_FILE', 'VERITY_V2_FIREBASE_PRIVATE_KEY_FILE', 'VERITY_V2_ADMIN_API_SECRET_FILE'].map(key => [key, secret(key)])),
});
const inspect = file => ({ regular: true, symbolic: false, real: file, mode: 0o600 });

test('preflight permits only reviewed structure and never reads file contents', () => {
  const result = check(base(), inspect);
  assert.deepEqual(result, { status: 'ready_for_review', images: 5, privateFiles: 6, loopbackPorts: 2, deploymentApproved: false });
});
test('floating images, production host and unsafe ports refuse the package', () => {
  for (const patch of [
    { VERITY_V2_VERITY_WEB_IMAGE: 'example.invalid/verity-web:latest' },
    { VERITY_V2_PUBLIC_ORIGIN: 'https://verity.davlos.es' },
    { VERITY_V2_PUBLIC_API_URL: 'http://api.staging.example.test' },
    { VERITY_V2_UI_PORT: '3001', VERITY_V2_API_PORT: '3001' },
    { VERITY_V2_UI_PORT: '80' },
    { VERITY_V2_FIREBASE_CLIENT_EMAIL: 'fixture@verity-news-485812.iam.gserviceaccount.com' },
  ]) assert.throws(() => check({ ...base(), ...patch }, inspect));
});
test('missing, linked or repository-local secret files refuse before Compose', () => {
  assert.throws(() => check({ ...base(), VERITY_V2_DB_URL_FILE: path.join(__dirname, 'private.env') }, inspect));
  assert.throws(() => check(base(), () => { throw Error('private path'); }));
  assert.throws(() => check(base(), file => ({ ...inspect(file), symbolic: true })));
  if (process.platform !== 'win32') assert.throws(() => check(base(), file => ({ ...inspect(file), mode: 0o644 })));
});
