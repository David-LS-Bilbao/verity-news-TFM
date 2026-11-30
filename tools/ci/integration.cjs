// Disposable database integration only. No arguments prints the plan without Docker access.
'use strict';
const path = require('node:path');
const net = require('node:net');
const fs = require('node:fs');
const os = require('node:os');
const { randomUUID } = require('node:crypto');
const { spawn } = require('node:child_process');
const { environment, commands } = require('./checks.cjs');
const { requireIntegrationDatabase } = require('../../tests/harness/database-guard.cjs');
const ROOT = path.resolve(__dirname, '../..');
const COMPOSE = path.join(ROOT, 'tests/harness/compose.integration.yml');
const TARGETS = Object.freeze({
 verity: Object.freeze({ directory: 'backend', service: 'verity-test-db', port: 55432,
  variable: 'VERITY_TEST_DATABASE_URL', url: 'postgresql://verity_integration:integration_only@127.0.0.1:55432/verity_news_integration_test?schema=public' }),
 mba: Object.freeze({ directory: 'media-bias-atlas/backend', service: 'mba-test-db', port: 55433,
  variable: 'MBA_TEST_DATABASE_URL', url: 'postgresql://mba_integration:integration_only@127.0.0.1:55433/media_bias_atlas_integration_test?schema=public' }),
});
function target(module) {
 if (!Object.hasOwn(TARGETS, module)) throw Error('Choose verity or mba');
 return TARGETS[module];
}
function plan() { return { version: 'verity-db-integration/v1', modules: Object.keys(TARGETS),
 projectPrefix: 'verity-ci-integration-', database: 'new local tmpfs containers only',
 steps: ['verify local Docker, unused project and port', 'generate local Prisma client', 'compose up selected database',
  'verify database identity and migrate deploy',
  'build backend and smoke retention CLI with disposable PostgreSQL backup/restore',
  'run isolated integration suite', 'compose down in finally'],
 exclusions: ['real providers', 'real Firebase', 'real data', 'reader browser E2E', 'deployment'] }; }
