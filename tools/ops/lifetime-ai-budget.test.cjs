'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const guard = require('../test-budget/guard.cjs');
const lifetime = require('./lifetime-ai-budget.cjs');

function fixture() {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'verity-lifetime-budget-'));
  const stateFile = path.join(directory, 'state.json');
  const budget = guard.openBudget({ stateFile });
  budget.initialize();
  budget.reserve({ attemptId: 'historical-carry-forward', planHash: 'a'.repeat(64),
    requestHash: 'b'.repeat(64), reservationMicrosEUR: lifetime.CARRY_FORWARD_MICROS_EUR });
  return { budget, openBudget: () => guard.openBudget({ stateFile }), cleanup() {
    const absolute = path.resolve(directory);
    if (!absolute.startsWith(path.resolve(os.tmpdir()) + path.sep) ||
        !path.basename(absolute).startsWith('verity-lifetime-budget-')) throw Error('Unsafe fixture cleanup');
    fs.rmSync(absolute, { recursive: true, force: true });
  } };
}

const input = { model: 'gemini-2.5-flash', prompt: 'Noticia de prueba.', maxOutputTokens: 2000 };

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
