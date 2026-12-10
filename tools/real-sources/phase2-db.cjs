'use strict';
// Replays metadata from a bounded real-RSS probe through both application use cases.
// New tmpfs DBs only. No Firebase, Jina, Gemini or inherited provider credentials.
const fs = require('node:fs');
const path = require('node:path');
const ci = require('../ci/integration.cjs');
const ROOT = path.resolve(__dirname, '../..');
const PROJECT = 'verity-v2-rss-phase2';
const COMPOSE = ['compose', '-f', path.join(ROOT, 'tests/harness/compose.integration.yml'), '-p', PROJECT];
const MARKER = path.join(ROOT, 'tmp', PROJECT + '.owned');

function plan() {
  return {
    version: 'verity-v2-real-rss-db-replay/v1', mode: 'explicit-run-only',
    project: PROJECT, ports: [55432, 55433],
    source: 'one previously captured, bounded real-RSS catalog report',
    writes: 'new local tmpfs Verity/MBA databases only',
    steps: ['validate report and local Docker', 'acquire both DB locks', 'generate Prisma clients',
      'create two disposable DBs', 'guard database identity and migrate',
      'replay sampled real RSS metadata through Verity and MBA use cases twice', 'remove owned DB resources'],
    providers: 'disabled', paidAiCalls: 0, externalRssCalls: 0,
    excludes: ['V1', 'production', 'Firebase', 'Jina', 'AI analysis', 'full article body extraction'],
  };
}
function planLive() {
  return { ...plan(), version: 'verity-v2-real-rss-db-live/v1',
    source: 'Verity production RSS adapter and MBA SafeFeedReader, one live pass of all 168 configured feed references',
    steps: ['validate report and local Docker', 'acquire both DB locks', 'generate Prisma clients',
      'create two disposable DBs', 'guard database identity and migrate',
      'ingest the 11 Verity categories through the actual RSS adapter once',
      'sync 85 MBA feeds through the actual safe reader once', 'remove owned DB resources'],
    externalRssCalls: '168 feed attempts, redirects may add HTTP requests' };
}

function reportFile(raw) {
  if (typeof raw !== 'string' || !raw) throw Error('A catalog report path is required');
  const file = path.resolve(raw);
  if (!file.startsWith(path.join(ROOT, 'tmp/real-sources') + path.sep) || !path.basename(file).startsWith('catalog-phase2-')) throw Error('Invalid catalog report location');
  if (fs.statSync(file).size > 2_000_000) throw Error('Catalog report exceeds 2 MB');
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  const uniqueUrls = data.counts?.uniqueUrls ?? 154;
  // 154 is the archived inventory; 153 shares Europa Press Nacional across two topics.
  if (data.version !== 'verity-v2-rss-catalog-probe/v1' || data.counts?.verityEntries !== 83 || data.counts?.mbaEntries !== 85 || ![153, 154].includes(uniqueUrls) || data.results?.length !== uniqueUrls || data.paidAiCalls !== 0 || data.databaseWrites !== 0) throw Error('Catalog report does not match the reviewed phase 2 inventory');
  return file;
}

function parseResult(output, module) {
  const line = output.split(/\r?\n/).reverse().find(item => item.trim().startsWith('{'));
  if (!line) throw Error(module + ' did not provide a result');
  const result = JSON.parse(line);
  if (result.module !== module || result.status !== 'passed' || result.paidAiCalls !== 0) throw Error(module + ' did not pass');
  return result;
}

