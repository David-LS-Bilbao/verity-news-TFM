'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { spawn } = require('node:child_process');
const guard = require('../test-budget/guard.cjs');
const lifetime = require('./lifetime-ai-budget.cjs');

function fixture() {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'verity-lifetime-budget-'));
  const stateFile = path.join(directory, 'state.json');
  const budget = guard.openBudget({ stateFile });
  budget.initialize();
  budget.reserve({ attemptId: 'historical-carry-forward', planHash: 'a'.repeat(64),
    requestHash: 'b'.repeat(64), reservationMicrosEUR: lifetime.CARRY_FORWARD_MICROS_EUR });
  return { budget, stateFile, openBudget: () => guard.openBudget({ stateFile }), cleanup() {
    const absolute = path.resolve(directory);
    if (!absolute.startsWith(path.resolve(os.tmpdir()) + path.sep) ||
        !path.basename(absolute).startsWith('verity-lifetime-budget-')) throw Error('Unsafe fixture cleanup');
    fs.rmSync(absolute, { recursive: true, force: true });
  } };
}

const input = { model: 'gemini-2.5-flash', prompt: 'Noticia de prueba.', maxOutputTokens: 2000 };

function runIsolatedWorker(stateFile, moduleName) {
  const script = `
    const [apiFile, guardFile, stateFile, moduleName] = process.argv.slice(1);
    const api = require(apiFile), guard = require(guardFile);
    const input = moduleName === 'verity'
      ? {model:'gemini-2.5-flash',payload:{contents:[{role:'user',parts:[{text:'fixture'}]}],generationConfig:{maxOutputTokens:8192}},grounding:false,maxOutputTokens:8192}
      : {model:'gemini-2.5-flash',prompt:'fixture',maxOutputTokens:2000};
    const dispatch = moduleName === 'verity' ? api.dispatchVerityFlash : api.dispatchMbaGemini;
    dispatch(input, async () => {process.stdout.write('PROVIDER_CALLED\\n');return 'fixture';},
      {openBudget: () => guard.openBudget({stateFile})})
      .then(() => process.stdout.write('OK\\n'))
      .catch(error => {process.stdout.write((error.code || 'ERROR') + '\\n');process.exitCode=2;});
  `;
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['-e', script, path.join(__dirname, 'lifetime-ai-budget.cjs'),
      path.join(__dirname, '../test-budget/guard.cjs'), stateFile, moduleName],
    { env: process.platform === 'win32' ? { SystemRoot: process.env.SystemRoot || 'C:\\Windows' } : {} });
    let output = '';
    child.stdout.on('data', chunk => { output += chunk.toString(); });
    child.stderr.on('data', chunk => { output += chunk.toString(); });
    child.on('error', reject);
    child.on('close', code => resolve({ code, output }));
  });
}

test('MBA reserves before callback and shares the same 4 EUR lifetime state', async () => {
  const x = fixture();
  try {
    let calls = 0;
    const result = await lifetime.dispatchMbaGemini(input, async () => {
      calls++;
      assert.equal(x.budget.inspect().reservedMicrosEUR, 3446341);
      return 'synthetic-response';
    }, { openBudget: x.openBudget });
    assert.equal(result, 'synthetic-response');
    assert.equal(calls, 1);
    assert.equal(x.budget.inspect().remainingMicrosEUR, 553659);
  } finally { x.cleanup(); }
});

test('failure keeps the reservation; fourth new attempt cannot cross 4 EUR', async () => {
  const x = fixture();
  try {
    let calls = 0;
    await assert.rejects(lifetime.dispatchMbaGemini(input, async () => { calls++; throw Error('synthetic failure'); },
      { openBudget: x.openBudget }), /synthetic failure/);
    await lifetime.dispatchMbaGemini(input, async () => { calls++; }, { openBudget: x.openBudget });
    await lifetime.dispatchMbaGemini(input, async () => { calls++; }, { openBudget: x.openBudget });
    await assert.rejects(lifetime.dispatchMbaGemini(input, async () => { calls++; }, { openBudget: x.openBudget }));
    assert.equal(calls, 3);
    assert.equal(x.budget.inspect().reservedMicrosEUR, 3946341);
  } finally { x.cleanup(); }
});

