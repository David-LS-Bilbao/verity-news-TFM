'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { createRequire } = require('node:module');
const { CAP_MICROS_EUR, openBudget } = require('../test-budget/guard.cjs');
const transportModule = require('../real-sources/analysis-transport.cjs');
const { allowed } = require('./check-access.cjs');
const { accepted, assertCompletedBaseline, canonical } = require('./run-calibration-structured.cjs');
const {
  assertBudget, assertExpectedFingerprint, executeOperations, prepareOperation,
  trackReservations, verifyModel, verifyPublicSources,
} = require('./run-calibration-context.cjs');

const ROOT = path.resolve(__dirname, '../..');
const CURRENT = 'tmp/v1-reuse/v1-news-snapshot-20261115-v1/current-access-v1';
const RUN = 'current-editorial-compact-20261123-v8';
const OUT = path.join(ROOT, CURRENT, RUN);
const PAIRED = 'current-editorial-context-20261121-v7';
const COMPLETE = 'current-editorial-structured-20261121-v6';
const CALLS = 7;
const CAP = 349408;
const PROMPT_VERSION = '1.3.2';
const REPAIR_VERSION = '1.1.0';
const EVIDENCE_PROTOCOL = 'source-spans-v1';
const CATALOG_VERSION = 'sentence-clause-v3';
const MODEL = { name: 'models/gemini-2.5-flash', version: '001' };
const RESPONSE_MODEL = 'gemini-2.5-flash';
const CLIENT = 'backend/src/infrastructure/external/gemini.client.ts';
const DATA_FILES = {
  proposal: CURRENT + '/prepared-pilot-v1/proposal.json',
  approval: CURRENT + '/prepared-pilot-v1/provisional-acceptance.json',
  inputs: CURRENT + '/prepared-pilot-v1/calibration-inputs.json',
  references: CURRENT + '/calibration-current-review.json',
  preparation: 'docs/specs/verity-ecosystem/calibration/analysis-v132.json',
  protocol: 'docs/specs/verity-ecosystem/hito4-calibration-v132.md',
};
const PREPARATION_HASH = '3f289f4cc390bf4d0c119ec3115d95d9de19c883ded8c3102b6ffe9f9a2bfc20';
const PAIRED_HASHES = {
  'started.json': '9cb8008ca6094da8a6d3293e3818bd4379c43f08f6149170f339f3415f8086de',
  'report.json': 'b5a0f5f59643f26e80753b9c2b2236e2b64bea01531f9f5594cee434cb10bf91',
  'archive-manifest.json': '91280f43f117d074a02247ce20787416cbcc31ade06ff06750fd154d8455d6e3',
};
const COMPLETE_HASHES = {
  'started.json': '51c9ce1c834c7684c2a62f25332d45f5871ec622cb8966051ccbc436ac4cdf74',
  'report.json': '2604e8dfd33cf71615d4e133d2004090b6ac9c3c4020337dde23f912d82b54c1',
};

const hash = value => createHash('sha256').update(value).digest('hex');
const readFile = file => fs.readFileSync(path.join(ROOT, file));
const same = (a, b) => canonical(a) === canonical(b);
const json = value => JSON.stringify(value, null, 2) + '\n';
const indexed = (kind, i) => kind + '-' + String(i + 1).padStart(2, '0') + '.json';

function requireCondition(condition, code) {
  if (!condition) throw Object.assign(new Error(code), { name: 'CalibrationError' });
}