async function run(raw, signal, mode = 'replay') {
  if (!['replay','live'].includes(mode)) throw Error('Phase 2 mode refused');
  const file = reportFile(raw);
  const env = { verity: ci.integrationEnvironment('verity'), mba: ci.integrationEnvironment('mba') };
  const exec = (command, args, options = {}) => ci.execute(command, args, { cwd: ROOT, env: env.verity, capture: true, timeout: 180000, signal, ...options });
  const release = [];
  let owned = false, stage = 'locks', cleanupFailed = false, failedStage = null;
  let verity, mba;
  try {
    release.push(ci.acquireLock('verity'));
    release.push(ci.acquireLock('mba'));
    stage = 'preflight';
    if (!ci.localEndpoint(await exec('docker', ['context', 'inspect', '--format', '{{.Endpoints.docker.Host}}']))) throw Error('Docker must be local');
    if (await exec('docker', ['info', '--format', '{{.OSType}}']) !== 'linux') throw Error('Linux containers required');
    await exec('docker', ['compose', 'version']);
    for (const resource of ['container', 'network', 'volume']) {
      const args = [resource, 'ls', ...(resource === 'container' ? ['-a'] : []), '--filter', 'label=com.docker.compose.project=' + PROJECT, '--format', '{{.ID}}'];
      if (await exec('docker', args)) throw Error('Existing phase 2 resources must not be reused');
    }
    for (const port of [55432, 55433]) await ci.assertFreePort(port);
    if (fs.existsSync(MARKER)) throw Error('Existing ownership marker');
    stage = 'generate';
    for (const module of ['verity', 'mba']) {
      const directory = path.join(ROOT, module === 'verity' ? 'backend' : 'media-bias-atlas/backend');
      await exec(process.execPath, [path.join(directory, 'node_modules/prisma/build/index.js'), 'generate'], { cwd: directory, env: env[module], timeout: 120000 });
    }
    stage = 'create-databases';
    fs.mkdirSync(path.dirname(MARKER), { recursive: true });
    fs.writeFileSync(MARKER, PROJECT, { flag: 'wx' });
    owned = true;
    await exec('docker', [...COMPOSE, 'up', '-d', '--wait', '--wait-timeout', '90', 'verity-test-db', 'mba-test-db']);
    for (const module of ['verity', 'mba']) {
      await exec(process.execPath, [path.join(ROOT, 'tests/harness/prepare-databases.cjs'), module], { env: env[module], timeout: 120000 });
    }
    stage = mode === 'live' ? 'verity-live' : 'verity-replay';
    const verityScript = mode === 'live' ? 'scripts/phase2-verity-live-db.ts' : 'scripts/phase2-verity-db.ts';
    verity = parseResult(await exec(process.execPath, ['-r', 'ts-node/register', verityScript, ...(mode === 'live' ? [] : [file])], { cwd: path.join(ROOT, 'backend'), env: env.verity, timeout: 180000 }), 'verity');
    stage = mode === 'live' ? 'mba-live' : 'mba-replay';
    mba = parseResult(await exec(process.execPath, [path.join(ROOT, 'media-bias-atlas/backend/node_modules/tsx/dist/cli.mjs'), 'scripts/phase2-mba-db.ts', file, ...(mode === 'live' ? ['live'] : [])], { cwd: path.join(ROOT, 'media-bias-atlas/backend'), env: env.mba, timeout: 180000 }), 'mba');
  } catch {
    failedStage = stage;
  } finally {
    if (owned) {
      try { await ci.execute('docker', [...COMPOSE, 'down', '--timeout', '10'], { cwd: ROOT, env: env.verity, capture: true, timeout: 60000 }); fs.unlinkSync(MARKER); }
      catch { cleanupFailed = true; }
    }
    for (const unlock of release.reverse()) try { unlock(); } catch { cleanupFailed = true; }
  }
  const result = { version: mode === 'live' ? planLive().version : plan().version, status: cleanupFailed || failedStage ? 'failed' : 'passed', failedStage,
    cleanup: cleanupFailed ? 'failed' : 'completed', sourceReport: path.relative(ROOT, file),
    verity, mba, paidAiCalls: 0, externalRssCalls: mode === 'live' ? null : 0,
    externalRssFeedAttempts: mode === 'live' ? 168 : 0 };
  const out = path.join(ROOT, 'tmp/real-sources/phase2-db-' + new Date().toISOString().replace(/[:.]/g, '-') + '.json');
  fs.writeFileSync(out, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
  return { ...result, report: path.relative(ROOT, out) };
}

async function main(args) {
  if (args.length === 0 || args.length === 1 && args[0] === 'plan') { console.log(JSON.stringify(plan(), null, 2)); return 0; }
  if (args.length === 1 && args[0] === 'plan-live') { console.log(JSON.stringify(planLive(), null, 2)); return 0; }
  if (args.length !== 2 || !['run','run-live'].includes(args[0])) throw Error('Use plan, plan-live, run <catalog-report> or run-live <catalog-report>');
  const controller = new AbortController();
  for (const event of ['SIGINT', 'SIGTERM']) process.once(event, () => controller.abort());
  const result = await run(args[1], controller.signal, args[0] === 'run-live' ? 'live' : 'replay');
  console.log(JSON.stringify(result));
  return result.status === 'passed' ? 0 : 1;
}
if (require.main === module) main(process.argv.slice(2)).then(code => { process.exitCode = code; }).catch(() => {
  console.error('Phase 2 DB replay refused; no private data logged.'); process.exitCode = 1;
});
module.exports = { plan, planLive, reportFile, parseResult, run, main };
