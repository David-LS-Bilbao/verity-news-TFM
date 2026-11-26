'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { createRequire } = require('node:module');
const transportModule = require('../real-sources/analysis-transport.cjs');
const { safeUsage } = require('../real-sources/pilot.cjs');
const { AUTHORIZATION_ID, CAP_MICROS_EUR, openBudget } = require('../test-budget/guard.cjs');
const { allowed, reader, inspect, LIMITS: ACCESS_LIMITS } = require('./check-access.cjs');
const { sanitizeAnalysis } = require('./snapshot.cjs');
const {
  accepted, assertCompletedBaseline, budgetPreflight, buildRequest, canonical,
  checkStructuredResponse, requestGate,
} = require('./run-calibration-structured.cjs');

const ROOT = path.resolve(__dirname, '../..');
const CURRENT = 'tmp/v1-reuse/v1-news-snapshot-20261115-v1/current-access-v1';
const BASELINE = 'current-editorial-structured-20261121-v6';
const RUN = 'current-editorial-context-20261121-v7';
const OUT = path.join(ROOT, CURRENT, RUN);
const PROMPT_VERSION = '1.3.1';
const REPAIR_VERSION = '1.1.0';
const EVIDENCE_PROTOCOL = 'source-spans-v1';
const CATALOG_VERSION = 'sentence-clause-v2';
const CALLS = 7;
const CAP = 500000;
const MODEL_URL = transportModule.ENDPOINT.replace(/:generateContent$/, '');
const SOURCE_LIMITS = Object.freeze({ ...ACCESS_LIMITS, cases: 5, requests: 10, concurrency: 1 });
const INPUT_QUALITY = 'unknown';
const TEXT_SOURCE = 'direct_html_probe';
const OUTPUT_TOKENS = { standard: 1600, deep: 2200 };
const DATA_FILES = Object.freeze({
  proposal: CURRENT + '/prepared-pilot-v1/proposal.json',
  approval: CURRENT + '/prepared-pilot-v1/provisional-acceptance.json',
  inputs: CURRENT + '/prepared-pilot-v1/calibration-inputs.json',
  references: CURRENT + '/calibration-current-review.json',
  protocol: 'docs/specs/verity-ecosystem/hito4-calibration-v131.md',
});
const BASELINE_HASHES = Object.freeze({
  'started.json': '51c9ce1c834c7684c2a62f25332d45f5871ec622cb8966051ccbc436ac4cdf74',
  'report.json': '2604e8dfd33cf71615d4e133d2004090b6ac9c3c4020337dde23f912d82b54c1',
  'archive-manifest.json': 'a8e7725af9faceb914ed723a7bcd387f2457fe07e788e5ba57a5205331737aa6',
  'technical-checks.json': '1eb99f7defed2f18c7cb75302403468dfd35084ae1a9f2fb0361aa61d24eff65',
  'editorial-assistant-review.json': '542f46139ee864558c2c174e26bf78012d1dcbdac46354f4646c36822b14aebb',
});
const VARIANT_FILES = [
  'backend/src/infrastructure/external/gemini.client.ts',
  'backend/src/infrastructure/external/prompts/analysis.prompt.ts',
  'backend/src/infrastructure/external/source-evidence.ts',
];
const HARNESS_FILES = [
  'tools/test-budget/guard.cjs',
  'tools/v1-reuse/run-calibration-context.cjs',
];

const hash = value => createHash('sha256').update(value).digest('hex');
const readFile = file => fs.readFileSync(path.join(ROOT, file));
const same = (a, b) => canonical(a) === canonical(b);
const json = value => JSON.stringify(value, null, 2) + '\n';
const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const indexed = (kind, index) => kind + '-' + String(index + 1).padStart(2, '0') + '.json';

class CalibrationError extends Error {
  constructor(code) {
    super(code);
    this.name = 'CalibrationError';
  }
}
function requireCondition(condition, code) {
  if (!condition) throw new CalibrationError(code);
}
function failureCode(error) {
  if (error instanceof CalibrationError) return error.message;
  if (['Additional dispatch forbidden', 'Prepared request changed'].includes(error?.message)) {
    return error.message === 'Additional dispatch forbidden' ? 'ADDITIONAL_DISPATCH' : 'REQUEST_CHANGED';
  }
  return typeof error?.code === 'string' && /^ANALYSIS_PILOT_[A-Z_]+$/.test(error.code)
    ? error.code
    : 'LOCAL_OR_PROVIDER_ERROR';
}

