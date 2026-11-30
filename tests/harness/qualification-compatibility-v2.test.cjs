'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const compatibility = require('../../tools/ci/qualification-compatibility-v2.cjs');
const replay = require('../../tools/ci/qualification-replay-v2.cjs');

const root = path.resolve(__dirname, '../..');
const source = file => fs.readFileSync(path.join(root, file));

test('attests only the additive analysis error while leaving the old replay gate closed', () => {
  const result = compatibility.assess();
  assert.equal(result.status, 'compatible_addition_only');
  assert.equal(result.manifestFiles, 22);
  assert.equal(result.unchangedFiles, 21);
  assert.equal(result.newProviderCalls, 0);
  assert.equal(result.sqlReplay, false);
  assert.throws(() => replay.approved(result.approvedPlanHash), /Qualification source changed/u);
});

test('rejects an additional change in the domain error file', () => {
  assert.throws(() => compatibility.assess({ read(file) {
    const bytes = source(file);
    return file === 'backend/src/domain/errors/domain.error.ts' ? Buffer.concat([bytes, Buffer.from('\nexport const unexpected = true;\n')]) : bytes;
  } }), /Source changed during compatibility check/u);
});

test('rejects any other changed qualified source', () => {
  assert.throws(() => compatibility.assess({ read(file) {
    const bytes = source(file);
    return file === 'backend/src/application/use-cases/answer-from-evidence.usecase.ts' ? Buffer.concat([bytes, Buffer.from('\n// changed\n')]) : bytes;
  } }), /Source changed during compatibility check/u);
});

test('rejects a modified archived qualification summary', () => {
  assert.throws(() => compatibility.assess({ read(file) {
    const bytes = source(file);
    return file === 'tools/embedding-eval/results/qualification-v2.summary.json' ? Buffer.concat([bytes, Buffer.from(' ')]) : bytes;
  } }), /Archived summary changed/u);
});
