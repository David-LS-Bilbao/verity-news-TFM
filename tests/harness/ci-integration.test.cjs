'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');
const integration = require('../../tools/ci/integration.cjs');
function fake(options = {}) {
 const calls = [];
 return { calls, acquireLock: () => () => {}, ownership: { create: () => {}, remove: () => {} }, inherited: { PATH: process.env.PATH, GEMINI_API_KEY: 'private-value', NODE_OPTIONS: '--require=bad',
  DATABASE_URL: 'postgresql://production.invalid/db', DOCKER_HOST: 'tcp://remote.invalid:2375' },
  assertFreePort: async () => { if (options.portBusy) throw Error('busy'); },
  execute: async (exe, args, config) => {
   calls.push({ exe, args, config });
   if (args.includes('inspect')) return options.endpoint || 'unix:///var/run/docker.sock';
   if (args[0] === 'info') return options.os || 'linux';
   if (args.includes('ls')) return options.existing === args[0] ? 'existing-resource' : '';
   if (options.fail && options.fail(args)) throw Error('injected failure');
   return '';
  } };
}
test('default integration command prints its plan without invoking Docker', async () => {
 const output = [], deps = fake(); deps.write = value => output.push(JSON.parse(value));
 assert.equal(await integration.main([], deps), 0);
 assert.equal(deps.calls.length, 0); assert.deepEqual(output[0].modules, ['verity', 'mba']);
});
test('unknown modules and extra arguments are rejected before subprocess access', async () => {
 const deps = fake();
 for (const argv of [['run','../backend'],['run','__proto__'],['run','verity','extra'],['apply'],['run']])
  await assert.rejects(integration.main(argv, deps));
 assert.equal(deps.calls.length, 0);
});
test('integration uses fixed guarded targets and removes inherited credentials and executable injection', () => {
 for (const module of ['verity','mba']) {
  const env = integration.integrationEnvironment(module, fake().inherited);
  assert.equal(env[integration.target(module).variable], integration.target(module).url);
  assert.equal(env.DATABASE_URL, integration.target(module).url); assert.equal(env.INTEGRATION_DATABASE_DISPOSABLE,'1');
  for (const key of ['NODE_OPTIONS','DOCKER_HOST','GOOGLE_APPLICATION_CREDENTIALS','FIREBASE_PRIVATE_KEY']) assert.equal(env[key],undefined);
  assert.equal(env.GEMINI_API_KEY,''); assert.equal(env.OPENAI_API_KEY,''); assert.equal(env.BIAS_AI_PROVIDER,'disabled');
  assert.equal(JSON.stringify(env).includes('private-value'), false);
 }
});
test('local Docker sockets accepted; TCP, SSH and arbitrary remote strings refused', () => {
 for(const endpoint of ['unix:///var/run/docker.sock','npipe:////./pipe/dockerDesktopLinuxEngine']) assert.equal(integration.localEndpoint(endpoint),true);
 for(const endpoint of ['tcp://127.0.0.1:2375','ssh://host','https://host','unix://remote/socket','npipe:////remote-host/pipe/docker_engine','']) assert.equal(integration.localEndpoint(endpoint),false);
});
test('remote Docker and non-Linux containers fail before resource mutation', async () => {
 for(const options of [{endpoint:'ssh://remote'},{os:'windows'}]) {
  const deps=fake(options);await assert.rejects(integration.run('verity',deps));
  assert.equal(deps.calls.some(c=>c.args.includes('up')||c.args.includes('down')),false);
 }
});
test('existing project containers, networks or volumes are neither reused nor removed', async () => {
 for(const existing of ['container','network','volume']) {
  const deps=fake({existing});await assert.rejects(integration.run('verity',deps));
  assert.equal(deps.calls.some(c=>c.args.includes('up')||c.args.includes('down')),false);
 }
});
test('occupied database port prevents startup and cleanup of unrelated resources', async () => {
 const deps=fake({portBusy:true});await assert.rejects(integration.run('mba',deps));
 assert.equal(deps.calls.some(c=>c.args.includes('up')||c.args.includes('down')),false);
});
test('each module generates, starts only its DB, migrates, tests, smokes retention, and removes its own project', async () => {
 for(const module of ['verity','mba']) {
  const deps=fake();const result=await integration.run(module,deps);
  assert.deepEqual(result,{module,status:'passed',cleanup:'completed'});
  const calls=deps.calls;
  const start=calls.findIndex(c=>c.args.includes('up'));
  const migrate=calls.findIndex(c=>c.args.some(a=>a.endsWith('prepare-databases.cjs')));
  const suite=calls.findIndex(c=>c.args.includes('--config=vitest.integration.config.ts'));
  const retention=calls.findIndex(c=>c.args.some(a=>a.endsWith('retention-disposable.cjs')));
  assert.ok(start>=0 && start<migrate && migrate<retention && retention<suite && suite<calls.length-1);
  assert.equal(calls[start].args.at(-1),integration.target(module).service);
  assert.equal(calls[start].args[calls[start].args.indexOf('-p')+1],'verity-ci-integration-'+module);
  assert.ok(calls.at(-1).args.includes('down'));assert.equal(calls.at(-1).config.signal,undefined);
  for(const call of calls) assert.equal(call.config.env.DATABASE_URL,integration.target(module).url);
 }
});
test('partial startup, migration, suite and retention failures all trigger owned-project cleanup', async () => {
 for(const fail of [a=>a.includes('up'),a=>a.some(x=>x.endsWith('prepare-databases.cjs')),
  a=>a.includes('--config=vitest.integration.config.ts'),a=>a.some(x=>x.endsWith('retention-disposable.cjs'))]) {
  const deps=fake({fail});await assert.rejects(integration.run('verity',deps));
  assert.ok(deps.calls.at(-1).args.includes('down'));
 }
});
test('cleanup failure fails the gate even after tests pass', async () => {
 const deps=fake({fail:a=>a.includes('down')});await assert.rejects(integration.run('mba',deps));
});
test('cancellation does not pass an aborted signal to cleanup', async () => {
 const controller=new AbortController();controller.abort();const deps=fake();deps.signal=controller.signal;
 await integration.run('mba',deps);
 assert.equal(deps.calls[0].config.signal,controller.signal);assert.equal(deps.calls.at(-1).config.signal,undefined);
});
test('real free-port guard refuses an occupied loopback port', async () => {
 const server=net.createServer();await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try { await assert.rejects(integration.assertFreePort(server.address().port)); }
 finally { await new Promise(resolve=>server.close(resolve)); }
});