function readBaseline() {
  const prefix = CURRENT + '/' + BASELINE + '/';
  const data = {};
  const hashes = {};
  for (const [name, expected] of Object.entries(BASELINE_HASHES)) {
    const file = prefix + name;
    const bytes = readFile(file);
    requireCondition(hash(bytes) === expected, 'PAIRED_BASELINE_CHANGED');
    hashes[file] = expected;
    data[name] = JSON.parse(bytes);
  }
  const plan = data['started.json'];
  const result = data['report.json'];
  const manifest = data['archive-manifest.json'];
  assertCompletedBaseline(plan, result);
  requireCondition(
    plan.runId === BASELINE && result.protocolAllPassed === true &&
    result.answers.every(answer => answer.analysis?.formatError === false) &&
    result.receipts.every(receipt => receipt.usage?.known === true && receipt.finishReason === 'STOP') &&
    same(plan.sourceHashes, manifest.sourceHashes) && manifest.requestArchive.length === CALLS,
    'PAIRED_BASELINE_INVALID'
  );
  const requestProfiles = manifest.requestArchive.map((entry, index) => {
    const name = indexed('request', index);
    requireCondition(entry.file === name, 'PAIRED_BASELINE_INVALID');
    const file = prefix + name;
    const bytes = readFile(file);
    requireCondition(hash(bytes) === entry.sha256, 'PAIRED_BASELINE_CHANGED');
    hashes[file] = entry.sha256;
    const archive = JSON.parse(bytes);
    requireCondition(
      same(archive.task, plan.tasks[index]) && archive.endpoint === transportModule.ENDPOINT &&
      archive.semanticRequestSha256 === result.receipts[index].semanticRequestSha256,
      'PAIRED_BASELINE_INVALID'
    );
    return archive.body.generationConfig;
  });
  return { plan, result, hashes, requestProfiles };
}

function loadRuntime(sourceBytes) {
  const clientSource = sourceBytes[VARIANT_FILES[0]].toString('utf8');
  requireCondition(
    clientSource.includes("const ANALYSIS_PROMPT_VERSION = '" + PROMPT_VERSION + "';") &&
    clientSource.includes("const JSON_REPAIR_PROMPT_VERSION = '" + REPAIR_VERSION + "';"),
    'RECIPE_VERSION_MISMATCH'
  );
  process.env.NODE_ENV = 'test';
  process.env.LOG_LEVEL = 'silent';
  delete process.env.SENTRY_DSN;
  delete process.env.NEXT_PUBLIC_SENTRY_DSN;

  const req = createRequire(path.join(ROOT, 'backend/package.json'));
  if (!process[Symbol.for('ts-node.register.instance')]) {
    req('ts-node').register({ project: path.join(ROOT, 'backend/tsconfig.json'), files: true });
  }
  const evidence = req('./src/infrastructure/external/source-evidence.ts');
  requireCondition(
    evidence.SOURCE_EVIDENCE_PROTOCOL === EVIDENCE_PROTOCOL &&
    evidence.SOURCE_EVIDENCE_CATALOG_VERSION === CATALOG_VERSION,
    'CATALOG_VERSION_MISMATCH'
  );
  return {
    ...evidence,
    ...req('./src/infrastructure/external/gemini.client.ts'),
    ...req('./src/infrastructure/monitoring/token-taximeter.ts'),
    cheerio: req('cheerio'),
    runtime: {
      node: process.version,
      geminiSdk: req('@google/generative-ai/package.json').version,
      tsNode: req('ts-node/package.json').version,
    },
  };
}

function prepareOperation(app, proto, input, task, pairedProfile, modelVersion) {
  const baseRequest = buildRequest(proto, input, task.mode);
  const { generationConfig, safetySettings, contents } = JSON.parse(baseRequest.body);
  requireCondition(
    same(generationConfig, pairedProfile) && generationConfig.maxOutputTokens === OUTPUT_TOKENS[task.mode],
    'PAIRED_GENERATION_PROFILE_CHANGED'
  );
  // The pinned SDK inserts generationConfig and safetySettings before contents. Match its actual wire bytes.
  const { headers: _headers, ...prepared } = transportModule.prepare(transportModule.ENDPOINT, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': 'offline-plan-placeholder' },
    body: JSON.stringify({ generationConfig, safetySettings, contents }),
  });
  const evidenceText = proto.buildArticleEvidenceText(
    proto.sanitizeInput(input.title),
    proto.selectContentForAnalysis(proto.sanitizeInput(input.content))
  );
  const catalog = app.buildEvidenceCatalog(evidenceText);
  const catalogSuffix = '\nSOURCE_EVIDENCE_CATALOG=' + JSON.stringify(catalog.map(({ id, text }) => ({ id, text })));
  requireCondition(
    catalog.length > 0 && new Set(catalog.map(span => span.id)).size === catalog.length &&
    catalog.every(span => span.text === evidenceText.slice(span.start, span.end)) &&
    contents.length === 1 && contents[0].parts.length === 1 && contents[0].parts[0].text.endsWith(catalogSuffix),
    'PREPARED_CATALOG_MISMATCH'
  );
  return {
    task, input, prepared, evidenceText, modelVersion,
    catalogSha256: hash(JSON.stringify(catalog)),
    catalogEntries: catalog.length,
    semanticRequestSha256: hash(canonical(JSON.parse(prepared.body))),
  };
}

