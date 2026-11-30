// Fixed, inspectable CI commands. Default invocation prints the plan and never spawns a process.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const ROOT = path.resolve(__dirname, '../..');
const RUNTIME = Object.freeze({ node: '24.11.0', npm: '11.6.1' });
const bin = (dependency, name, ...args) => Object.freeze({ dependency, bin: name, args: Object.freeze(args) });
const MODULES = Object.freeze({
 root: Object.freeze({ directory: '.', checks: Object.freeze({ unit: Object.freeze([Object.freeze({ harness: true })]) }) }),
 'verity-backend': Object.freeze({ directory: 'backend', checks: Object.freeze({
  generate: Object.freeze([bin('prisma', 'prisma', 'generate')]),
  unit: Object.freeze([bin('vitest', 'vitest', 'run', '--maxWorkers=2')]),
  types: Object.freeze([bin('typescript', 'tsc', '--noEmit')]),
  build: Object.freeze([bin('prisma', 'prisma', 'generate'), bin('rimraf', 'rimraf', 'dist'), bin('typescript', 'tsc')]),
  coverage: Object.freeze([bin('vitest', 'vitest', 'run', '--coverage', '--maxWorkers=2')]),
 }) }),
 'verity-frontend': Object.freeze({ directory: 'frontend', checks: Object.freeze({
  browser: Object.freeze([bin('@playwright/test', 'playwright', 'test', '--config=playwright.quality.config.ts')]),
  unit: Object.freeze([bin('vitest', 'vitest', 'run', '--maxWorkers=2')]),
  types: Object.freeze([bin('typescript', 'tsc', '--noEmit')]),
  build: Object.freeze([bin('next', 'next', 'build')]),
  lint: Object.freeze([bin('eslint', 'eslint', '.')]),
 }) }),
 'mba-backend': Object.freeze({ directory: 'media-bias-atlas/backend', checks: Object.freeze({
  generate: Object.freeze([bin('prisma', 'prisma', 'generate')]),
  unit: Object.freeze([bin('vitest', 'vitest', 'run')]),
  types: Object.freeze([bin('typescript', 'tsc', '--noEmit')]),
  build: Object.freeze([bin('prisma', 'prisma', 'generate'), bin('rimraf', 'rimraf', 'dist'), bin('typescript', 'tsc')]),
  coverage: Object.freeze([bin('vitest', 'vitest', 'run', '--coverage')]),
 }) }),
 'mba-frontend': Object.freeze({ directory: 'media-bias-atlas/frontend', checks: Object.freeze({
  unit: Object.freeze([bin('vitest', 'vitest', 'run', '--maxWorkers=2')]),
  types: Object.freeze([bin('typescript', 'tsc', '--noEmit')]),
  build: Object.freeze([bin('next', 'next', 'build')]),
  lint: Object.freeze([bin('eslint', 'eslint', '.')]),
 }) }),
});
function select(moduleName, checkName) {
 if (!Object.hasOwn(MODULES, moduleName) || !Object.hasOwn(MODULES[moduleName].checks, checkName)) throw Error('Unknown CI module or check');
 return MODULES[moduleName];
}
function plan() {
 return { version: 'verity-ecosystem-ci/v1', runtime: RUNTIME, networkProviders: false, databaseServices: false,
  modules: Object.entries(MODULES).map(([id, value]) => ({ id, directory: value.directory,
   checks: Object.entries(value.checks).map(([check, steps]) => ({ check, steps })) })),
  limitations: ['Basic checks do not run database integration; tools/ci/integration.cjs handles that separate workflow job. Real Firebase and the reader browser chain remain outside these checks.',
   'No real AI evaluation, production credentials, seed or migration is permitted.',
   'Coverage thresholds come unchanged from each package configuration; failures block the job.'] };
}
function binPath(directory, step) {
 const dependencyRoot = path.resolve(directory, 'node_modules', step.dependency);
 const manifest = JSON.parse(fs.readFileSync(path.join(dependencyRoot, 'package.json'), 'utf8'));
 const entry = typeof manifest.bin === 'string' ? manifest.bin : manifest.bin?.[step.bin];
 if (typeof entry !== 'string') throw Error('Required local CI binary is unavailable');
 const resolved = path.resolve(dependencyRoot, entry);
 if (!resolved.startsWith(dependencyRoot + path.sep) || !fs.statSync(resolved).isFile()) throw Error('Invalid local CI binary');
 return resolved;
}
function commands(moduleName, checkName) {
 const selected = select(moduleName, checkName);
 const cwd = path.resolve(ROOT, selected.directory);
 if (cwd !== ROOT && !cwd.startsWith(ROOT + path.sep)) throw Error('Invalid CI directory');
 return selected.checks[checkName].map((step) => {
  if (step.harness) return { executable: process.execPath, cwd,
   args: ['--test', ...['tests/harness', 'tools/ops'].flatMap(directory =>
    fs.readdirSync(path.join(ROOT, directory)).filter(name => name.endsWith('.test.cjs')).sort()
     .map(name => path.join(ROOT, directory, name)))] };
  if (step.dependency === 'rimraf' && (step.args.length !== 1 || path.resolve(cwd, step.args[0]) !== path.join(cwd, 'dist'))) throw Error('Unsafe build output target');
  if (checkName === 'coverage') {
   // Never allow Vitest to offer an implicit plugin installation, including on a developer machine.
   const plugin = JSON.parse(fs.readFileSync(require.resolve('@vitest/coverage-v8/package.json', { paths: [cwd] }), 'utf8'));
   const runner = JSON.parse(fs.readFileSync(path.join(cwd, 'node_modules/vitest/package.json'), 'utf8'));
   if (plugin.version.split('.')[0] !== runner.version.split('.')[0]) throw Error('Coverage plugin must match the local Vitest major version');
  }
  return { executable: process.execPath, cwd, args: [binPath(cwd, step), ...step.args] };
 });
}
function environment(checkName, inherited = process.env) {
 const safe = {};
 const allowed = /^(PATH|PATHEXT|SYSTEMROOT|WINDIR|COMSPEC|TEMP|TMP|HOME|USERPROFILE|HOMEDRIVE|HOMEPATH|APPDATA|LOCALAPPDATA|LANG|LC_ALL|NUMBER_OF_PROCESSORS|PROCESSOR_ARCHITECTURE)$/i;
 for (const [name, value] of Object.entries(inherited)) if (allowed.test(name) && typeof value === 'string') safe[name] = value;
 return { ...safe, CI: 'true', NODE_ENV: ['build', 'browser'].includes(checkName) ? 'production' : 'test', NEXT_TELEMETRY_DISABLED: '1',
  DOTENV_CONFIG_PATH: path.join(ROOT, 'tmp/ci-env-does-not-exist'),
  VERITY_AI_ENABLED: 'false', VERITY_BACKGROUND_JOBS_ENABLED: 'false', VERITY_VECTOR_BOOTSTRAP_ENABLED: 'false',
  VERITY_PRICING_BOOTSTRAP_ENABLED: 'false', MBA_PRICING_BOOTSTRAP_ENABLED: 'false',
  DATABASE_URL: 'postgresql://unit_only:unit_only@127.0.0.1:1/ci_unit_test?connect_timeout=1',
  DIRECT_URL: 'postgresql://unit_only:unit_only@127.0.0.1:1/ci_unit_test?connect_timeout=1',
  GEMINI_API_KEY: '', GOOGLE_API_KEY: '', JINA_API_KEY: '', SENTRY_AUTH_TOKEN: '', SENTRY_DSN: '', NEXT_PUBLIC_SENTRY_DSN: '',
  NEXT_PUBLIC_FIREBASE_API_KEY: 'ci-placeholder-not-a-real-api-key', NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: 'ci.invalid',
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: 'ci-placeholder', NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: 'ci-placeholder.invalid',
  NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: '000000000000', NEXT_PUBLIC_FIREBASE_APP_ID: '1:000000000000:web:ci-placeholder',
  NEXT_PUBLIC_API_URL: ['build', 'browser'].includes(checkName) ? 'http://127.0.0.1:1' : 'http://localhost:3000', NEXT_PUBLIC_MBA_API_URL: 'http://127.0.0.1:1' };
}
function run(moduleName, checkName, spawn = spawnSync) {
 const entries = commands(moduleName, checkName); // Resolve every binary before any mutation such as build cleanup.
 for (const entry of entries) {
  const result = spawn(entry.executable, entry.args, { cwd: entry.cwd, env: environment(checkName), shell: false, stdio: 'inherit' });
  if (result.error || result.signal || !Number.isInteger(result.status)) throw Error('CI process could not complete');
  if (result.status !== 0) return result.status;
 }
 return 0;
}
function main(argv, write = console.log) {
 if (!argv.length || (argv.length === 1 && argv[0] === 'plan')) { write(JSON.stringify(plan(), null, 2)); return 0; }
 if (argv.length !== 3 || argv[0] !== 'run') throw Error('Use plan, or run <module> <check> from the fixed allowlist');
 return run(argv[1], argv[2]);
}
if (require.main === module) {
 try { process.exitCode = main(process.argv.slice(2)); }
 catch { console.error('CI check refused or could not start. Inspect the fixed plan and installed local tools; no dependencies were downloaded.'); process.exitCode = 1; }
}
module.exports = { RUNTIME, MODULES, plan, select, commands, environment, run, main };
