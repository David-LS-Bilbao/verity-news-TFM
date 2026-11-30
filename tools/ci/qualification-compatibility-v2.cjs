'use strict';

// Read-only attestation for the exact Hito 4 addition to the Hito 3 manifest.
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
    } else {
      if (digest(actual) !== archived) throw Error('Qualified RAG source changed');
      unchanged++;
    }
  }

  if (unchanged !== names.length - 1 || current.planHash === APPROVED_PLAN) {
    throw Error('Unexpected qualification plan relationship');
  }
  const materialized = require('../embedding-eval/qualification-context-v2.cjs').materialize();
  if (materialized.namespace !== summary.namespace || current.models.embedding !== 'gemini-embedding-001' ||
      current.models.dimensions !== 768 || current.models.normalization !== 'L2' ||
      current.models.proposal !== 'evidence-sentences/v1' || current.models.verification !== 'evidence-prompts/v1') {
    throw Error('Qualified RAG descriptor changed');
  }
  return {
    status: 'compatible_addition_only',
    approvedPlanHash: APPROVED_PLAN,
    currentPlanHash: current.planHash,
    manifestFiles: names.length,
    unchangedFiles: unchanged,
    additiveFile: ADDED_FILE,
    addedClass: 'AnalysisInProgressError',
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