function assertBudget(operations, budget) {
  requireCondition(
    budget.authorizationId === AUTHORIZATION_ID && budget.capMicrosEUR === CAP_MICROS_EUR &&
    Number.isSafeInteger(budget.remainingMicrosEUR) && budget.remainingMicrosEUR >= 0 &&
    budget.remainingMicrosEUR + budget.reservedMicrosEUR === CAP_MICROS_EUR,
    'CANONICAL_BUDGET_REQUIRED'
  );
  try {
    return budgetPreflight(operations.map(operation => operation.prepared), budget, CAP);
  } catch {
    throw new CalibrationError('BATCH_RESERVATION_EXCEEDS_LIMIT');
  }
}

function prepareCalibration(budget) {
  const baseline = readBaseline();
  const data = Object.fromEntries(Object.entries(DATA_FILES).map(([key, file]) => [key, readFile(file)]));
  const proposal = JSON.parse(data.proposal);
  const approval = JSON.parse(data.approval);
  const inputs = JSON.parse(data.inputs);
  const tasks = accepted(proposal, approval, data.proposal, data.references, inputs);
  requireCondition(
    baseline.plan.proposalSha256 === hash(data.proposal) &&
    baseline.plan.approvalSha256 === hash(data.approval) &&
    baseline.plan.inputFileSha256 === hash(data.inputs) &&
    baseline.plan.referencesSha256 === hash(data.references) &&
    baseline.plan.rubricSha256 === approval.rubricSha256 && same(baseline.plan.tasks, tasks),
    'ACCEPTED_PAIRING_CHANGED'
  );
  const byId = new Map(inputs.cases.map(input => [input.id, input]));
  requireCondition(
    byId.size === SOURCE_LIMITS.cases && inputs.cases.every(input => input.title === input.currentTitle),
    'FROZEN_INPUT_IDENTITY_CHANGED'
  );
  for (const input of inputs.cases) allowed(input.url);

  const sourceBytes = Object.fromEntries(
    [...Object.keys(baseline.plan.sourceHashes), ...HARNESS_FILES].map(file => [file, readFile(file)])
  );
  const sourceHashes = Object.fromEntries(Object.entries(sourceBytes).map(([file, bytes]) => [file, hash(bytes)]));
  for (const [file, expected] of Object.entries(baseline.plan.sourceHashes)) {
    requireCondition(VARIANT_FILES.includes(file) || sourceHashes[file] === expected, 'PAIRED_DEPENDENCY_CHANGED');
  }
  const codeChanges = Object.fromEntries(VARIANT_FILES.map(file => [
    file, { before: baseline.plan.sourceHashes[file], after: sourceHashes[file] },
  ]));
  const dataHashes = {
    ...baseline.hashes,
    ...Object.fromEntries(Object.entries(DATA_FILES).map(([key, file]) => [file, hash(data[key])])),
  };

  const app = loadRuntime(sourceBytes);
  requireCondition(app.runtime.geminiSdk === '0.24.1' && app.runtime.tsNode === '10.9.2', 'PAIRED_SDK_CHANGED');
  const proto = Object.create(app.GeminiClient.prototype);
  const operations = tasks.map((task, i) =>
    prepareOperation(app, proto, byId.get(task.id), task, baseline.requestProfiles[i], baseline.result.receipts[i].modelVersion)
  );
  const estimatedBatchReservationMicrosEUR = assertBudget(operations, budget);
  const recipe = {
    version: 'verity-current-calibration-run/v3',
    runId: RUN,
    targetedOnly: false,
    fullCalibration: true,
    earlierCandidateRunId: BASELINE,
    priorReservationCountedAgainstNewRunCap: 0,
    priorRunsStillCountTowardCampaign: true,
    remainingRoundCapMicrosEUR: CAP,
    pairedBaselineRunId: BASELINE,
    pairedBaselinePlanHash: baseline.plan.planHash,
    previousRecipeRunId: BASELINE,
    previousRecipeSourceHashes: baseline.plan.sourceHashes,
    codeChanges,
    analysisPromptVersion: PROMPT_VERSION,
    repairPromptVersion: REPAIR_VERSION,
    evidenceProtocol: EVIDENCE_PROTOCOL,
    catalogVersion: CATALOG_VERSION,
    protocolPolicy: {
      required: EVIDENCE_PROTOCOL,
      legacyCitationFieldsAllowed: false,
      invalidReferences: 'record and continue format-valid operations',
      emptySelection: 'technical validity only; editorial review pending',
    },
    parameters: {
      ...baseline.plan.parameters,
      catalogVersion: CATALOG_VERSION,
      inputQuality: INPUT_QUALITY,
      textSource: TEXT_SOURCE,
      includeThoughts: false,
      responseMimeType: 'provider-default-not-explicitly-set',
      sourceLimits: SOURCE_LIMITS,
      transport: transportModule.plan(),
    },
    runtime: app.runtime,
    expectedModel: baseline.plan.model,
    expectedResponseModelVersions: operations.map(operation => operation.modelVersion),
    proposalSha256: hash(data.proposal),
    approvalSha256: hash(data.approval),
    rubricSha256: approval.rubricSha256,
    referencesSha256: hash(data.references),
    inputFileSha256: hash(data.inputs),
    sourceHashes,
    dataHashes,
    tasks,
    semanticRequestSha256: operations.map(operation => operation.semanticRequestSha256),
    prepared: operations.map(({ task, input, prepared, catalogSha256, catalogEntries }) => ({
      task,
      inputRecordSha256: input.inputRecordSha256,
      requestHash: prepared.requestHash,
      bodySha256: hash(prepared.body),
      inputBytes: prepared.inputBytes,
      maxOutputTokens: prepared.maxOutputTokens,
      reservationMicrosEUR: prepared.reservationMicrosEUR,
      catalogSha256,
      catalogEntries,
    })),
    estimatedBatchReservationMicrosEUR,
    capMicrosEUR: CAP,
    campaignCapMicrosEUR: CAP_MICROS_EUR,
    maximumCalls: CALLS,
    automaticRetries: 0,
    automaticRepairs: 0,
    validationOpened: false,
  };
  const recipeFingerprint = hash(canonical(recipe));
  const frozenHashes = { ...sourceHashes, ...dataHashes };
  function verifyFrozen() {
    for (const [file, expected] of Object.entries(frozenHashes)) {
      requireCondition(hash(readFile(file)) === expected, 'FROZEN_RECIPE_CHANGED');
    }
  }
  verifyFrozen();
  return { recipe, recipeFingerprint, operations, app, data, proposal, approval, inputs, sourceBytes, verifyFrozen };
}