function readBaselines() {
  const hashes = {};
  function read(run, name, expected) {
    const file = CURRENT + '/' + run + '/' + name;
    const bytes = readFile(file);
    requireCondition(hash(bytes) === expected, 'BASELINE_ARCHIVE_CHANGED');
    hashes[file] = expected;
    return JSON.parse(bytes);
  }
  const plan = read(PAIRED, 'started.json', PAIRED_HASHES['started.json']);
  const report = read(PAIRED, 'report.json', PAIRED_HASHES['report.json']);
  const manifest = read(PAIRED, 'archive-manifest.json', PAIRED_HASHES['archive-manifest.json']);
  const completePlan = read(COMPLETE, 'started.json', COMPLETE_HASHES['started.json']);
  const completeReport = read(COMPLETE, 'report.json', COMPLETE_HASHES['report.json']);
  assertCompletedBaseline(completePlan, completeReport);

  const { planHash, ...protocol } = plan;
  const answerCount = report.answers.filter(answer => answer.analysis?.formatError === false).length;
  requireCondition(
    plan.runId === PAIRED && report.runId === PAIRED && report.planHash === planHash &&
    manifest.planHash === planHash && hash(JSON.stringify(protocol)) === planHash &&
    plan.model.name === MODEL.name && plan.model.version === MODEL.version &&
    report.status === 'generation-stopped' && report.stage === 'operation-7' &&
    report.reservationsReconciled === true && report.validationOpened === false &&
    answerCount === 6 && report.receipts.length === CALLS && manifest.requestArchive.length === CALLS &&
    same(plan.sourceHashes, manifest.sourceHashes) &&
    completePlan.runId === COMPLETE &&
    ['proposalSha256', 'approvalSha256', 'inputFileSha256', 'referencesSha256', 'rubricSha256', 'tasks']
      .every(field => same(plan[field], completePlan[field])),
    'BASELINE_EVIDENCE_INVALID'
  );

  const generationProfiles = manifest.requestArchive.map((row, i) => {
    const name = indexed('request', i);
    requireCondition(row.file === name, 'BASELINE_EVIDENCE_INVALID');
    const request = read(PAIRED, name, row.sha256);
    const receipt = report.receipts[i];
    const body = JSON.stringify(request.body);
    requireCondition(
      request.endpoint === transportModule.ENDPOINT &&
      same(request.task, plan.tasks[i]) && same(receipt.task, request.task) &&
      request.bodySha256 === hash(body) &&
      receipt.requestHash === request.requestHash && request.requestHash === hash(request.endpoint + '\n' + body) &&
      receipt.semanticRequestSha256 === request.semanticRequestSha256 &&
      receipt.modelVersion === RESPONSE_MODEL && receipt.usage?.known === true &&
      receipt.finishReason === (i === CALLS - 1 ? 'MAX_TOKENS' : 'STOP'),
      'BASELINE_EVIDENCE_INVALID'
    );
    return request.body.generationConfig;
  });

  return { plan, completePlan, hashes, generationProfiles };
}

