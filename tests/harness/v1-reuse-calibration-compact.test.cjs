'use strict';

const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const https = require('node:https');
const os = require('node:os');
const path = require('node:path');
const { before, test } = require('node:test');
const { AUTHORIZATION_ID, CAP_MICROS_EUR } = require('../../tools/test-budget/guard.cjs');
const { archiveRun, checkPreparation, prepareCalibration } = require('../../tools/v1-reuse/run-calibration-compact.cjs');

const RESERVATION = 349408;
const hash = value => createHash('sha256').update(value).digest('hex');
const budget = remainingMicrosEUR => ({
  authorizationId: AUTHORIZATION_ID,
  capMicrosEUR: CAP_MICROS_EUR,
  reservedMicrosEUR: CAP_MICROS_EUR - remainingMicrosEUR,
  remainingMicrosEUR,
});
const root = path.join(__dirname, '../..');
const archive = path.join(root, 'tmp/v1-reuse/v1-news-snapshot-20261115-v1/current-access-v1/current-editorial-compact-20261123-v8');

// This run's approval applies to archived inputs and code, independently of later product changes.
function readFrozenArchive() {
  const read = name => {
    const file = path.resolve(archive, name);
    assert.ok(file.startsWith(archive + path.sep));
    return fs.readFileSync(file);
  };
  const parse = name => JSON.parse(read(name));
  const manifest = parse('archive-manifest.json');
  const { recipeFingerprint, ...recipe } = parse('recipe-data/calibration-parameters.json');
  const verifyFrozen = () => {
    for (const { file, sha256 } of [manifest.started, ...manifest.sourceArchive, ...manifest.requestArchive, ...manifest.dataArchive]) {
      assert.equal(hash(read(file)), sha256, file);
    }
  };
  verifyFrozen();
  assert.equal(manifest.recipeFingerprint, recipeFingerprint);
  const sourceBytes = Object.fromEntries(Object.entries(recipe.sourceHashes).map(([file, sha256]) => {
    const bytes = read('recipe/' + file);
    assert.equal(hash(bytes), sha256, file);
    return [file, bytes];
  }));
  const operations = manifest.requestArchive.map(({ file }) => {
    const request = parse(file);
    assert.equal(request.requestHash, hash(request.endpoint + '\n' + JSON.stringify(request.body)));
    assert.ok(!Object.hasOwn(request, 'headers'));
    const { task, catalogEntries, ...prepared } = request;
    return { task, catalogEntries, prepared: { ...prepared, body: JSON.stringify(prepared.body) } };
  });
  const approval = parse('recipe-data/calibration-approval.json');
  const proposal = parse('recipe-data/calibration-proposal.json');
  return {
    recipe, recipeFingerprint, sourceBytes, verifyFrozen, operations,
    approval: { ...approval, acceptedCaseIds: { calibration: approval.acceptedCalibrationIds } },
    proposal: { ...proposal, rubricProposal: parse('recipe-data/calibration-rubric.json') },
    data: {
      inputs: read('recipe-data/calibration-inputs.json'), references: read('recipe-data/calibration-current-review.json'),
      preparation: read('recipe-data/analysis-v132.json'), protocol: read('recipe-data/calibration-protocol.md'),
    },
  };
}

// Historical inputs are private, ignored local artifacts. CI cannot reconstruct them.
const archivedTest = fs.existsSync(path.join(archive, 'archive-manifest.json')) ? test : test.skip;
let frozen;
before(() => { if (archivedTest === test) frozen = readFrozenArchive(); });

archivedTest('live planning rejects archive source drift without using the network', t => {
  const deny = () => assert.fail('Planning attempted a network request');
  const network = [
    t.mock.method(globalThis, 'fetch', deny),
    t.mock.method(http, 'request', deny), t.mock.method(http, 'get', deny),
    t.mock.method(https, 'request', deny), t.mock.method(https, 'get', deny),
  ];
  const preparation = JSON.parse(frozen.data.preparation);
  const sourceChanged = Object.entries(preparation.sourceHashes).some(([file, sha256]) =>
    hash(fs.readFileSync(path.join(root, file))) !== sha256
  );
  if (sourceChanged) {
    assert.throws(() => prepareCalibration(budget(RESERVATION)), error => error instanceof Error && error.message === 'APPROVED_SOURCE_CHANGED');
  } else {
    const live = prepareCalibration(budget(RESERVATION));
    assert.deepEqual(live.recipe.prepared, frozen.recipe.prepared);
  }
  assert.ok(network.every(mock => mock.mock.callCount() === 0));
});