function assertExpectedFingerprint(expected, actual) {
  requireCondition(typeof expected === 'string' && /^[a-f0-9]{64}$/.test(expected), 'OFFLINE_FINGERPRINT_REQUIRED');
  requireCondition(expected === actual, 'OFFLINE_FINGERPRINT_CHANGED');
}

async function verifyPublicSources(cases, cheerio, fetchImpl) {
  const http = reader({ fetchImpl, limits: SOURCE_LIMITS });
  const sourceChecks = [];
  for (const input of cases) {
    const response = await http.read(input.url);
    requireCondition(response.status === 200, 'PUBLISHER_HTTP_UNAVAILABLE');
    const current = inspect(response.html, cheerio);
    const title = cheerio.load(response.html)('h1').first().text().normalize('NFKC').replace(/\s+/g, ' ').trim();
    requireCondition(current.outcome === 'public-html-candidate' && title === input.currentTitle, 'PUBLISHER_RESTRICTED_OR_HEADING_CHANGED');
    const bodySha256 = hash(current.text);
    sourceChecks.push({
      id: input.id,
      httpStatus: response.status,
      bodySha256,
      titleMatches: true,
      currentBodyMatchesFrozen: bodySha256 === input.contentSha256,
      submittedContentSha256: input.contentSha256,
      bodyCompletenessVerified: false,
      inputPolicy: 'Accepted frozen body; current page checked for access, not substituted',
    });
  }
  return { sourceChecks, sourceRequests: http.count() };
}