test('subprocess cancellation waits for actual exit before rejecting', async () => {
 const controller = new AbortController();
 const execution = integration.execute(process.execPath, ['-e', 'setInterval(()=>{},1000)'],
  { env: process.env, signal: controller.signal, capture: true, timeout: 5000 });
 const completion = assert.rejects(execution);
 setTimeout(() => controller.abort(), 100);
 await completion;
});
test('missing binary and timeout fail without leaving the executor pending', async () => {
 await assert.rejects(integration.execute('verity-nonexistent-binary',[],{env:process.env,capture:true,timeout:1000}));
 await assert.rejects(integration.execute(process.execPath,['-e','setInterval(()=>{},1000)'],{env:process.env,capture:true,timeout:100}));
});

test('exclusive local lock prevents two invocations from sharing a project', () => {
 const release=integration.acquireLock('verity');
 try { assert.throws(()=>integration.acquireLock('verity')); }
 finally { release(); }
 const again=integration.acquireLock('verity');again();
});
test('ownership marker is created only after preflight and retained if cleanup fails', async () => {
 for(const cleanupFails of [false,true]) {
  const events=[],deps=fake({fail:a=>cleanupFails&&a.includes('down')});
  deps.ownership={create:()=>events.push('owned'),remove:()=>events.push('removed')};
  if(cleanupFails)await assert.rejects(integration.run('mba',deps));else await integration.run('mba',deps);
  assert.deepEqual(events,cleanupFails?['owned']:['owned','removed']);
 }
 const deps=fake({existing:'network'});deps.ownership={create:()=>assert.fail('must not claim existing project')};
 await assert.rejects(integration.run('mba',deps));
});