test('unknown model, oversized prompt and missing historical balance fail before provider', async () => {
  let opened = 0, called = 0;
  const openBudget = () => { opened++; throw Error('must not open'); };
  for (const bad of [{ ...input, model: 'gpt-4o-mini' }, { ...input, prompt: 'x'.repeat(80001) },
    { ...input, maxOutputTokens: 2001 }]) {
    await assert.rejects(lifetime.dispatchMbaGemini(bad, async () => { called++; }, { openBudget }));
  }
  assert.equal(opened, 0); assert.equal(called, 0);
  const x = fixture();
  try {
    assert.throws(() => lifetime.verifiedBudget(() => ({ inspect: () => ({ authorizationId: guard.AUTHORIZATION_ID,
      capMicrosEUR: 4000000, reservedMicrosEUR: 0, remainingMicrosEUR: 4000000 }) })),
      { code: 'AI_BUDGET_UNAVAILABLE' });
  } finally { x.cleanup(); }
});

test('Verity text and grounding attempts reserve separately on the same balance', async () => {
  const x = fixture();
  try {
    let calls = 0;
    const base = { model: 'gemini-2.5-flash', payload: { contents: [{ parts: [{ text: 'Noticia de prueba' }] }],
      generationConfig: { maxOutputTokens: 8192 } }, maxOutputTokens: 8192 };
    await lifetime.dispatchVerityFlash({ ...base, grounding: false }, async () => { calls++; }, { openBudget: x.openBudget });
    await lifetime.dispatchVerityFlash({ ...base, grounding: true }, async () => { calls++; }, { openBudget: x.openBudget });
    assert.equal(calls, 2);
    assert.equal(x.budget.inspect().reservedMicrosEUR, 3646341);
    assert.equal(x.budget.inspect().remainingMicrosEUR, 353659);
    await assert.rejects(lifetime.dispatchVerityFlash({ ...base, model: 'other', grounding: false },
      async () => { calls++; }, { openBudget: x.openBudget }));
    await assert.rejects(lifetime.dispatchVerityFlash({ ...base, payload: 'x'.repeat(100001), grounding: false },
      async () => { calls++; }, { openBudget: x.openBudget }));
    assert.equal(calls, 2);
  } finally { x.cleanup(); }
});

test('separate Verity and MBA workers keep one balance across process restarts and stop before provider', async () => {
  const x = fixture();
  try {
    const first = await runIsolatedWorker(x.stateFile, 'verity');
    assert.equal(first.code, 0, first.output);
    assert.match(first.output, /PROVIDER_CALLED\s+OK/);
    const second = await runIsolatedWorker(x.stateFile, 'mba');
    assert.equal(second.code, 0, second.output);
    assert.equal(x.openBudget().inspect().remainingMicrosEUR, 353659);
    const afterRestart = await runIsolatedWorker(x.stateFile, 'mba');
    assert.equal(afterRestart.code, 0, afterRestart.output);
    assert.equal(x.openBudget().inspect().remainingMicrosEUR, 103659);
    const rejected = await runIsolatedWorker(x.stateFile, 'verity');
    assert.equal(rejected.code, 2);
    assert.match(rejected.output, /AI_BUDGET_UNAVAILABLE/);
    assert.doesNotMatch(rejected.output, /PROVIDER_CALLED/);
    assert.equal(x.openBudget().inspect().remainingMicrosEUR, 103659);
  } finally { x.cleanup(); }
});

test('isolated cutover preserves both ledger files and disables the source before destination use', async () => {
  const source = fixture();
  const destination = fs.mkdtempSync(path.join(os.tmpdir(), 'verity-budget-transfer-'));
  const targetFile = path.join(destination, path.basename(source.stateFile));
  const sha256 = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  try {
    for (const suffix of ['', '.initialized']) {
      fs.copyFileSync(source.stateFile + suffix, targetFile + suffix);
      assert.equal(sha256(source.stateFile + suffix), sha256(targetFile + suffix));
    }
    // The test simulates stopping all source writers before the one-time cutover.
    fs.renameSync(source.stateFile, source.stateFile + '.sealed');
    fs.renameSync(source.stateFile + '.initialized', source.stateFile + '.initialized.sealed');
    assert.throws(() => source.openBudget().inspect());
    const target = lifetime.verifiedBudget(() => guard.openBudget({ stateFile: targetFile }));
    assert.equal(target.inspect().remainingMicrosEUR, 803659);
    const result = await runIsolatedWorker(targetFile, 'verity');
    assert.equal(result.code, 0, result.output);
    assert.equal(target.inspect().remainingMicrosEUR, 603659);
    assert.throws(() => source.openBudget().inspect());
  } finally {
    source.cleanup();
    const absolute = path.resolve(destination);
    if (!absolute.startsWith(path.resolve(os.tmpdir()) + path.sep) ||
        !path.basename(absolute).startsWith('verity-budget-transfer-')) throw Error('Unsafe fixture cleanup');
    fs.rmSync(absolute, { recursive: true, force: true });
  }
});
