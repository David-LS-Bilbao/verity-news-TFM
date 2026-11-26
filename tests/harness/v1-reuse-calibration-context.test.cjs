'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createRequire } = require('node:module');
const { test } = require('node:test');
const { AUTHORIZATION_ID, CAP_MICROS_EUR, openBudget } = require('../../tools/test-budget/guard.cjs');
const transportModule = require('../../tools/real-sources/analysis-transport.cjs');
const {
  assertBudget, assertExpectedFingerprint, executeOperations, prepareOperation, trackReservations,
  verifyModel, verifyPublicSources,
} = require('../../tools/v1-reuse/run-calibration-context.cjs');

process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'silent';
const req = createRequire(path.resolve(__dirname, '../../backend/package.json'));
if (!process[Symbol.for('ts-node.register.instance')]) {
  req('ts-node').register({ project: path.resolve(__dirname, '../../backend/tsconfig.json'), files: true });
}
const app = req('./src/infrastructure/external/source-evidence.ts');
const { GeminiClient } = req('./src/infrastructure/external/gemini.client.ts');
const { TokenTaximeter } = req('./src/infrastructure/monitoring/token-taximeter.ts');
const cheerio = req('cheerio');

const PLAN_HASH = 'b'.repeat(64);
const RUN = 'offline-v7-fixture';
const MODEL = 'gemini-2.5-flash';
const KEY = 'test-only-offline';
const WORDS = ('Documento de prueba para la evaluación de fuentes. ' +
  'La directora explicó una mejora del resultado según su propio informe. ').repeat(14).trim();

function makeInput(id) {
  return {
    id,
    title: 'Nota de prueba ' + id,
    currentTitle: 'Nota de prueba ' + id,
    source: 'Publicación de prueba',
    content: WORDS,
    inputRecordSha256: 'c'.repeat(64),
  };
}

function operation(mode, id = '0') {
  const input = makeInput(id);
  return prepareOperation(app, Object.create(GeminiClient.prototype), input, { id, mode }, {
    maxOutputTokens: mode === 'deep' ? 2200 : 1600,
    temperature: 0,
    candidateCount: 1,
    thinkingConfig: { thinkingBudget: 0, includeThoughts: false },
  }, MODEL);
}

function responsePayload(operation, overrides = {}) {
  const [first] = app.buildEvidenceCatalog(operation.evidenceText);
  const deep = operation.task.mode === 'deep'
    ? { deep: { sections: { quoteEvidenceIds: [first.id], unknown: ['Efecto futuro'], risks: ['Alcance limitado'] } } }
    : {};
  return {
    summary: 'Resumen deliberadamente breve para detectar una señal editorial.',
    evidenceProtocol: 'source-spans-v1',
    biasEvidence: [{ evidenceId: first.id, explanation: 'Titular valorativo' }],
    factualityStatus: 'no_determinable',
    ...deep,
    ...overrides,
  };
}

function providerBody(payload) {
  return {
    modelVersion: MODEL,
    usageMetadata: { promptTokenCount: 71, candidatesTokenCount: 11, totalTokenCount: 82 },
    candidates: [{
      finishReason: 'STOP',
      content: { parts: [{ text: typeof payload === 'string' ? payload : JSON.stringify(payload) }] },
    }],
  };
}

function fixture(t, operations, fetchImpl) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'verity-context-calibration-test-'));
  t.after(() => {
    assert.equal(path.dirname(path.resolve(directory)), path.resolve(os.tmpdir()));
    fs.rmSync(directory, { recursive: true, force: true });
  });
  const budget = openBudget({ stateFile: path.join(directory, 'budget.json') });
  budget.initialize();
  const { guardedBudget, ownReservations } = trackReservations(budget, operations, RUN, PLAN_HASH);
  const transport = transportModule.createTransport(
    { runId: RUN, planHash: PLAN_HASH, maxCalls: 7, subcapMicrosEUR: 500000 },
    { budget: guardedBudget, fetch: fetchImpl, now: () => Date.parse('2026-11-21T10:00:00Z') }
  );
  return { budget, transport, ownReservations };
}