function integrationEnvironment(module, inherited = process.env) {
 const t = target(module);
 const platform = {};
 for (const key of ['ProgramData', 'ProgramFiles', 'ProgramFiles(x86)']) {
  if (typeof inherited[key] === 'string') platform[key] = inherited[key];
 }
 const env = { ...environment('unit', inherited), ...platform, INTEGRATION_DATABASE_DISPOSABLE: '1', [t.variable]: t.url,
  DATABASE_URL: t.url, DIRECT_URL: t.url, DATABASE_URL_UNPOOLED: t.url,
  BIAS_AI_PROVIDER: 'disabled', BIAS_AI_API_KEY: '', BIAS_AI_BASE_URL: '', OPENAI_API_KEY: '', CHECKPOINT_DISABLE: '1' };
 requireIntegrationDatabase({ module, env });
 return env;
}
function localEndpoint(endpoint) {
 // Docker context endpoints are not printed: some contexts contain private hostnames.
 return /^(unix:\/\/\/|npipe:\/\/\/\/\.\/pipe\/)/.test(endpoint.trim());
}
function assertFreePort(port) {
 return new Promise((resolve, reject) => {
  const server = net.createServer();
  server.once('error', () => reject(Error('Disposable database port is already in use')));
  server.listen(port, '127.0.0.1', () => server.close(error => error ? reject(error) : resolve()));
 });
}
function execute(executable, args, options = {}) {
 return new Promise((resolve, reject) => {
  const child = spawn(executable, args, { cwd: options.cwd || ROOT, env: options.env,
   shell: false, stdio: options.capture ? ['ignore', 'pipe', 'pipe'] : 'inherit', signal: options.signal });
  let output = '', processError = false, timedOut = false, forceTimer;
  if (options.capture) {
   child.stdout.on('data', chunk => { output = (output + chunk).slice(-65536); });
   child.stderr.on('data', () => {}); // Do not forward untrusted Docker context errors.
  }
  const terminate = () => {
   child.kill('SIGTERM');
   forceTimer = setTimeout(() => child.kill('SIGKILL'), 5000);
   forceTimer.unref();
  };
  const timer = setTimeout(() => { timedOut = true; terminate(); }, options.timeout || 180000);
  child.once('error', () => {
   processError = true;
   // AbortError may arrive before close. Never let cleanup race a still-running compose up.
   if (child.pid) terminate();
  });
  child.once('close', (code, signal) => {
   clearTimeout(timer); clearTimeout(forceTimer);
   if (processError || timedOut || code !== 0 || signal) reject(Error('Integration subprocess failed'));
   else resolve(output.trim());
  });
 });
}
function acquireLock(module) {
 target(module);
 const lock = path.join(os.tmpdir(), 'verity-ci-integration-' + module + '.lock');
 fs.mkdirSync(lock); // Atomic across checkouts using the same OS account. A stale lock fails closed.
 return () => fs.rmdirSync(lock);
}
async function run(module, dependencies = {}) {
 target(module);
 const release = (dependencies.acquireLock || acquireLock)(module);
 try { return await runOwned(module, dependencies); }
 finally { release(); }
}
async function runOwned(module, dependencies = {}) {
 const t = target(module); // Reject unknown modules before any dependency or process access.
 const env = integrationEnvironment(module, dependencies.inherited || process.env);
 const exec = dependencies.execute || execute;
 const free = dependencies.assertFreePort || assertFreePort;
 const project = 'verity-ci-integration-' + module;
 const compose = ['compose', '-p', project, '-f', COMPOSE];
 const command = (exe, args, extra = {}) => exec(exe, args, { env, signal: dependencies.signal, ...extra });
 const endpoint = await command('docker', ['context', 'inspect', '--format', '{{.Endpoints.docker.Host}}'], { capture: true });
 if (!localEndpoint(endpoint)) throw Error('Remote Docker is forbidden');
 const os = await command('docker', ['info', '--format', '{{.OSType}}'], { capture: true });
 if (os !== 'linux') throw Error('Linux containers required');
 await command('docker', ['compose', 'version'], { capture: true });
 for (const resource of ['container', 'network', 'volume']) {
  const existing = await command('docker', [resource, 'ls', ...(resource === 'container' ? ['-a'] : []),
   '--filter', 'label=com.docker.compose.project=' + project, '--format', '{{.ID}}'], { capture: true });
  if (existing) throw Error('Disposable project already exists; refusing to reuse or remove it');
 }
 await free(t.port);
 const moduleName = module === 'verity' ? 'verity-backend' : 'mba-backend';
 for (const entry of commands(moduleName, 'generate')) await command(entry.executable, entry.args, { cwd: entry.cwd });
 // Set ownership before up: a failed up may still have created a network or container.
 const marker = path.join(ROOT, 'tmp', project + '.owned');
 const retentionToken = randomUUID();
 const ownership = dependencies.ownership || {
  create: () => { fs.mkdirSync(path.dirname(marker), { recursive: true }); fs.writeFileSync(marker, project + '\n' + retentionToken, { flag: 'wx' }); },
  remove: () => fs.unlinkSync(marker),
 };
 ownership.create();
 let started = false;
 try {
  started = true;
  await command('docker', [...compose, 'up', '-d', '--wait', '--wait-timeout', '90', t.service]);
  await command(process.execPath, [path.join(ROOT, 'tests/harness/prepare-databases.cjs'), module]);
  for (const entry of commands(moduleName, 'build')) await command(entry.executable, entry.args, { cwd: entry.cwd });
  await command(process.execPath, [path.join(ROOT, 'tools/ops/retention-disposable.cjs'), module],
   { timeout: 180000, env: { ...env, RETENTION_DISPOSABLE_TOKEN: retentionToken } });
  const cwd = path.join(ROOT, t.directory);
  await command(process.execPath, [path.join(cwd, 'node_modules/vitest/vitest.mjs'), 'run', '--config=vitest.integration.config.ts'],
   { cwd, timeout: 600000 });
 } finally {
  if (started) {
   await command('docker', [...compose, 'down', '--timeout', '10'], { signal: undefined, timeout: 60000 });
   ownership.remove();
  }
 }
 return { module, status: 'passed', cleanup: 'completed' };
}
async function main(argv, dependencies = {}) {
 const write = dependencies.write || console.log;
 if (!argv.length || (argv.length === 1 && argv[0] === 'plan')) { write(JSON.stringify(plan(), null, 2)); return 0; }
 if (argv.length !== 2 || argv[0] !== 'run') throw Error('Use plan or run verity|mba');
 write(JSON.stringify(await run(argv[1], dependencies)));
 return 0;
}
if (require.main === module) {
 const controller = new AbortController();
 for (const event of ['SIGINT', 'SIGTERM']) process.once(event, () => controller.abort());
 main(process.argv.slice(2), { signal: controller.signal }).then(code => { process.exitCode = code; })
  .catch(() => { console.error('Disposable integration failed or was refused. No real-data or provider fallback.'); process.exitCode = 1; });
}
module.exports = { TARGETS, target, plan, integrationEnvironment, localEndpoint, assertFreePort, acquireLock, execute, run, main };
