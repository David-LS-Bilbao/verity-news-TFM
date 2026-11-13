'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ci = require('../../tools/ci/checks.cjs');

test('CI defaults to an inspectable plan and does not run a module', () => {
 const output = []; assert.equal(ci.main([], line => output.push(line)), 0);
 const plan = JSON.parse(output[0]); assert.equal(plan.runtime.node, '24.11.0'); assert.equal(plan.runtime.npm, '11.6.1');
 assert.equal(plan.networkProviders, false); assert.equal(plan.databaseServices, false);
 assert.deepEqual(plan.modules.map(module => module.id), ['root', 'verity-backend', 'verity-frontend', 'mba-backend', 'mba-frontend']);
});

test('all four application packages require unit, type and build checks', () => {
 for (const name of ['verity-backend', 'verity-frontend', 'mba-backend', 'mba-frontend']) {
  const checks = Object.keys(ci.MODULES[name].checks);
  for (const check of ['unit', 'types', 'build']) assert.ok(checks.includes(check));
 }
 assert.ok(ci.MODULES['verity-backend'].checks.coverage);
 assert.ok(ci.MODULES['mba-backend'].checks.coverage);
 for (const name of ['verity-frontend', 'mba-frontend']) assert.ok(ci.MODULES[name].checks.lint);
});

test('unknown commands, path traversal and provider or mutation requests are refused before spawning', () => {
 const spawned = [];
 for (const [module, check] of [['../backend', 'unit'], ['root', 'eval:embeddings:apply'], ['root', 'db:migrate'],
  ['verity-backend', 'seed'], ['verity-frontend', 'start'], ['mba-backend', 'dev'], ['__proto__', 'unit'], ['root', 'toString']]) {
  assert.throws(() => ci.run(module, check, (...args) => spawned.push(args)));
 }
 assert.equal(spawned.length, 0);
 for (const argv of [['run'], ['run', 'root', 'unit', '--anything'], ['apply'], ['plan', 'extra']]) assert.throws(() => ci.main(argv));
});

test('unit tests use installed local Vitest, including MBA frontend without npm test script', () => {
 for (const name of ['verity-backend', 'verity-frontend', 'mba-backend', 'mba-frontend']) {
  const definition = ci.MODULES[name].checks.unit;
  assert.equal(definition.length, 1); assert.equal(definition[0].dependency, 'vitest');
  assert.equal(definition[0].args[0], 'run'); assert.equal(definition[0].args.includes('--coverage'), false);
 }
 const mba = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../media-bias-atlas/frontend/package.json'), 'utf8'));
 assert.equal(mba.scripts.test, undefined);
});

test('coverage keeps package thresholds and never auto-installs or excludes files', () => {
 for (const name of ['verity-backend', 'mba-backend']) {
  const check = ci.MODULES[name].checks.coverage;
  assert.equal(check.length, 1); assert.equal(check[0].dependency, 'vitest');
  assert.ok(check[0].args.includes('--coverage'));
  assert.equal(check[0].args.some(arg => /threshold|exclude|ignore|passWithNoTests|install/.test(arg)), false);
 }
 const verity = fs.readFileSync(path.resolve(__dirname, '../../backend/vitest.config.ts'), 'utf8');
 const mba = fs.readFileSync(path.resolve(__dirname, '../../media-bias-atlas/backend/vitest.config.ts'), 'utf8');
 assert.match(verity, /branches:\s*80/); assert.match(mba, /lines:\s*80/);
});

test('planned build operations only generate clients, clear dist and compile', () => {
 for (const name of ['verity-backend', 'mba-backend']) {
  const steps = ci.MODULES[name].checks.build;
  assert.deepEqual(steps.map(step => [step.bin, ...step.args]), [['prisma', 'generate'], ['rimraf', 'dist'], ['tsc']]);
  assert.deepEqual(ci.MODULES[name].checks.generate.map(step => [step.bin, ...step.args]), [['prisma', 'generate']]);
 }
 const text = JSON.stringify(ci.plan());
 for (const forbidden of ['migrate', 'seed', 'generateContent', 'eval:embeddings:apply', 'prisma db']) {
  assert.equal(JSON.stringify(ci.plan().modules).includes(forbidden), false);
 }
 assert.ok(text.includes('No real AI evaluation'));
});