function loadRuntime(clientBytes) {
  const client = clientBytes.toString('utf8');
  requireCondition(
    client.includes("const ANALYSIS_PROMPT_VERSION = '" + PROMPT_VERSION + "';") &&
    client.includes("const JSON_REPAIR_PROMPT_VERSION = '" + REPAIR_VERSION + "';"),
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
  const runtime = {
    node: process.version,
    geminiSdk: req('@google/generative-ai/package.json').version,
    tsNode: req('ts-node/package.json').version,
  };
  requireCondition(
    evidence.SOURCE_EVIDENCE_PROTOCOL === EVIDENCE_PROTOCOL &&
    evidence.SOURCE_EVIDENCE_CATALOG_VERSION === CATALOG_VERSION,
    'CATALOG_VERSION_MISMATCH'
  );
  requireCondition(runtime.geminiSdk === '0.24.1' && runtime.tsNode === '10.9.2', 'PAIRED_SDK_CHANGED');
  return {
    ...evidence,
    ...req('./src/infrastructure/external/gemini.client.ts'),
    ...req('./src/infrastructure/monitoring/token-taximeter.ts'),
    cheerio: req('cheerio'),
    runtime,
  };
}

function checkPreparation(preparation, operations, budget) {
  const actual = operations.map(({ task, prepared, catalogEntries }) => ({
    ...task, catalogEntries, requestHash: prepared.requestHash, maxOutputTokens: prepared.maxOutputTokens,
    inputBytes: prepared.inputBytes, conservativeReservationMicrosEUR: prepared.reservationMicrosEUR,
  }));
  requireCondition(same(actual, preparation.operations), 'APPROVED_REQUESTS_CHANGED');
  const total = assertBudget(operations, budget);
  requireCondition(total === CAP && total === preparation.estimatedCalibrationReservationMicrosEUR, 'RESERVATION_CHANGED');
  return total;
}

function prepareCalibration(budget) {
  const baseline = readBaselines();
  const data = Object.fromEntries(Object.entries(DATA_FILES).map(([key, file]) => [key, readFile(file)]));
  requireCondition(hash(data.preparation) === PREPARATION_HASH, 'APPROVED_PREPARATION_CHANGED');
  const preparation = JSON.parse(data.preparation);
  requireCondition(
    preparation.recipeVersion === PROMPT_VERSION && preparation.catalogVersion === CATALOG_VERSION &&
    preparation.evidenceProtocol === EVIDENCE_PROTOCOL && preparation.pairedRun === PAIRED &&
    preparation.sameGenerationProfile === true && preparation.maximumRealCallsIfAuthorized === CALLS &&
    preparation.providerCalls === 0 && preparation.validationOpened === false,
    'APPROVED_PREPARATION_INVALID'
  );

  const approval = JSON.parse(data.approval);
  const proposal = JSON.parse(data.proposal);
  const inputs = JSON.parse(data.inputs);
  const references = JSON.parse(data.references);
  const tasks = accepted(proposal, approval, data.proposal, data.references, inputs);
  const inputFileSha256 = hash(data.inputs);
  const referencesSha256 = hash(data.references);
  const { rubricSha256 } = approval;
  const { plan } = baseline;
  requireCondition(
    inputFileSha256 === preparation.inputHash && inputFileSha256 === plan.inputFileSha256 &&
    referencesSha256 === preparation.referenceHash && referencesSha256 === plan.referencesSha256 &&
    rubricSha256 === preparation.rubricHash && rubricSha256 === plan.rubricSha256 &&
    plan.proposalSha256 === hash(data.proposal) && plan.approvalSha256 === hash(data.approval) &&
    same(tasks, plan.tasks) && references.partition === 'calibration' &&
    same(references.cases.map(item => item.id).sort(), inputs.cases.map(item => item.id).sort()),
    'ACCEPTED_PAIRING_CHANGED'
  );
  const byId = new Map(inputs.cases.map(input => [input.id, input]));
  requireCondition(byId.size === 5 && inputs.cases.every(input => input.title === input.currentTitle), 'FROZEN_INPUT_IDENTITY_CHANGED');
  for (const input of inputs.cases) allowed(input.url);

  const knownSourceHashes = { ...plan.sourceHashes, ...preparation.sourceHashes };
  const files = [
    ...Object.keys(knownSourceHashes), 'backend/package.json', 'backend/tsconfig.json',
    'tools/v1-reuse/run-calibration-compact.cjs',
  ];
  const sourceBytes = Object.fromEntries(files.map(file => [file, readFile(file)]));
  const sourceHashes = Object.fromEntries(files.map(file => [file, hash(sourceBytes[file])]));
  const sourceMatches = Object.entries(knownSourceHashes).every(([file, expected]) => sourceHashes[file] === expected);
  requireCondition(sourceMatches, 'APPROVED_SOURCE_CHANGED');

  const app = loadRuntime(sourceBytes[CLIENT]);
  const proto = Object.create(app.GeminiClient.prototype);
  const operations = tasks.map((task, i) => prepareOperation(
    app, proto, byId.get(task.id), task, baseline.generationProfiles[i], RESPONSE_MODEL
  ));
  const estimatedBatchReservationMicrosEUR = checkPreparation(preparation, operations, budget);
  const dataHashes = {
    ...baseline.hashes,
    ...Object.fromEntries(Object.entries(DATA_FILES).map(([key, file]) => [file, hash(data[key])])),
  };
  const recipe = {
    version: 'verity-current-calibration-run/v4', runId: RUN, fullCalibration: true,
    analysisPromptVersion: PROMPT_VERSION, repairPromptVersion: REPAIR_VERSION,
    evidenceProtocol: EVIDENCE_PROTOCOL, catalogVersion: CATALOG_VERSION,
    pairedBaselineRunId: PAIRED, pairedBaselinePlanHash: plan.planHash,
    completeBaselineRunId: COMPLETE, completeBaselinePlanHash: baseline.completePlan.planHash,
    parameters: { ...plan.parameters, catalogVersion: CATALOG_VERSION, transport: transportModule.plan() },
    runtime: app.runtime, expectedModel: MODEL, expectedResponseModelVersion: RESPONSE_MODEL,
    requestedDeepOutput: preparation.requestedDeepOutput,
    proposalSha256: plan.proposalSha256, approvalSha256: plan.approvalSha256,
    inputFileSha256, referencesSha256, rubricSha256, sourceHashes, sourceMatches, dataHashes, tasks,
    prepared: operations.map(({ task, input, prepared, catalogSha256, catalogEntries, semanticRequestSha256 }) => ({
      task, inputRecordSha256: input.inputRecordSha256, requestHash: prepared.requestHash,
      bodySha256: hash(prepared.body), semanticRequestSha256, inputBytes: prepared.inputBytes,
      maxOutputTokens: prepared.maxOutputTokens, reservationMicrosEUR: prepared.reservationMicrosEUR,
      catalogSha256, catalogEntries,
    })),
    estimatedBatchReservationMicrosEUR, capMicrosEUR: CAP, campaignCapMicrosEUR: CAP_MICROS_EUR,
    maximumCalls: CALLS, automaticRetries: 0, automaticRepairs: 0, validationOpened: false,
  };
  const recipeFingerprint = hash(canonical(recipe));
  const frozen = { ...sourceHashes, ...dataHashes };
  function verifyFrozen() {
    for (const [file, expected] of Object.entries(frozen)) {
      requireCondition(hash(readFile(file)) === expected, 'FROZEN_RECIPE_CHANGED');
    }
  }
  verifyFrozen();
  return { recipe, recipeFingerprint, operations, app, data, proposal, approval, inputs, sourceBytes, verifyFrozen };
}

function writeNew(out, file, bytes) {
  fs.writeFileSync(path.join(out, file), bytes, { flag: 'wx', mode: 0o600 });
  return { file, sha256: hash(bytes) };
}

function archiveRun(out, frozen, protocol, planHash) {
  const { sourceBytes, recipe, operations, approval, proposal, data, recipeFingerprint } = frozen;
  const sourceArchive = Object.entries(sourceBytes).map(([file, bytes]) => {
    const destination = 'recipe/' + file;
    fs.mkdirSync(path.dirname(path.join(out, destination)), { recursive: true });
    return writeNew(out, destination, bytes);
  });
  const requestArchive = operations.map(({ prepared, task }, i) => writeNew(out, indexed('request', i), json({
    ...recipe.prepared[i], task, endpoint: transportModule.ENDPOINT, body: JSON.parse(prepared.body),
  })));
  const projectedApproval = {
    version: approval.version, decision: approval.decision, recordedAt: approval.recordedAt,
    acceptedCalibrationIds: approval.acceptedCaseIds.calibration,
    proposalSha256: recipe.proposalSha256, calibrationReferenceSha256: recipe.referencesSha256,
    rubricSha256: recipe.rubricSha256, sourceApprovalSha256: recipe.approvalSha256,
  };
  const projectedProposal = { version: proposal.version, calibrationTasks: recipe.tasks, proposalSha256: recipe.proposalSha256 };
  fs.mkdirSync(path.join(out, 'recipe-data'));
  const dataArchive = [
    ['calibration-inputs.json', data.inputs, recipe.inputFileSha256],
    ['calibration-current-review.json', data.references, recipe.referencesSha256],
    ['calibration-approval.json', json(projectedApproval), recipe.approvalSha256],
    ['calibration-proposal.json', json(projectedProposal), recipe.proposalSha256],
    ['calibration-rubric.json', json(proposal.rubricProposal), recipe.rubricSha256],
    ['calibration-parameters.json', json({ ...recipe, recipeFingerprint })],
    ['analysis-v132.json', data.preparation, recipe.dataHashes[DATA_FILES.preparation]],
    ['calibration-protocol.md', data.protocol, recipe.dataHashes[DATA_FILES.protocol]],
  ].map(([file, bytes, sourceSha256]) => ({
    ...writeNew(out, 'recipe-data/' + file, bytes), sourceSha256: sourceSha256 ?? hash(bytes),
  }));
  const started = writeNew(out, 'started.json', json({ ...protocol, planHash }));
  const manifest = writeNew(out, 'archive-manifest.json', json({
    recipeFingerprint, planHash, sourceHashes: recipe.sourceHashes, sourceArchive, requestArchive, dataArchive, started,
  }));
  const entries = [...sourceArchive, ...requestArchive, ...dataArchive, started, manifest];
  return () => {
    for (const { file, sha256 } of entries) {
      requireCondition(hash(fs.readFileSync(path.join(out, file))) === sha256, 'FROZEN_ARCHIVE_CHANGED');
    }
  };
}

function requireUnexpiredProfile() {
  requireCondition(Date.now() < Date.parse(transportModule.EXPIRES_BEFORE), 'MODEL_PROFILE_EXPIRED');
}

async function run(expected) {
  assertExpectedFingerprint(expected, expected);
  requireCondition(!fs.existsSync(OUT), 'RUN_ALREADY_CONSUMED');
  requireUnexpiredProfile();
  const budget = openBudget();
  const frozen = prepareCalibration(budget.inspect());
  assertExpectedFingerprint(expected, frozen.recipeFingerprint);
  const key = process.env.GEMINI_API_KEY;
  requireCondition(typeof key === 'string' && key.trim() && !/[\r\n]/.test(key), 'PRIVATE_CONFIGURATION_UNAVAILABLE');

  const fetchImpl = globalThis.fetch;
  const { sourceChecks, sourceRequests } = await verifyPublicSources(frozen.inputs.cases, frozen.app.cheerio, fetchImpl);
  const model = await verifyModel(key, MODEL, fetchImpl);
  frozen.verifyFrozen();
  const budgetBefore = budget.inspect();
  checkPreparation(JSON.parse(frozen.data.preparation), frozen.operations, budgetBefore);
  requireUnexpiredProfile();
  const protocol = {
    ...frozen.recipe, recipeFingerprint: frozen.recipeFingerprint,
    sourceChecks, sourceRequests, model, budgetBefore, at: new Date().toISOString(),
  };
  const planHash = hash(JSON.stringify(protocol));
  try {
    fs.mkdirSync(OUT);
  } catch (error) {
    if (error.code === 'EEXIST') throw Object.assign(new Error('RUN_ALREADY_CONSUMED'), { name: 'CalibrationError' });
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
    onAnswer: (answer, i) => {
      const range = frozen.recipe.requestedDeepOutput.summaryWords;
      const signals = answer.editorialSignals;
      if (answer.task.mode === 'deep' && (signals.summaryWords < range[0] || signals.summaryWords > range[1]) &&
          !signals.flags.includes('summary-outside-requested-word-range')) {
        signals.flags.push('summary-outside-requested-word-range');
      }
      writeNew(OUT, indexed('answer', i), json(answer));
    },
  });
  const budgetAfter = budget.inspect();
  const transportStatus = transport.inspect();
  const reservationDeltaMicrosEUR = budgetAfter.reservedMicrosEUR - budgetBefore.reservedMicrosEUR;
  const reservationsReconciled = ownReservations.length === CALLS &&
    execution.receipts.length === CALLS && transportStatus.calls === CALLS &&
    ownReservations.every((entry, i) => entry.status === 'response_received' && entry.requestHash === execution.receipts[i].requestHash) &&
    budgetAfter.attempts - budgetBefore.attempts === CALLS &&
    reservationDeltaMicrosEUR === transportStatus.reservedMicrosEUR && reservationDeltaMicrosEUR === CAP;
  const failure = execution.failure || (reservationsReconciled ? null : {
    status: 'stopped', stage: 'accounting', category: 'CalibrationError', code: 'RESERVATIONS_NOT_RECONCILED',
  });
  const protocolChecks = execution.answers.map(answer => ({ task: answer.task, ...answer.protocolCheck }));
  const report = {
    version: 'verity-current-calibration-result/v2', runId: RUN,
    analysisPromptVersion: PROMPT_VERSION, repairPromptVersion: REPAIR_VERSION,
    evidenceProtocol: EVIDENCE_PROTOCOL, catalogVersion: CATALOG_VERSION, fullCalibration: true,
    pairedBaselineRunId: PAIRED, completeBaselineRunId: COMPLETE,
    status: failure ? 'generation-stopped' : 'generation-completed-pending-editorial-review',
    stage: failure?.stage ?? execution.stage, planHash, recipeFingerprint: frozen.recipeFingerprint,
    answers: failure ? [...execution.answers, failure] : execution.answers, receipts: execution.receipts,
    repairPrevented: execution.repairPrevented, protocolChecks,
    protocolAllPassed: protocolChecks.length === CALLS && protocolChecks.every(check => check.passes),
    transport: transportStatus, budgetBefore, budgetAfter, ownReservations,
    reservationsReconciled, reservationDeltaMicrosEUR, invoice: false,
    validationOpened: false, editorialScoreByHuman: null, production: false,
  };
  writeNew(OUT, 'report.json', json(report));
  return report;
}