function execute(operations, transport, client = new GeminiClient(KEY, new TokenTaximeter())) {
  return executeOperations({
    operations, app, transport, client, verifyFrozen() {}, onReceipt() {}, onAnswer() {},
  });
}

function options(body) {
  return { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': KEY }, body };
}

test('requires the exact offline SHA-256 fingerprint before running', () => {
  assert.doesNotThrow(() => assertExpectedFingerprint(PLAN_HASH, PLAN_HASH));
  assert.throws(() => assertExpectedFingerprint(undefined, PLAN_HASH), /OFFLINE_FINGERPRINT_REQUIRED/);
  assert.throws(() => assertExpectedFingerprint('c'.repeat(64), PLAN_HASH), /OFFLINE_FINGERPRINT_CHANGED/);
});

test('applies the approved individual and cumulative reservation limits to the full seven-task batch', () => {
  const remainingMicrosEUR = 1498988;
  const budget = {
    authorizationId: AUTHORIZATION_ID, capMicrosEUR: CAP_MICROS_EUR,
    reservedMicrosEUR: CAP_MICROS_EUR - remainingMicrosEUR, remainingMicrosEUR,
  };
  const operations = reservationMicrosEUR => Array.from({ length: 7 }, () => ({ prepared: { reservationMicrosEUR } }));
  assert.equal(assertBudget(operations(40000), budget), 280000);
  assert.throws(() => assertBudget(operations(80000), budget), /BATCH_RESERVATION_EXCEEDS_LIMIT/);
  assert.throws(() => assertBudget(operations(40000).slice(1), budget), /BATCH_RESERVATION_EXCEEDS_LIMIT/);
  assert.throws(() => assertBudget(operations(40000), {
    ...budget, remainingMicrosEUR: 279999, reservedMicrosEUR: CAP_MICROS_EUR - 279999,
  }), /BATCH_RESERVATION_EXCEEDS_LIMIT/);
  assert.throws(() => assertBudget(operations(40000), { ...budget, capMicrosEUR: 500000 }), /CANONICAL_BUDGET_REQUIRED/);
});

test('the actual client sends all seven exact frozen bodies despite protocol and editorial flags', async t => {
  const operations = ['standard', 'standard', 'standard', 'standard', 'standard', 'deep', 'deep']
    .map((mode, i) => operation(mode, String(i % 5)));
  let calls = 0;
  const { budget, transport, ownReservations } = fixture(t, operations, async (url, options) => {
    const index = calls++;
    const operation = operations[index];
    assert.equal(url, transportModule.ENDPOINT);
    assert.equal(options.redirect, 'error');
    assert.equal(options.body, operation.prepared.body);
    const overrides = index === 0 ? { biasEvidence: [{ evidenceId: 'foreign', explanation: 'Otro texto' }] } :
      index === 5 ? { deep: { sections: { quoteEvidenceIds: [] } } } : {};
    return Response.json(providerBody(responsePayload(operation, overrides)));
  });
  const result = await execute(operations, transport);
  assert.equal(result.stage, 'completed', JSON.stringify(result.failure));
  assert.equal(result.repairPrevented, 0);
  assert.equal(result.answers.length, 7);
  assert.equal(result.receipts.length, 7);
  assert.equal(calls, 7);
  assert.equal(result.answers[0].protocolCheck.passes, false);
  assert.equal(result.answers[0].protocolCheck.referencesValid, false);
  assert.equal(result.answers[1].protocolCheck.passes, true);
  assert.equal(result.answers[5].protocolCheck.passes, true);
  assert.ok(result.answers[5].editorialSignals.flags.includes('missing-deep-limitations'));
  const last = result.answers[6];
  const [firstSpan] = app.buildEvidenceCatalog(operations[6].evidenceText);
  assert.equal(last.protocolCheck.reconstructionMatchesVisible, true);
  assert.deepEqual(last.analysis.deep.sections.quotes, [firstSpan.text]);
  assert.equal(last.editorialSignals.rubricScore, null);
  assert.equal(last.editorialSignals.semanticReview, 'pending');
  assert.equal(budget.inspect().statusCounts.response_received, 7);
  assert.deepEqual(ownReservations.map(entry => entry.requestHash), result.receipts.map(entry => entry.requestHash));
  assert.ok(ownReservations.every(entry => entry.status === 'response_received'));
  await assert.rejects(budget.dispatch(ownReservations.map(({ status, ...entry }) => entry)[0], async () => {
    assert.fail('replayed dispatch must never call the provider');
  }), /already consumed/);
});

test('refuses a semantically identical body whose serialized bytes differ, before any reservation', async t => {
  const first = operation('standard');
  const operations = [first];
  const { budget, transport } = fixture(t, operations, async () => assert.fail('must not dispatch'));
  const { contents, generationConfig, safetySettings } = JSON.parse(first.prepared.body);
  const client = {
    async analyzeArticle() {
      await fetch(transportModule.ENDPOINT, options(JSON.stringify({ contents, generationConfig, safetySettings })));
    },
  };
  const result = await execute(operations, transport, client);
  assert.equal(result.failure.code, 'WIRE_REQUEST_CHANGED');
  assert.equal(budget.inspect().attempts, 0);
});

test('rejects a hidden second request even when the application swallows the error', async t => {
  const first = operation('standard');
  let calls = 0;
  const { budget, transport } = fixture(t, [first], async () => {
    calls++;
    return Response.json(providerBody(responsePayload(first)));
  });
  const client = {
    async analyzeArticle() {
      await fetch(transportModule.ENDPOINT, options(first.prepared.body));
      try {
        await fetch(transportModule.ENDPOINT, options(first.prepared.body));
      } catch {}
      return { summary: 'Resumen', formatError: false, analysisModeUsed: 'standard' };
    },
  };
  const result = await execute([first], transport, client);
  assert.equal(result.failure.code, 'ADDITIONAL_DISPATCH');
  assert.equal(calls, 1);
  assert.equal(budget.inspect().attempts, 1);
  assert.equal(result.answers.length, 0);
});

test('rejects a budget reservation that does not identify the planned operation', async () => {
  const first = operation('standard');
  const { guardedBudget } = trackReservations({
    dispatch() { assert.fail('must not touch the ledger'); },
  }, [first], RUN, PLAN_HASH);
  await assert.rejects(guardedBudget.dispatch({
    attemptId: 'real-analysis:' + RUN + ':2', planHash: PLAN_HASH,
    requestHash: first.prepared.requestHash, reservationMicrosEUR: first.prepared.reservationMicrosEUR,
  }), /RESERVATION_MISMATCH/);
});

test('a malformed model body stops the batch after a usable receipt, and does not retry or repair', async t => {
  const operations = [operation('standard'), operation('deep')];
  let calls = 0;
  const { budget, transport } = fixture(t, operations, async () => {
    calls++;
    return Response.json(providerBody('unparseable text'));
  });
  const result = await execute(operations, transport);
  assert.equal(result.failure.code, 'MODEL_JSON_FORMAT_UNUSABLE');
  assert.equal(result.receipts[0].formatValid, false);
  assert.equal(result.repairPrevented, 0);
  assert.equal(calls, 1);
  assert.equal(budget.inspect().attempts, 1);
  assert.deepEqual(result.answers, []);
});

test('fails closed on transport errors and does not send later tasks', async t => {
  const operations = [operation('standard'), operation('deep')];
  let calls = 0;
  const { budget, transport } = fixture(t, operations, async () => {
    calls++;
    return new Response('provider error', { status: 429 });
  });
  const result = await execute(operations, transport);
  assert.equal(result.failure.code, 'ANALYSIS_PILOT_PROVIDER_HTTP');
  assert.equal(calls, 1);
  assert.equal(budget.inspect().statusCounts.request_failed, 1);
  assert.equal(result.receipts.length, 0);
});

for (const [label, alter] of [
  ['changed model', body => { body.modelVersion = 'other-model'; }],
  ['thinking', body => {
    body.usageMetadata.thoughtsTokenCount = 1;
    body.usageMetadata.totalTokenCount++;
  }],
  ['invalid token accounting', body => { body.usageMetadata.totalTokenCount++; }],
  ['additional candidates', body => { body.candidates.push(body.candidates[0]); }],
  ['output truncated', body => { body.candidates[0].finishReason = 'MAX_TOKENS'; }],
]) {
  test('stops without a later paid dispatch for the wrong profile: ' + label, async t => {
    const operations = [operation('standard'), operation('deep')];
    let calls = 0;
    const { budget, transport } = fixture(t, operations, async () => {
      calls++;
      const body = providerBody(responsePayload(operations[0]));
      alter(body);
      return Response.json(body);
    });
    const result = await execute(operations, transport);
    assert.equal(result.failure.code, 'PROVIDER_PROFILE_OR_ACCOUNTING_INVALID');
    assert.equal(result.receipts[0].profileValid, false);
    assert.equal(calls, 1);
    assert.equal(budget.inspect().attempts, 1);
  });
}

test('only checks public source identity and retains the frozen body when current HTML differs', async () => {
  const input = { ...makeInput('fixture'), url: 'https://www.eldiario.es/prueba', contentSha256: 'e'.repeat(64) };
  const html = '<h1>' + input.currentTitle + '</h1><article><p>' + WORDS + '</p></article>';
  const fakeFetch = async (url, options) => {
    assert.equal(url, input.url);
    assert.equal(options.method, 'GET');
    assert.equal(options.redirect, 'manual');
    assert.equal(Object.keys(options.headers).sort().join(','), 'Accept,User-Agent');
    return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8' } });
  };
  const { sourceChecks, sourceRequests } = await verifyPublicSources([input], cheerio, fakeFetch);
  assert.equal(sourceRequests, 1);
  assert.equal(sourceChecks[0].titleMatches, true);
  assert.equal(sourceChecks[0].currentBodyMatchesFrozen, false);
  assert.equal(sourceChecks[0].submittedContentSha256, input.contentSha256);
  assert.ok(!Object.hasOwn(sourceChecks[0], 'text'));
});

test('blocks restricted source or altered heading and checks exact model metadata', async () => {
  const input = { ...makeInput('fixture'), url: 'https://www.eldiario.es/prueba' };
  for (const [heading, restricted] of [['Otra noticia', false], [input.currentTitle, true]]) {
    const metadata = restricted ? '<script type="application/ld+json">{"isAccessibleForFree":false}</script>' : '';
    const html = metadata + '<h1>' + heading + '</h1><article><p>' + WORDS + '</p></article>';
    await assert.rejects(verifyPublicSources([input], cheerio, async () =>
      new Response(html, { headers: { 'content-type': 'text/html' } })), /PUBLISHER_RESTRICTED_OR_HEADING_CHANGED/);
  }
  const expected = { name: 'models/' + MODEL, version: '001' };
  const fakeFetch = version => async (url, options) => {
    assert.equal(url, transportModule.ENDPOINT.replace(':generateContent', ''));
    assert.equal(options.redirect, 'error');
    assert.equal(options.headers['x-goog-api-key'], KEY);
    return Response.json({ ...expected, version, supportedGenerationMethods: ['generateContent'] });
  };
  assert.equal((await verifyModel(KEY, expected, fakeFetch('001'))).paidCalls, 0);
  await assert.rejects(verifyModel(KEY, expected, fakeFetch('002')), /PAIRED_MODEL_METADATA_CHANGED/);
});
