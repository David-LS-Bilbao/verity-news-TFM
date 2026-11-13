"use strict";
// Plan-only: reserved corpus, labels and saved vectors are hashed as opaque bytes.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {CANDIDATES,spaceId}=require('./core.cjs');
const {PROFILE,RESERVATION}=require('./evidence-transport-v3.cjs');
const {AUTHORIZATION_ID,CAP_MICROS_EUR,microsEurReservation}=require('../test-budget/guard.cjs');
const ROOT=path.resolve(__dirname,'../..');
function freeze(value){if(value&&typeof value==='object'){Object.freeze(value);for(const item of Object.values(value))freeze(item);}return value;}
const digest=value=>crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
const rawDigest=value=>crypto.createHash('sha256').update(value).digest('hex');
const CANDIDATE=freeze(structuredClone(CANDIDATES.find(p=>p.id==='gemini-001-768')));
const CRITERIA=freeze({cases:32,positives:16,negatives:16,minCorrectPositives:15,minNegativeAbstentions:16,
 maxUnsupportedAnswers:0,maxMalformed:0,maxUnavailable:0,
 metric:'full-reference-literal-coverage-proxy-not-semantic-certification',humanQualityReviewRequired:true});
const RETRIEVAL=freeze({candidate:CANDIDATE.id,spaceId:spaceId(CANDIDATE),dimensions:768,normalization:'l2-v1',
 split:'validation',k:3,ranking:'saved-vector-dot-product-desc',tieBreak:'id.localeCompare-ascending-as-calibration',
 scope:['same-split-documents','city-if-present','language-if-present','minDate-inclusive-if-present'],
 scoreThreshold:null,thresholdPolicy:'no-new-similarity-threshold-evidence-abstention-as-calibration',
 recipeSource:'tools/embedding-eval/evidence-calibration-context.cjs',newEmbeddingsAllowed:false,reselectionAllowed:false});
const FILES=Object.freeze([
 'tools/embedding-eval/fixtures/news-es-validation-v2.json','tools/embedding-eval/fixtures/news-es-validation-v2.review.json',
 'tmp/phase3/embedding-validation-d3-validation-v2.json','tools/embedding-eval/results/evidence-v3-calibration.summary.json',
 'tools/embedding-eval/core.cjs','tools/embedding-eval/validation-protocol.cjs','tools/embedding-eval/ledger-engine.cjs',
 'tools/embedding-eval/analyze-saved.cjs','tools/embedding-eval/evidence-protocol.cjs','tools/embedding-eval/evidence-run.cjs',
 'tools/embedding-eval/evidence-calibration-context.cjs','tools/embedding-eval/evidence-transport.cjs',
 'tools/embedding-eval/evidence-transport-v3.cjs','tools/embedding-eval/evidence-session-v3.cjs',
 'tools/embedding-eval/evidence-diagnostic-v3.cjs','tools/embedding-eval/evidence-calibration-v3.cjs','tools/test-budget/guard.cjs',
 'backend/src/infrastructure/external/gemini-evidence.adapter.ts','backend/src/application/use-cases/answer-from-evidence.usecase.ts',
 'backend/src/domain/services/evidence-answer.interface.ts','backend/src/infrastructure/security/sha256-evidence-fingerprinter.ts',
 'backend/tsconfig.json','backend/package.json','backend/package-lock.json',
 'backend/node_modules/ts-node/package.json','backend/node_modules/typescript/package.json',
 'tools/embedding-eval/evidence-holdout-v1.cjs','tools/embedding-eval/evidence-holdout-protocol-v1.cjs',
 'tests/harness/evidence-holdout-v1.test.cjs','docs/specs/verity-ecosystem/v2-rag-validation-proposal.md']);