async function verifyModel(key, expected, fetchImpl) {
  const response = await fetchImpl(MODEL_URL, {
    headers: { 'x-goog-api-key': key },
    redirect: 'error',
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok || response.redirected) {
    await response.body?.cancel();
    throw new CalibrationError('MODEL_METADATA_UNAVAILABLE');
  }
  const data = await response.json();
  requireCondition(
    data.name === expected.name && data.version === expected.version &&
    Array.isArray(data.supportedGenerationMethods) && data.supportedGenerationMethods.includes('generateContent'),
    'PAIRED_MODEL_METADATA_CHANGED'
  );
  return { name: data.name, version: data.version, supportsGenerateContent: true, paidCalls: 0 };
}

function writeNew(dir, file, bytes) {
  fs.writeFileSync(path.join(dir, file), bytes, { flag: 'wx', mode: 0o600 });
  return { file, sha256: hash(bytes) };
}

function archiveRun(out, frozen, protocol, planHash) {
  for (const [file, bytes] of Object.entries(frozen.sourceBytes)) {
    const dest = path.join('recipe', file);
    fs.mkdirSync(path.join(out, path.dirname(dest)), { recursive: true });
    writeNew(out, dest, bytes);
  }
  const requestArchive = frozen.operations.map((operation, i) => {
    const { task, prepared, semanticRequestSha256 } = operation;
    return writeNew(out, indexed('request', i), json({
      task, endpoint: transportModule.ENDPOINT, body: JSON.parse(prepared.body),
      bodySha256: hash(prepared.body), requestHash: prepared.requestHash, semanticRequestSha256,
      reservationMicrosEUR: prepared.reservationMicrosEUR, maxOutputTokens: prepared.maxOutputTokens,
    }));
  });

  const { approval, data, proposal, recipe, recipeFingerprint } = frozen;
  const approvalView = {
    version: approval.version, recordedAt: approval.recordedAt, decision: approval.decision,
    acceptedCalibrationIds: approval.acceptedCaseIds.calibration,
    proposalSha256: recipe.proposalSha256, calibrationReferenceSha256: recipe.referencesSha256,
    rubricSha256: recipe.rubricSha256,
    generalProductQualityAccepted: approval.generalProductQualityAccepted,
    productionDeploymentAuthorized: approval.productionDeploymentAuthorized,
    providerCalls: approval.providerCalls, sourceApprovalSha256: recipe.approvalSha256,
    archivePolicy: 'calibration-only projection',
  };
  const proposalView = {
    version: proposal.version, calibrationTasks: recipe.tasks,
    proposalSha256: recipe.proposalSha256, rubricSha256: recipe.rubricSha256,
  };
  const protocolSha256 = hash(data.protocol);
  const parameterBytes = json({ ...recipe, recipeFingerprint });
  const copies = [
    ['calibration-inputs.json', data.inputs, recipe.inputFileSha256],
    ['calibration-current-review.json', data.references, recipe.referencesSha256],
    ['calibration-approval.json', json(approvalView), recipe.approvalSha256],
    ['calibration-proposal.json', json(proposalView), recipe.proposalSha256],
    ['calibration-rubric.json', json(proposal.rubricProposal), recipe.rubricSha256],
    ['calibration-parameters.json', parameterBytes, hash(parameterBytes)],
    ['calibration-protocol.md', data.protocol, protocolSha256],
  ];
  fs.mkdirSync(path.join(out, 'recipe-data'));
  const dataArchive = copies.map(([name, bytes, sourceSha256]) => ({
    ...writeNew(out, 'recipe-data/' + name, bytes), sourceSha256,
  }));
  const started = writeNew(out, 'started.json', json({ ...protocol, planHash }));
  const manifest = writeNew(out, 'archive-manifest.json', json({
    recipeFingerprint, planHash, sourceHashes: recipe.sourceHashes, requestArchive, dataArchive,
  }));
  const archiveEntries = [
    ...Object.entries(recipe.sourceHashes).map(([file, sha256]) => ({ file: path.join('recipe', file), sha256 })),
    ...requestArchive, ...dataArchive, started, manifest,
  ];
  return () => {
    for (const entry of archiveEntries) {
      requireCondition(hash(fs.readFileSync(path.join(out, entry.file))) === entry.sha256, 'FROZEN_ARCHIVE_CHANGED');
    }
  };
}

function providerReceipt(data, operation, request, resolveStructuredEvidence) {
  const parts = data?.candidates?.[0]?.content?.parts;
  const candidate = data?.candidates?.[0];
  const usage = safeUsage(data?.usageMetadata);
  const validParts = Array.isArray(parts) && parts.length > 0 &&
    parts.every(part => isRecord(part) && typeof part.text === 'string' &&
      Object.keys(part).every(key => key === 'text' || (key === 'thought' && part.thought === false)));
  const profileValid = Array.isArray(data?.candidates) && data.candidates.length === 1 && validParts &&
    data.modelVersion === operation.modelVersion && candidate.finishReason === 'STOP' &&
    usage.known === true && usage.thoughts === 0 && usage.prompt > 0 && usage.outputIncludingThinking > 0 &&
    Number.isSafeInteger(usage.total) && usage.outputIncludingThinking <= request.maxOutputTokens &&
    (data.usageMetadata.toolUsePromptTokenCount ?? 0) === 0;
  const text = validParts ? parts.map(part => part.text).join('') : '';
  let raw = null;
  try {
    const trimmed = text.trim().replace(/^\x60{3}(?:json)?\s*([\s\S]*?)\s*\x60{3}$/i, '$1');
    const parsed = JSON.parse(trimmed);
    if (isRecord(parsed)) raw = parsed;
  } catch {}
  const formatValid = raw !== null && typeof raw.summary === 'string' && raw.summary.trim().length > 0;
  const protocolCheck = raw === null ? null :
    checkStructuredResponse(raw, operation.evidenceText, operation.task.mode, resolveStructuredEvidence);
  const receipt = {
    task: operation.task,
    requestHash: request.requestHash,
    semanticRequestSha256: operation.semanticRequestSha256,
    usage,
    modelVersion: typeof data?.modelVersion === 'string' && /^gemini-2\.5-flash(?:-[0-9]+)?$/.test(data.modelVersion) ? data.modelVersion : null,
    finishReason: typeof candidate?.finishReason === 'string' && /^[A-Z_]{1,64}$/.test(candidate.finishReason) ? candidate.finishReason : null,
    responseTextSha256: hash(text),
    responseTextChars: text.length,
    rawAnalysis: sanitizeAnalysis(raw),
    protocolCheck: sanitizeAnalysis(protocolCheck),
    catalogSha256: operation.catalogSha256,
    catalogEntries: operation.catalogEntries,
    profileValid,
    formatValid,
  };
  return { receipt, protocolCheck, raw };
}

function operationAnswer(operation, result, analysis) {
  requireCondition(analysis?.formatError === false && typeof analysis.summary === 'string' && analysis.summary.trim(), 'ANALYSIS_FORMAT_UNUSABLE');
  requireCondition(analysis.analysisModeUsed === operation.task.mode, 'EFFECTIVE_MODE_CHANGED');
  const check = result.protocolCheck;
  const reconstructionMatchesVisible = same(check.resolvedBiasIndicators, analysis.biasIndicators ?? []) &&
    same(check.resolvedDeepQuotes, analysis.deep?.sections?.quotes ?? []);
  const protocolCheck = { ...check, reconstructionMatchesVisible, passes: check.compliant && reconstructionMatchesVisible };
  const summaryWords = result.raw.summary.trim().split(/\s+/u).length;
  const limitations = result.raw.deep?.sections;
  const flags = [];
  if (summaryWords < 60 || summaryWords > 90) flags.push('summary-outside-requested-word-range');
  if (result.raw.factualityStatus !== undefined && result.raw.factualityStatus !== 'no_determinable') {
    flags.push('factuality-status-needs-scope-review');
  }
  if (operation.task.mode === 'deep' && ['unknown', 'risks'].some(key =>
    !Array.isArray(limitations?.[key]) || !limitations[key].some(item => typeof item === 'string' && item.trim())
  )) flags.push('missing-deep-limitations');
  return {
    task: operation.task,
    protocolCheck: sanitizeAnalysis(protocolCheck),
    inputRecordSha256: operation.input.inputRecordSha256,
    analysis: sanitizeAnalysis(analysis),
    providerUsage: result.receipt.usage,
    modelVersion: result.receipt.modelVersion,
    finishReason: result.receipt.finishReason,
    editorialSignals: { flags, summaryWords, semanticReview: 'pending', rubricScore: null },
  };
}

function trackReservations(budget, operations, runId, planHash) {
  const ownReservations = [];
  const guardedBudget = {
    async dispatch(reservation, request) {
      const index = ownReservations.length;
      const expected = operations[index]?.prepared;
      requireCondition(
        expected && reservation.attemptId === 'real-analysis:' + runId + ':' + (index + 1) &&
        reservation.planHash === planHash && reservation.requestHash === expected.requestHash &&
        reservation.reservationMicrosEUR === expected.reservationMicrosEUR,
        'RESERVATION_MISMATCH'
      );
      const remainingBatch = operations.slice(index).reduce((total, operation) => total + operation.prepared.reservationMicrosEUR, 0);
      requireCondition(budget.inspect().remainingMicrosEUR >= remainingBatch, 'BUDGET_CHANGED_DURING_BATCH');
      const entry = { ...reservation, status: 'unconfirmed' };
      ownReservations.push(entry);
      const result = await budget.dispatch(reservation, request);
      entry.status = 'response_received';
      return result;
    },
  };
  return { guardedBudget, ownReservations };
}

async function executeOperations({ operations, client, app, transport, verifyFrozen, onReceipt, onAnswer }) {
  const answers = [];
  const receipts = [];
  let repairPrevented = 0;
  let stage = 'starting';
  let failure = null;
  client.executeWithRetry = async operation => operation();
  client.tryJsonRepair = async () => {
    repairPrevented++;
    return null;
  };
  let restore;
  const originalFetch = globalThis.fetch;
  const originalConsole = { log: console.log, warn: console.warn, error: console.error };
  try {
    restore = transport.install();
    const guardedFetch = globalThis.fetch;
    console.log = console.warn = console.error = () => {};
    for (const [i, operation] of operations.entries()) {
      stage = 'operation-' + (i + 1);
      verifyFrozen();
      const gate = requestGate(operation.prepared);
      let result;
      let fetchError;
      globalThis.fetch = async (url, options) => {
        try {
          const request = gate(url, options);
          requireCondition(request.requestHash === operation.prepared.requestHash, 'WIRE_REQUEST_CHANGED');
          const response = await guardedFetch(url, options);
          let data;
          try {
            data = await response.clone().json();
          } catch {
            throw new CalibrationError('INVALID_PROVIDER_RESPONSE_JSON');
          }
          result = providerReceipt(data, operation, request, app.resolveStructuredEvidence);
          receipts.push(result.receipt);
          onReceipt(result.receipt, i);
          requireCondition(result.receipt.profileValid, 'PROVIDER_PROFILE_OR_ACCOUNTING_INVALID');
          requireCondition(result.receipt.formatValid, 'MODEL_JSON_FORMAT_UNUSABLE');
          return response;
        } catch (error) {
          fetchError ??= error;
          throw error;
        }
      };
      const input = operation.input;
      let analysis;
      try {
        analysis = await client.analyzeArticle({
          title: input.title, source: input.source, content: input.content, language: 'es',
          analysisMode: operation.task.mode, inputQuality: INPUT_QUALITY, textSource: TEXT_SOURCE,
          contentChars: input.content.length,
        });
      } catch (error) {
        throw fetchError ?? error;
      }
      if (fetchError) throw fetchError;
      requireCondition(result, 'MISSING_PROVIDER_RECEIPT');
      const answer = operationAnswer(operation, result, analysis);
      onAnswer(answer, i);
      answers.push(answer);
    }
    verifyFrozen();
    stage = 'completed';
  } catch (error) {
    failure = { status: 'stopped', stage, category: 'CalibrationError', code: failureCode(error) };
  } finally {
    if (restore) {
      globalThis.fetch = transport.fetch;
      restore();
    }
    globalThis.fetch = originalFetch;
    Object.assign(console, originalConsole);
  }
  return { answers, receipts, repairPrevented, stage, failure };
}

async function run(expected) {
  assertExpectedFingerprint(expected, expected);
  requireCondition(!fs.existsSync(OUT), 'RUN_ALREADY_CONSUMED');
  requireCondition(Date.now() < Date.parse(transportModule.EXPIRES_BEFORE), 'MODEL_PROFILE_EXPIRED');
  const budget = openBudget();
  const frozen = prepareCalibration(budget.inspect());
  assertExpectedFingerprint(expected, frozen.recipeFingerprint);
  const key = process.env.GEMINI_API_KEY;
  requireCondition(typeof key === 'string' && key.trim() && !/[\r\n]/.test(key), 'PRIVATE_CONFIGURATION_UNAVAILABLE');

  const fetchImpl = globalThis.fetch;
  const { sourceChecks, sourceRequests } = await verifyPublicSources(frozen.inputs.cases, frozen.app.cheerio, fetchImpl);
  const model = await verifyModel(key, frozen.recipe.expectedModel, fetchImpl);
  frozen.verifyFrozen();
  const budgetBefore = budget.inspect();
  assertBudget(frozen.operations, budgetBefore);
  requireCondition(Date.now() < Date.parse(transportModule.EXPIRES_BEFORE), 'MODEL_PROFILE_EXPIRED');
  const protocol = {
    ...frozen.recipe, recipeFingerprint: frozen.recipeFingerprint,
    sourceChecks, sourceRequests, model, budgetBefore, at: new Date().toISOString(),
  };
  const planHash = hash(JSON.stringify(protocol));
  try {
    fs.mkdirSync(OUT);
  } catch (error) {
    if (error.code === 'EEXIST') throw new CalibrationError('RUN_ALREADY_CONSUMED');
    throw error;
  }

  const verifyArchive = archiveRun(OUT, frozen, protocol, planHash);
  verifyArchive();
  const { guardedBudget, ownReservations } = trackReservations(budget, frozen.operations, RUN, planHash);
  const transport = transportModule.createTransport(
    { runId: RUN, planHash, maxCalls: CALLS, subcapMicrosEUR: CAP },
    { fetch: fetchImpl, budget: guardedBudget }
  );
  const client = new frozen.app.GeminiClient(key, new frozen.app.TokenTaximeter());
  const execution = await executeOperations({
    operations: frozen.operations, client, app: frozen.app, transport,
    verifyFrozen: () => { frozen.verifyFrozen(); verifyArchive(); },
    onReceipt: (receipt, i) => writeNew(OUT, indexed('receipt', i), json(receipt)),
    onAnswer: (answer, i) => writeNew(OUT, indexed('answer', i), json(answer)),
  });
  const budgetAfter = budget.inspect();
  const transportStatus = transport.inspect();
  const reservationDeltaMicrosEUR = budgetAfter.reservedMicrosEUR - budgetBefore.reservedMicrosEUR;
  const reservationsReconciled = ownReservations.length === CALLS &&
    execution.receipts.length === CALLS && transportStatus.calls === CALLS &&
    ownReservations.every((entry, i) => entry.status === 'response_received' && entry.requestHash === execution.receipts[i].requestHash) &&
    budgetAfter.attempts - budgetBefore.attempts === CALLS &&
    reservationDeltaMicrosEUR === transportStatus.reservedMicrosEUR &&
    reservationDeltaMicrosEUR === frozen.recipe.estimatedBatchReservationMicrosEUR;
  if (!execution.failure && !reservationsReconciled) {
    execution.stage = 'accounting';
    execution.failure = { status: 'stopped', stage: execution.stage, category: 'CalibrationError', code: 'RESERVATIONS_NOT_RECONCILED' };
  }
  const protocolChecks = execution.answers.map(answer => ({ task: answer.task, ...answer.protocolCheck }));
  const report = {
    version: 'verity-current-calibration-result/v2',
    runId: RUN,
    analysisPromptVersion: PROMPT_VERSION,
    repairPromptVersion: REPAIR_VERSION,
    evidenceProtocol: EVIDENCE_PROTOCOL,
    catalogVersion: CATALOG_VERSION,
    targetedOnly: false,
    fullCalibration: true,
    earlierCandidateRunId: BASELINE,
    priorReservationCountedAgainstNewRunCap: 0,
    priorRunsStillCountTowardCampaign: true,
    remainingRoundCapMicrosEUR: CAP,
    pairedBaselineRunId: BASELINE,
    codeChanges: frozen.recipe.codeChanges,
    status: execution.failure ? 'generation-stopped' : 'generation-completed-pending-editorial-review',
    stage: execution.stage,
    planHash,
    recipeFingerprint: frozen.recipeFingerprint,
    answers: execution.failure ? [...execution.answers, execution.failure] : execution.answers,
    receipts: execution.receipts,
    repairPrevented: execution.repairPrevented,
    protocolChecks,
    protocolAllPassed: protocolChecks.length === CALLS && protocolChecks.every(check => check.passes),
    transport: transportStatus,
    budgetBefore,
    budgetAfter,
    ownReservations,
    reservationsReconciled,
    reservationDeltaMicrosEUR,
    invoice: false,
    validationOpened: false,
    promptChangedFromBaseline: frozen.recipe.codeChanges[VARIANT_FILES[1]].before !== frozen.recipe.codeChanges[VARIANT_FILES[1]].after,
    clientChangedFromBaseline: frozen.recipe.codeChanges[VARIANT_FILES[0]].before !== frozen.recipe.codeChanges[VARIANT_FILES[0]].after,
    promptsMutatedDuringRun: hash(readFile(VARIANT_FILES[1])) !== frozen.recipe.sourceHashes[VARIANT_FILES[1]],
    editorialScoreByHuman: null,
    production: false,
  };
  writeNew(OUT, 'report.json', json(report));
  return report;
}

async function main(args) {
  if (args.length === 0 || (args.length === 1 && args[0] === 'plan')) {
    const budget = openBudget().inspect();
    const { recipe, recipeFingerprint } = prepareCalibration(budget);
    console.log(JSON.stringify({
      ...recipe, recipeFingerprint, defaultConnects: false, providerCalls: 0,
      budgetRemainingMicrosEUR: budget.remainingMicrosEUR, runConsumed: fs.existsSync(OUT),
    }, null, 2));
    return;
  }
  requireCondition(args.length === 3 && args[0] === 'run' && args[1] === '--recipe-sha256', 'USE_PLAN_OR_RUN_WITH_FINGERPRINT');
  const report = await run(args[2]);
  console.log(JSON.stringify({
    status: report.status, stage: report.stage, answers: report.answers.filter(answer => answer.analysis).length,
    providerCalls: report.transport.calls, reservationDeltaMicrosEUR: report.reservationDeltaMicrosEUR,
    remainingMicrosEUR: report.budgetAfter.remainingMicrosEUR,
    recipeFingerprint: report.recipeFingerprint, report: path.relative(ROOT, path.join(OUT, 'report.json')),
  }));
  if (report.status === 'generation-stopped') process.exitCode = 1;
}

module.exports = {
  assertBudget, assertExpectedFingerprint, executeOperations, prepareOperation, trackReservations,
  verifyModel, verifyPublicSources,
};
if (require.main === module) {
  main(process.argv.slice(2)).catch(error => {
    console.error(JSON.stringify({
      status: 'calibration-refused-or-interrupted', code: failureCode(error), privateValuesLogged: false,
    }));
    process.exitCode = 1;
  });
}
