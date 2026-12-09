'use strict';

// Read-only attestation for the reviewed editorial addition and dependency patches.
// This does not alter the original qualification or authorize a replay or provider call.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const qualification = require('../embedding-eval/qualification-run-v2.cjs');

const ROOT = path.resolve(__dirname, '../..');
const SUMMARY = 'tools/embedding-eval/results/qualification-v2.summary.json';
const SUMMARY_SHA = '8f44c31776381f9e51e6791426c63c37f7317a26da557bcf1e5e9451e604075b';
const APPROVED_PLAN = 'b4679c23362eb5f1c8871a55d15921287ccdf45c2f461f3a9c2600fc15c21c83';
const ADDED_FILE = 'backend/src/domain/errors/domain.error.ts';
const LOCK_FILE = 'backend/package-lock.json';
const PACKAGE_FILE = 'backend/package.json';
const HISTORIC_PACKAGE_SHA = '52876d7585c364acf8a154c26f087af0f46929b47b1eb271940e3eab74e7c264';
const NODE_RESTORATIONS = Object.freeze([
  ['effect', [
    ['"version": "3.22.1"', '"version": "3.20.0"'],
    ['effect-3.22.1.tgz', 'effect-3.20.0.tgz'],
    ['sha512-TNoXushmPOBAjJlthF5d2QwnX2xBPEtcNJr5XKNKbRLbDvBcOYkXlYDfvGfSA0zriwLFuCll5MDtNMAdZL17PQ==', 'sha512-qMLfDJscrNG8p/aw+IkT9W7fgj50Z4wG5bLBy0Txsxz8iUHjDIkOgO3SV0WZfnQbNG2VJYb0b+rDLMrhM4+Krw=='],
  ]],
  ['cross-spawn', [
    ['"version": "7.1.1"', '"version": "7.0.6"'],
    ['cross-spawn-7.1.1.tgz', 'cross-spawn-7.0.6.tgz'],
    ['sha512-5C1f5EJPk6MZcJQRmWrfv8T5Vo+9H/OIZTOJdrTAZlmQDeMdmZxMQD6IHJMkvmF253SajbDvJ8UHJy3xjj9tyA==', 'sha512-uV2QOWP2nWzsy2aMp8aRibhi9dlzF5Hgh5SHaB9OiTGEyDTiJJyx0uy51QXdyWbtAHNua4XJzUKca3OzKUd3vA=='],
  ]],
  ['websocket-driver', [
    ['"version": "0.8.3"', '"version": "0.7.5"'],
    ['websocket-driver-0.8.3.tgz', 'websocket-driver-0.7.5.tgz'],
    ['sha512-p8+UX0d2H+gKfbaHOhr201sNQ/+vmkCULSGqRJp5pOxzOG8KKGnbuzqDuhoPqnKNC/vgM1c0COdMKSTjasDNpA==', 'sha512-ZL2+3c7kMBdIRCMz6l8jQMHyGVxj+UL+xVk74Ombiciboca8rHa15L86B19E5oh1pL9Ii/uj54gtsIrZGMo6zA=='],
    ['"websocket-extensions": ">=0.2.0"', '"websocket-extensions": ">=0.1.1"'],
    ['"node": ">=0.10.0"', '"node": ">=0.8.0"'],
  ]],
  ['websocket-extensions', [
    ['"version": "0.3.0"', '"version": "0.1.4"'],
    ['websocket-extensions-0.3.0.tgz', 'websocket-extensions-0.1.4.tgz'],
    ['sha512-BPYQfFy0QTIibncavBZWTnHn1SpJzq1f+2u6qPN6SnoaTwKNV5U/PKhgddcmGdPZuPnXXw41AYi0u8BqOkbEbA==', 'sha512-OqedPIGOfsDlo31UNwYbCFMSaO9m9G/0faIHj5/dZFDMFqPTcx6UwqyOy3COEaEOg/9VsGIpdqn62W5KhoKSpg=='],
    ['"node": ">=0.10.0"', '"node": ">=0.8.0"'],
  ]],
]);
function restoreReviewedNode(lock, name, substitutions) {
  const marker = `    "node_modules/${name}": {`;
  const start = lock.indexOf(marker);
  if (start < 0 || lock.indexOf(marker, start + marker.length) >= 0) throw Error('Unexpected dependency lock change');
  const endMatch = /\r?\n    \},/u.exec(lock.slice(start));
  if (!endMatch) throw Error('Unexpected dependency lock change');
  const end = start + endMatch.index + endMatch[0].length;
  let node = lock.slice(start, end);
  for (const [current, archived] of substitutions) {
    if (node.split(current).length !== 2) throw Error('Unexpected dependency lock change');
    node = node.replace(current, archived);
  }
  return lock.slice(0, start) + node + lock.slice(end);
}
function assertReviewedDependencyPatches(read, archivedLockSha) {
  const manifest = read(PACKAGE_FILE).toString('utf8');
  const withoutOverride = manifest.replace(/,\r?\n  "overrides": \{\r?\n    "effect": "3\.22\.1",\r?\n    "cross-spawn": "7\.1\.1",\r?\n    "websocket-driver": "0\.8\.3"\r?\n  \}/u, '');
  if (withoutOverride === manifest || digest(Buffer.from(withoutOverride, 'utf8')) !== HISTORIC_PACKAGE_SHA) {
    throw Error('Unexpected backend package change');
  }
  let restored = read(LOCK_FILE).toString('utf8');
  for (const [name, substitutions] of NODE_RESTORATIONS) {
    restored = restoreReviewedNode(restored, name, substitutions);
  }
  if (digest(Buffer.from(restored, 'utf8')) !== archivedLockSha) throw Error('Unexpected dependency lock change');
}
const ADDITION = /export class AnalysisInProgressError extends DomainError \{\r?\n  constructor\(\) \{\r?\n    super\('Ya hay una actualización en curso para esta noticia\. Vuelve a intentarlo en unos segundos\.',\r?\n      409, 'ANALYSIS_IN_PROGRESS'\);\r?\n  \}\r?\n\}\r?\n\r?\n/u;
const digest = bytes => crypto.createHash('sha256').update(bytes).digest('hex');

