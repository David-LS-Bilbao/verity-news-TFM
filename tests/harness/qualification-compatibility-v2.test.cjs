'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const compatibility = require('../../tools/ci/qualification-compatibility-v2.cjs');
const replay = require('../../tools/ci/qualification-replay-v2.cjs');

const root = path.resolve(__dirname, '../..');
const source = file => fs.readFileSync(path.join(root, file));

test('attests reviewed editorial and dependency changes while leaving the old replay gate closed', () => {
  const result = compatibility.assess();
  assert.equal(result.status, 'compatible_reviewed_deltas');
  assert.equal(result.manifestFiles, 22);
  assert.equal(result.unchangedFiles, 20);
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

test('rejects an unreviewed backend package override', () => {
  assert.throws(() => compatibility.assess({ read(file) {
    const bytes = source(file);
    return file === 'backend/package.json'
      ? Buffer.from(bytes.toString('utf8').replace('"effect": "3.22.1"', '"effect": "3.22.2"'))
      : bytes;
  } }), /Unexpected backend package change/u);
});
test('rejects an unreviewed cross-spawn lock change', () => {
  assert.throws(() => compatibility.assess({ read(file) {
    const bytes = source(file);
    return file === 'backend/package-lock.json'
      ? Buffer.from(bytes.toString('utf8').replace(/("node_modules\/cross-spawn": \{\r?\n      "version": )"7\.1\.0"/u, '$1"7.1.1"'))
      : bytes;
  } }), /Source changed during compatibility check/u);
});
test('rejects a modified archived qualification summary', () => {
  assert.throws(() => compatibility.assess({ read(file) {
    const bytes = source(file);
    return file === 'tools/embedding-eval/results/qualification-v2.summary.json' ? Buffer.concat([bytes, Buffer.from(' ')]) : bytes;
  } }), /Archived summary changed/u);
});