test('child environment removes secrets, Node injection and inherited production endpoints', () => {
 const env = ci.environment('build', { PATH: 'safe', SystemRoot: 'system', NODE_OPTIONS: '--require malware',
  GEMINI_API_KEY: 'private', GOOGLE_APPLICATION_CREDENTIALS: 'private-file', DATABASE_URL: 'postgresql://production.invalid',
  SENTRY_AUTH_TOKEN: 'private', NEXT_PUBLIC_FIREBASE_API_KEY: 'real-key', NPM_CONFIG_REGISTRY: 'untrusted' });
 assert.equal(env.PATH, 'safe'); assert.equal(env.SystemRoot, 'system');
 for (const value of ['private', 'private-file', 'postgresql://production.invalid', 'real-key', 'untrusted', '--require malware']) assert.equal(Object.values(env).includes(value), false);
 assert.equal(env.NODE_OPTIONS, undefined); assert.equal(env.GOOGLE_APPLICATION_CREDENTIALS, undefined);
 assert.equal(env.GEMINI_API_KEY, ''); assert.equal(env.SENTRY_AUTH_TOKEN, '');
 assert.match(env.DATABASE_URL, /127\.0\.0\.1:1/); assert.equal(env.NODE_ENV, 'production');
 assert.equal(ci.environment('unit').NODE_ENV, 'test');
});

test('runner executes fixed harness arguments without a shell and preserves failure', () => {
 const calls = [];
 assert.equal(ci.run('root', 'unit', (executable, args, options) => { calls.push({ executable, args, options }); return { status: 9 }; }), 9);
 assert.equal(calls.length, 1); assert.equal(calls[0].executable, process.execPath);
 assert.equal(calls[0].options.shell, false); assert.equal(calls[0].args[0], '--test');
 assert.ok(calls[0].args.slice(1).every(arg => arg.endsWith('.test.cjs')));
 assert.throws(() => ci.run('root', 'unit', () => ({ status: null, signal: 'SIGTERM' })));
});

test('workflow pins official actions and has no privileged trigger, secrets or softened checks', () => {
 const workflow = fs.readFileSync(path.resolve(__dirname, '../../.github/workflows/verity-ecosystem.yml'), 'utf8');
 assert.match(workflow, /actions\/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1/);
 assert.match(workflow, /actions\/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1/);
 assert.match(workflow, /contents: read/); assert.match(workflow, /persist-credentials: false/);
 assert.match(workflow, /run '\$\{\{ matrix\.module \}\}' coverage/);
 for (const forbidden of ['pull_request_target', 'secrets.', 'continue-on-error', 'permissions: write', 'npm install @vitest', 'services:', 'workflow_dispatch']) assert.equal(workflow.includes(forbidden), false);
 assert.ok(workflow.includes('npm ci'));
});

test('unit URL fixture matches API contract tests while builds keep an unreachable API target',()=>{
 assert.equal(ci.environment('unit').NEXT_PUBLIC_API_URL,'http://localhost:3000');
 assert.equal(ci.environment('build').NEXT_PUBLIC_API_URL,'http://127.0.0.1:1');
});

test('browser check uses only the isolated smoke config and production-like inert environment',()=>{
 const steps=ci.MODULES['verity-frontend'].checks.browser;
 assert.deepEqual(steps.map(step=>[step.dependency,...step.args]),[['@playwright/test','test','--config=playwright.quality.config.ts']]);
 assert.equal(ci.environment('browser').NODE_ENV,'production');assert.equal(ci.environment('browser').NEXT_PUBLIC_API_URL,'http://127.0.0.1:1');
 const workflow=fs.readFileSync(path.resolve(__dirname,'../../.github/workflows/verity-ecosystem.yml'),'utf8');assert.ok(workflow.includes('run verity-frontend browser'));
});
