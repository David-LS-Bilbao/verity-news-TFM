// Explicit real reader chain, restricted to a new disposable MBA database.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const db = require('./integration.cjs');
const { commands } = require('./checks.cjs');
const ROOT = path.resolve(__dirname, '../..');
const PROJECT = 'verity-ci-reader';
const COMPOSE = path.join(ROOT, 'tests/harness/compose.integration.yml');
const OUTPUT = path.join(ROOT, 'tmp/ci-reader');
function plan() {
 return { version: 'verity-reader-ci/v1', project: PROJECT, ports: [55433, 3142, 3144],
  steps: ['local Docker and unused project/ports', 'generate MBA client and build frontend',
   'new MBA database and guarded migrations', 'synthetic seed and snapshot', 'real MBA server',
   'five real browser flows', 'identical full snapshots and zero provider attempts', 'stop server and compose down'],
  exclusions: ['real Firebase', 'real AI', 'production data', 'deployment'] };
}
// Require the entire application schema, including the feed audit added in package D.
const REQUIRED_TABLES = [
 'ai_model_pricing', 'ai_operation_runs', 'ai_prompt_versions', 'article_bias_analysis',
 'articles', 'countries', 'mba_feed_operations', 'outlets', 'rss_feeds',
];
function verifyEvidence(before, after, network, browser) {
 if (!before || !after || before.version !== 'mba-reader-snapshot/v1' ||
     !Array.isArray(before.tables) || before.tables.length !== REQUIRED_TABLES.length ||
     REQUIRED_TABLES.some(name => !before.tables.some(table => table?.name === name)))
  throw Error('Reader snapshot does not match the MBA application schema');
 if (JSON.stringify(before) !== JSON.stringify(after)) throw Error('Reader database changed');
 if (network?.providersDisabled !== true || ['outboundFetchAttempts','outboundHttpAttempts','outboundHttpsAttempts'].some(key => network[key] !== 0))
  throw Error('Unexpected outbound provider attempt');
 if (browser?.stats?.expected !== 5 || browser.stats.unexpected !== 0 || browser.stats.flaky !== 0 || browser.stats.skipped !== 0 ||
     (Array.isArray(browser.errors) && browser.errors.length)) throw Error('Five successful reader browser flows required');
 return { status: 'passed', databaseUnchanged: true, snapshotSha256: before.sha256, tables: before.tables,
  network, browserTests: 5, apiResponsesMocked: false, realMba: true, realDisposableDatabase: true, realFirebaseValidated: false };
}
function startServer(env) {
 const child = spawn(process.execPath, [path.join(ROOT, 'tests/harness/mba-reader-server.cjs')],
  { cwd: ROOT, env, shell: false, stdio: ['pipe','inherit','inherit'] });
 let closed = false;
 const completion = new Promise((resolve, reject) => {
  let failed = false;
  child.once('error', () => { failed = true; });
  child.once('close', (code, signal) => { closed = true; if (failed || code !== 0 || signal) reject(Error('Reader server failed')); else resolve(); });
 });
 // The parent observes failures when ready/stop is awaited; prevent an unhandled rejection during browser work.
 completion.catch(() => {});
 return {
  exited: () => closed,
  async stop() {
   if (!closed && child.stdin.writable) child.stdin.end('stop\n');
   const timer = setTimeout(() => { if (!closed) child.kill('SIGTERM'); }, 10000);
   const force = setTimeout(() => { if (!closed) child.kill('SIGKILL'); }, 15000);
   timer.unref(); force.unref();
   try { await completion; } finally { clearTimeout(timer); clearTimeout(force); }
  },
 };
}
async function waitReady(server, signal, fetcher = fetch) {
 const deadline = Date.now() + 45000;
 while (Date.now() < deadline) {
  if (signal?.aborted || server.exited()) throw Error('Reader startup cancelled or failed');
  try {
   const response = await fetcher('http://127.0.0.1:3142/health', { signal: AbortSignal.timeout(1000) });
   if (response.ok && (await response.json()).status === 'ok') return;
  } catch { /* Retry only readiness, never a provider operation. */ }
  await new Promise(resolve => setTimeout(resolve, 200));
 }
 throw Error('Reader readiness timed out');
}
async function run(dependencies = {}) {
 const release = (dependencies.acquireLock || db.acquireLock)('mba');
 try { return await runOwned(dependencies); } finally { release(); }
}
async function runOwned(dependencies) {
 const env = { ...db.integrationEnvironment('mba', dependencies.inherited || process.env), NODE_ENV: 'production',
  NEXT_PUBLIC_API_URL: 'http://127.0.0.1:1', NEXT_PUBLIC_MBA_API_URL: 'http://127.0.0.1:1',
  PLAYWRIGHT_JSON_OUTPUT_FILE: path.join(OUTPUT, 'browser.json') };
 const execute = dependencies.execute || db.execute;
 const command = (executable, args, options = {}) => execute(executable, args, { env, signal: dependencies.signal, ...options });
 const node = (file, args = [], options = {}) => command(process.execPath, [path.join(ROOT, file), ...args], options);
 const json = async (file, args) => JSON.parse(await node(file, args, { capture: true }));
 const compose = ['compose','-p',PROJECT,'-f',COMPOSE];
 if (!db.localEndpoint(await command('docker',['context','inspect','--format','{{.Endpoints.docker.Host}}'],{capture:true}))) throw Error('Remote Docker forbidden');
 if (await command('docker',['info','--format','{{.OSType}}'],{capture:true}) !== 'linux') throw Error('Linux containers required');
 await command('docker',['compose','version'],{capture:true});
 for (const resource of ['container','network','volume']) {
  if (await command('docker',[resource,'ls',...(resource==='container'?['-a']:[]),'--filter','label=com.docker.compose.project='+PROJECT,'--format','{{.ID}}'],{capture:true}))
   throw Error('Reader project exists; refusing to reuse or remove it');
 }
 for (const port of [55433,3142,3144]) await (dependencies.assertFreePort || db.assertFreePort)(port);
 for (const [module,check] of [['mba-backend','generate'],['verity-frontend','build']]) {
  for (const entry of commands(module,check)) await command(entry.executable,entry.args,{cwd:entry.cwd,timeout:600000});
 }
 const marker = path.join(ROOT,'tmp',PROJECT+'.owned');
 const io = dependencies.io || {
  claim() {
   fs.mkdirSync(OUTPUT,{recursive:true});
   // Never certify a stale Playwright result from an earlier local run.
   if(fs.existsSync(env.PLAYWRIGHT_JSON_OUTPUT_FILE))fs.unlinkSync(env.PLAYWRIGHT_JSON_OUTPUT_FILE);
   fs.writeFileSync(marker,PROJECT,{flag:'wx'});
  },
  release() { fs.unlinkSync(marker); },
  readBrowser() { return JSON.parse(fs.readFileSync(env.PLAYWRIGHT_JSON_OUTPUT_FILE,'utf8')); },
  writeResult(result) { fs.writeFileSync(path.join(OUTPUT,'result.json'),JSON.stringify(result,null,2)+'\n'); },
 };
 io.claim();
 let server, result;
 try {
  await command('docker',[...compose,'up','-d','--wait','--wait-timeout','90','mba-test-db']);
  await node('tests/harness/prepare-databases.cjs',['mba']);
  const seed = await json('tests/harness/mba-reader-fixture.cjs',['seed']);
  server = (dependencies.startServer || startServer)(env);
  await (dependencies.waitReady || waitReady)(server,dependencies.signal);
  const before = await json('tests/harness/mba-reader-fixture.cjs',['snapshot']);
  if (JSON.stringify(seed)!==JSON.stringify(before)) throw Error('MBA startup changed fixture data');
  await node('frontend/node_modules/@playwright/test/cli.js',['test','--config=playwright.media-atlas.integration.config.ts','--reporter=list,json'],
   {cwd:path.join(ROOT,'frontend'),timeout:600000});
  const after = await json('tests/harness/mba-reader-fixture.cjs',['snapshot']);
  const network = await (dependencies.network || (async () => {
   const response = await fetch('http://127.0.0.1:3142/__harness/network',{signal:AbortSignal.timeout(3000)});
   if(!response.ok)throw Error('Missing reader network evidence');return response.json();
  }))();
  result = verifyEvidence(before,after,network,io.readBrowser());
 } finally {
  // Always attempt DB cleanup even when server shutdown itself fails.
  try { if(server)await server.stop(); }
  finally { await command('docker',[...compose,'down','--timeout','10'],{signal:undefined,timeout:60000});io.release(); }
 }
 result.cleanup='completed';io.writeResult(result);return result;
}
async function main(argv, dependencies = {}) {
 const write = dependencies.write || console.log;
 if (!argv.length || (argv.length===1 && argv[0]==='plan')) {write(JSON.stringify(plan(),null,2));return 0;}
 if(argv.length!==1 || argv[0]!=='run')throw Error('Use plan or run');
 write(JSON.stringify(await run(dependencies)));return 0;
}
if(require.main===module){
 const controller=new AbortController();for(const event of ['SIGINT','SIGTERM'])process.once(event,()=>controller.abort());
 main(process.argv.slice(2),{signal:controller.signal}).then(code=>{process.exitCode=code;})
 .catch(()=>{console.error('Reader integration failed or was refused. Only a new guarded disposable MBA database is supported.');process.exitCode=1;});
}
module.exports={PROJECT,plan,verifyEvidence,startServer,waitReady,run,main};