archivedTest('checks the approved archived plan and both historical baselines', () => {
  const { recipe, recipeFingerprint } = frozen;
  const distinctIds = mode => new Set(recipe.tasks.filter(task => task.mode === mode).map(task => task.id));
  const plannedAgain = readFrozenArchive();
  assert.equal(recipeFingerprint, plannedAgain.recipeFingerprint);
  assert.match(recipeFingerprint, /^[a-f0-9]{64}$/);
  assert.equal(recipe.runId, 'current-editorial-compact-20261123-v8');
  assert.equal(recipe.pairedBaselineRunId, 'current-editorial-context-20261121-v7');
  assert.equal(recipe.completeBaselineRunId, 'current-editorial-structured-20261121-v6');
  assert.equal(recipe.expectedModel.version, '001');
  assert.equal(recipe.sourceMatches, true);
  assert.equal(recipe.estimatedBatchReservationMicrosEUR, RESERVATION);
  assert.equal(recipe.capMicrosEUR, RESERVATION);
  assert.equal(recipe.maximumCalls, 7);
  assert.equal(recipe.automaticRetries + recipe.automaticRepairs, 0);
  assert.equal(recipe.validationOpened, false);
  assert.equal(distinctIds('standard').size, 5);
  assert.equal(distinctIds('deep').size, 2);
  assert.ok([...distinctIds('deep')].every(id => distinctIds('standard').has(id)));
  assert.deepEqual(
    recipe.prepared.map(item => item.requestHash),
    JSON.parse(frozen.data.preparation).operations.map(item => item.requestHash)
  );
  assert.ok(frozen.operations.every(({ prepared }) => !Object.hasOwn(prepared, 'headers')));
  assert.doesNotThrow(frozen.verifyFrozen);
});

archivedTest('rejects a changed request and requires the whole reservation in the canonical campaign', () => {
  const { operations, data } = frozen;
  const preparation = JSON.parse(data.preparation);
  const validBudget = budget(RESERVATION);
  const [first, ...rest] = operations;
  const changed = { ...first, prepared: { ...first.prepared, requestHash: '0'.repeat(64) } };

  assert.equal(checkPreparation(preparation, operations, validBudget), RESERVATION);
  assert.throws(() => checkPreparation(preparation, [changed, ...rest], validBudget), /APPROVED_REQUESTS_CHANGED/);
  assert.throws(() => checkPreparation(preparation, operations, budget(RESERVATION - 1)), /BATCH_RESERVATION_EXCEEDS_LIMIT/);
  assert.throws(() => checkPreparation(preparation, operations, { ...validBudget, capMicrosEUR: 500000 }), /CANONICAL_BUDGET_REQUIRED/);
});

archivedTest('freezes only the calibration data and headerless requests and detects archive changes', t => {
  const tempRoot = fs.realpathSync(os.tmpdir());
  const out = fs.mkdtempSync(path.join(tempRoot, 'verity-compact-calibration-test-'));
  t.after(() => {
    const target = fs.realpathSync(out);
    assert.equal(path.dirname(target), tempRoot);
    assert.match(path.basename(target), /^verity-compact-calibration-test-/);
    fs.rmSync(target, { recursive: true, force: true });
  });
  const read = name => fs.readFileSync(path.join(out, name));
  const parse = name => JSON.parse(read(name));
  const protocol = { ...frozen.recipe, recipeFingerprint: frozen.recipeFingerprint };
  const planHash = hash(JSON.stringify(protocol));
  const verifyArchive = archiveRun(out, frozen, protocol, planHash);

  assert.doesNotThrow(verifyArchive);
  const manifest = parse('archive-manifest.json');
  assert.equal(manifest.recipeFingerprint, frozen.recipeFingerprint);
  assert.equal(manifest.planHash, planHash);
  assert.equal(manifest.requestArchive.length, 7);
  for (const entry of manifest.requestArchive) {
    const request = parse(entry.file);
    assert.ok(!Object.hasOwn(request, 'headers'));
    assert.equal(request.requestHash, hash(request.endpoint + '\n' + JSON.stringify(request.body)));
  }
  const approval = parse('recipe-data/calibration-approval.json');
  const proposal = parse('recipe-data/calibration-proposal.json');
  assert.equal(approval.acceptedCalibrationIds.length, 5);
  assert.deepEqual(Object.keys(proposal).sort(), ['calibrationTasks', 'proposalSha256', 'version']);
  assert.deepEqual(Object.keys(approval).sort(), [
    'acceptedCalibrationIds', 'calibrationReferenceSha256', 'decision', 'proposalSha256',
    'recordedAt', 'rubricSha256', 'sourceApprovalSha256', 'version',
  ]);
  assert.deepEqual(read('recipe-data/calibration-protocol.md'), frozen.data.protocol);
  assert.deepEqual(read('recipe-data/analysis-v132.json'), frozen.data.preparation);
  assert.throws(() => archiveRun(out, frozen, protocol, planHash), { code: 'EEXIST' });
  fs.appendFileSync(path.join(out, 'request-07.json'), '\n');
  assert.throws(verifyArchive, /FROZEN_ARCHIVE_CHANGED/);
});