function assess({ root = ROOT, read = file => fs.readFileSync(path.join(root, file)) } = {}) {
  const raw = read(SUMMARY);
  if (digest(raw) !== SUMMARY_SHA) throw Error('Archived summary changed');
  const summary = JSON.parse(raw.toString('utf8'));
  if (summary.planHash !== APPROVED_PLAN || summary.status !== 'passed_limited_synthetic' ||
      summary.metrics?.calibration?.passed !== true || summary.metrics?.validation?.passed !== true ||
      summary.metrics?.calibration?.search?.passed !== true || summary.metrics?.validation?.search?.passed !== true) {
    throw Error('Archived qualification is not the reviewed passed result');
  }

  const current = qualification.plan(root);
  qualification.assertCurrent(current, root);
  const names = qualification.FILES;
  if (names.length !== summary.manifest?.length || names.length !== current.manifest.length ||
      new Set(names).size !== names.length || summary.manifest.some((row, i) => row.file !== names[i]) ||
      current.manifest.some((row, i) => row.file !== names[i])) {
    throw Error('Qualification manifest changed');
  }

  let unchanged = 0;
  for (let i = 0; i < names.length; i++) {
    const file = names[i], actual = read(file), archived = summary.manifest[i].sha256;
    if (digest(actual) !== current.manifest[i].sha256) throw Error('Source changed during compatibility check');
    if (file === ADDED_FILE) {
      const source = actual.toString('utf8');
      if (source.match(/export class AnalysisInProgressError/gu)?.length !== 1 || !ADDITION.test(source) ||
          digest(Buffer.from(source.replace(ADDITION, ''), 'utf8')) !== archived) {
        throw Error('Unexpected domain error change');
      }
    } else if (file === LOCK_FILE) {
      assertReviewedDependencyPatches(read, archived);
    } else {
      if (digest(actual) !== archived) throw Error('Qualified RAG source changed');
      unchanged++;
    }
  }

  if (unchanged !== names.length - 2 || current.planHash === APPROVED_PLAN) {
    throw Error('Unexpected qualification plan relationship');
  }
  const materialized = require('../embedding-eval/qualification-context-v2.cjs').materialize();
  if (materialized.namespace !== summary.namespace || current.models.embedding !== 'gemini-embedding-001' ||
      current.models.dimensions !== 768 || current.models.normalization !== 'L2' ||
      current.models.proposal !== 'evidence-sentences/v1' || current.models.verification !== 'evidence-prompts/v1') {
    throw Error('Qualified RAG descriptor changed');
  }
  return {
    status: 'compatible_reviewed_deltas',
    approvedPlanHash: APPROVED_PLAN,
    currentPlanHash: current.planHash,
    manifestFiles: names.length,
    unchangedFiles: unchanged,
    additiveFile: ADDED_FILE,
    addedClass: 'AnalysisInProgressError',
    dependencyPatch: 'effect 3.20.0 -> 3.22.1, cross-spawn 7.0.6 -> 7.1.1, websocket-driver 0.7.5 -> 0.8.3 and websocket-extensions 0.1.4 -> 0.3.0',
    namespace: materialized.namespace,
    qualificationRerun: false,
    sqlReplay: false,
    newProviderCalls: 0,
  };
}

if (require.main === module) {
  if (process.argv.length !== 3 || process.argv[2] !== 'check') {
    console.error('Use check for a read-only compatibility assessment.');
    process.exitCode = 1;
  } else {
    try { console.log(JSON.stringify(assess())); }
    catch { console.error('Qualification compatibility refused.'); process.exitCode = 1; }
  }
}

module.exports = { assess };