function rawFile(root,file){const absolute=path.resolve(root,file),base=path.resolve(root)+path.sep;
 if(!absolute.startsWith(base))throw Error('Manifest path refused');
 const stat=fs.lstatSync(absolute);if(!stat.isFile()||stat.isSymbolicLink()||stat.size>16777216)throw Error('Manifest file refused');
 return fs.readFileSync(absolute);
}
function packageVersion(raw){const value=JSON.parse(raw.toString('utf8'));if(typeof value.version!=='string'||!/^\d+\.\d+\.\d+$/.test(value.version))throw Error('Runtime package version refused');return value.version;}
function makePlan({root=ROOT,nodeVersion=process.version}={}){
 const bytes=new Map(FILES.map(file=>[file,rawFile(root,file)]));
 const runtime={requiredNode:'v24.11.0',observedNode:nodeVersion,nodeMatches:nodeVersion==='v24.11.0',
  tsNode:packageVersion(bytes.get('backend/node_modules/ts-node/package.json')),
  typescript:packageVersion(bytes.get('backend/node_modules/typescript/package.json')),
  locale:Intl.Collator().resolvedOptions().locale,icuVersion:process.versions.icu,
  manifestHashAlgorithm:'sha256-raw-bytes/v1',planHashEncoding:'sha256-JSON.stringify-insertion-order/v1'};
 const maxAttempts=64,maxReservationMicrosEUR=microsEurReservation(RESERVATION)*maxAttempts;
 if(RESERVATION!==1229||maxReservationMicrosEUR!==98368||CAP_MICROS_EUR!==4000000)throw Error('Reviewed reservation policy changed');
 const body={version:'evidence-holdout-proposal/v1',implementation:'plan-only-no-apply',candidate:CANDIDATE,
  candidateStatus:'proposed-frozen-pending-explicit-D3-approval',candidateHash:digest(CANDIDATE),criteria:CRITERIA,criteriaHash:digest(CRITERIA),
  retrieval:RETRIEVAL,retrievalHash:digest(RETRIEVAL),generation:PROFILE,
  budget:{authorizationId:AUTHORIZATION_ID,cumulativeCapMicrosEUR:CAP_MICROS_EUR,maxAttempts,maxBudgetMicrosUSD:100000,
   reservationPerAttemptMicrosUSD:RESERVATION,maxReservationMicrosUSD:RESERVATION*maxAttempts,maxReservationMicrosEUR,
   canonicalGuard:'tools/test-budget/guard.cjs',resetAllowed:false,refundAllowed:false,retries:0,resumeAllowed:false,
   fullReservationRetainedOnUnknownCost:true,newEmbeddingRequests:0},
  manifest:FILES.map(file=>({file,sha256:rawDigest(bytes.get(file))})),runtime,
  approval:{D3Selection:'pending',D3Thresholds:'pending',reviewedPlanHashRequired:true,explicitCandidateRequired:true,reviewRecordHashRequired:true,
   productionCutApproved:false,productActivationApproved:false},
  networkExecuted:false,budgetStateRead:false,budgetStateChanged:false,reservedDataParsed:false,
  rankingComputed:false,qualityEvaluated:false,validationEvaluated:false,applicationIndexChanged:false,releaseApproved:false};
 return freeze({...body,planHash:digest(body)});
}
function validateReviewRecord(plan,record){
 const expected=['decision','planHash','candidate','criteriaHash','retrievalHash','budgetUSD','cumulativeBudgetEUR','scope'];
 if(!record||typeof record!=='object'||Array.isArray(record)||Object.getOwnPropertySymbols(record).length||
  Object.getOwnPropertyNames(record).length!==expected.length||expected.some(k=>!Object.hasOwn(record,k)||!Object.hasOwn(Object.getOwnPropertyDescriptor(record,k),'value'))||
  record.decision!=='approved-D3-holdout-only'||record.planHash!==plan.planHash||record.candidate!==CANDIDATE.id||
  record.criteriaHash!==plan.criteriaHash||record.retrievalHash!==plan.retrievalHash||record.budgetUSD!=='0.10'||record.cumulativeBudgetEUR!=='4.00'||record.scope!=='one-heldout-evaluation-no-production-cut')throw Error('Explicit current D3 review record required');
 if(!plan.runtime.nodeMatches)throw Error('Exact reviewed Node runtime required');
 return freeze({reviewRecordHash:digest(record),planHash:plan.planHash,executionEnabled:false});
}
module.exports={ROOT,FILES,CANDIDATE,CRITERIA,RETRIEVAL,makePlan,validateReviewRecord};