async function main(args) {
  if (args.length === 0 || (args.length === 1 && args[0] === 'plan')) {
    const budget = openBudget().inspect();
    const { recipe, recipeFingerprint } = prepareCalibration(budget);
    console.log(json({
      ...recipe, recipeFingerprint, defaultConnects: false, providerCalls: 0,
      budgetRemainingMicrosEUR: budget.remainingMicrosEUR, runConsumed: fs.existsSync(OUT),
      report: path.join(OUT, 'report.json'),
    }).trimEnd());
    return;
  }
  requireCondition(args.length === 3 && args[0] === 'run' && args[1] === '--recipe-sha256', 'USE_PLAN_OR_RUN_WITH_FINGERPRINT');
  const report = await run(args[2]);
  console.log(JSON.stringify({
    status: report.status, stage: report.stage, answers: report.answers.filter(answer => answer.analysis).length,
    providerCalls: report.transport.calls, reservationDeltaMicrosEUR: report.reservationDeltaMicrosEUR,
    remainingMicrosEUR: report.budgetAfter.remainingMicrosEUR, recipeFingerprint: report.recipeFingerprint,
    report: path.join(OUT, 'report.json'),
  }));
  if (report.status === 'generation-stopped') process.exitCode = 1;
}

module.exports = { archiveRun, checkPreparation, prepareCalibration };
if (require.main === module) {
  main(process.argv.slice(2)).catch(error => {
    const code = error?.name === 'CalibrationError' && /^[A-Z_]+$/.test(error.message)
      ? error.message
      : 'LOCAL_OR_PROVIDER_ERROR';
    console.error(JSON.stringify({ status: 'calibration-refused-or-interrupted', code, privateValuesLogged: false }));
    process.exitCode = 1;
  });
}
