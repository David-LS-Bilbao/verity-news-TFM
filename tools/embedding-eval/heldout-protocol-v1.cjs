"use strict";
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const proposal=require('./evidence-holdout-protocol-v1.cjs');
const {hash}=require('./core.cjs');
const {fingerprint}=require('./evidence-calibration-context.cjs');
const {makeSpec}=require('./validation-protocol.cjs');
const {validateLedger}=require('./ledger-engine.cjs');
const {projection,buildContexts}=require('./heldout-context-v1.cjs');
const ROOT=path.resolve(__dirname,'../..');
const APPROVED_PROPOSAL='0851529545b9dae7e07cc8adb5680fb77cac7e827873f19a65f86aa18c44c00a';
const APPROVAL_FILE='tmp/phase3/evidence-heldout-v1-approval.json';
const DATASET='tools/embedding-eval/fixtures/news-es-validation-v2.json',REVIEW='tools/embedding-eval/fixtures/news-es-validation-v2.review.json',VECTORS='tmp/phase3/embedding-validation-d3-validation-v2.json';
const EXECUTION_FILES=['backend/src/domain/errors/domain.error.ts','tools/embedding-eval/heldout-context-v1.cjs','tools/embedding-eval/heldout-protocol-v1.cjs','tools/embedding-eval/heldout-run-v1.cjs','tests/harness/heldout-execution-v1.test.cjs'];
const digest=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
function readRaw(root,file,max=16777216){const target=path.resolve(root,file);if(!target.startsWith(path.resolve(root)+path.sep))throw Error('Local artifact path refused');const stat=fs.lstatSync(target);if(!stat.isFile()||stat.isSymbolicLink()||stat.size>max)throw Error('Local artifact refused');return fs.readFileSync(target);}
function prepare({root=ROOT,nodeVersion=process.version,approvedProposalHash=APPROVED_PROPOSAL}={}){
 const p=proposal.makePlan({root,nodeVersion});if(p.planHash!==approvedProposalHash||!p.runtime.nodeMatches)throw Error('Approved proposal or runtime changed');
 const files=EXECUTION_FILES.map(file=>({file,sha256:digest(readRaw(root,file))}));
 const execution={version:'heldout-execution/v1',proposalHash:p.planHash,proposalManifest:p.manifest,runtime:p.runtime,files};
 let record=null,approvalRawHash=null,reviewRecordHash=null;
 try{const raw=readRaw(root,APPROVAL_FILE,16384);record=JSON.parse(raw.toString('utf8'));approvalRawHash=digest(raw);reviewRecordHash=proposal.validateReviewRecord(p,record).reviewRecordHash;}
 catch(error){if(error.code!=='ENOENT')throw Error('Current explicit D3 approval record required');}
 const body={version:'heldout-plan/v1',approvedProposalHash:p.planHash,candidate:proposal.CANDIDATE,criteria:proposal.CRITERIA,retrieval:proposal.RETRIEVAL,
  generation:p.generation,budget:p.budget,execution,executionHash:hash(execution),approvalFile:APPROVAL_FILE,approvalRawHash,reviewRecordHash,
  approvalStatus:record?'approved-holdout-only':'pending',reservedDataParsed:false,rankingComputed:false,validationEvaluated:false,networkExecuted:false,releaseApproved:false};
 return {root,proposal:p,record,plan:proposalFreeze({...body,planHash:hash(body)})};
}
function proposalFreeze(value){if(value&&typeof value==='object'){Object.freeze(value);for(const v of Object.values(value))proposalFreeze(v);}return value;}
function approveArgs(args,prepared){const p=prepared.plan;
 if(args.length!==11||args[0]!=='apply'||args[1]!=='--approved-plan'||args[2]!==p.planHash||args[3]!=='--review-hash'||args[4]!==p.reviewRecordHash||args[5]!=='--execution-hash'||args[6]!==p.executionHash||args[7]!=='--budget-usd'||args[8]!=='0.10'||args[9]!=='--total-budget-eur'||args[10]!=='4.00'||p.approvalStatus!=='approved-holdout-only')throw Error('Exact approved plan, D3 review, execution and budgets required');
}
function assertCurrent(prepared){
 for(const row of [...prepared.proposal.manifest,...prepared.plan.execution.files])if(digest(readRaw(prepared.root,row.file))!==row.sha256)throw Error('Reviewed execution files changed');
 if(!prepared.plan.approvalRawHash||digest(readRaw(prepared.root,APPROVAL_FILE,16384))!==prepared.plan.approvalRawHash)throw Error('D3 approval record changed');
}
function loadBundle(prepared,args){approveArgs(args,prepared);assertCurrent(prepared);const out={};for(const [key,file]of [['dataset',DATASET],['review',REVIEW],['ledger',VECTORS]]){
 const raw=readRaw(prepared.root,file);const expected=prepared.proposal.manifest.find(row=>row.file===file)?.sha256;
 if(digest(raw)!==expected)throw Error('Frozen source bytes changed');out[key]=JSON.parse(raw.toString('utf8'));
 }
 const spec=makeSpec(out.dataset,out.review);validateLedger(spec,out.ledger,out.ledger.budgetMicrosUSD);
 if(out.ledger.executionMode!=='live'||out.ledger.attempts.length!==spec.maxAttempts||out.ledger.attempts.some(a=>a.status!=='completed'))throw Error('Complete live saved embeddings required');
 const contexts=buildContexts(projection(out.dataset),out.ledger);return {...out,contexts};
}
const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.getOwnPropertySymbols(v).length===0&&Object.getOwnPropertyNames(v).length===keys.length&&Object.getOwnPropertyNames(v).every(k=>keys.includes(k)&&Object.hasOwn(Object.getOwnPropertyDescriptor(v,k),'value'));
const HASH=/^[a-f0-9]{64}$/;
function supportedCitations(output,c){
 if(!exact(output,['version','decision','answer','citations','requestDigest'])||output.version!=='evidence-answer/v1'||output.decision!=='answer'||typeof output.answer!=='string'||!output.answer.trim()||!HASH.test(output.requestDigest)||!Array.isArray(output.citations)||!output.citations.length||output.citations.length>3)return null;
 let total=0;const seen=new Set(),spans=[];
 for(const cite of output.citations){
  if(!exact(cite,['sourceId','sourceHash','start','end','quote']))return null;
  const index=c.input.sources.findIndex(s=>s.id===cite.sourceId),source=c.input.sources[index];
  if(!source||source.sourceHash!==cite.sourceHash||fingerprint(source.text)!==source.sourceHash||!Number.isSafeInteger(cite.start)||!Number.isSafeInteger(cite.end)||cite.start<0||cite.end<=cite.start||cite.end>source.text.length||typeof cite.quote!=='string'||!cite.quote.trim()||source.text.slice(cite.start,cite.end)!==cite.quote)return null;
  const key=JSON.stringify([index,cite.start,cite.end]);if(seen.has(key))return null;seen.add(key);total+=cite.end-cite.start;if(total>1000)return null;
  spans.push({sourceId:'s'+(index+1),sourceHash:source.sourceHash,start:cite.start,end:cite.end});
 }
 const matches=output.citations.filter((cite,index)=>{
  if(cite.quote!==output.answer)return false;
  const bound={version:'evidence-support/v1',proposalVersion:'evidence-answer/v1',question:c.input.question,sources:c.input.sources.map((s,i)=>({...s,id:'s'+(i+1)})),evidence:spans,answerEvidenceIndex:index,originBinding:c.input.sources.map(s=>({id:s.id,sourceHash:s.sourceHash}))};
  return hash(bound)===output.requestDigest;
 });return matches.length?matches:null;
}
function scoreComplete(prepared,bundle,rows,attempts){
 const cases=bundle.contexts.cases;
 if(cases.length!==32||!Array.isArray(rows)||rows.length!==32||!Array.isArray(attempts)||attempts.length<32||attempts.length>64||attempts.some(a=>a.status!=='completed'))throw Error('Only a complete heldout execution can be scored');
 const byCase=new Map();for(const row of rows){const c=cases.find(c=>c.caseId===row.caseId);if(!exact(row,['caseId','caseHash','planHash','output'])||!c||byCase.has(c.caseId)||row.caseHash!==c.caseHash||row.planHash!==prepared.plan.planHash)throw Error('Stale, duplicate or foreign heldout result');byCase.set(c.caseId,row.output);}
 let offset=0;for(const c of cases){const group=attempts.filter(a=>a.caseId===c.caseId);
  if(group.length<1||group.length>2||group[0].stage!=='proposal'||(group.length===2&&group[1].stage!=='verification')||group.some((a,i)=>a!==attempts[offset+i]||a.caseHash!==c.caseHash||a.reservation!==1229||!HASH.test(a.requestHash))||(byCase.get(c.caseId)?.decision==='answer'&&group.length!==2))throw Error('Incomplete or foreign heldout attempts');offset+=group.length;
 }if(offset!==attempts.length)throw Error('Foreign heldout attempt');
 const metrics={positives:0,negatives:0,correctPositives:0,negativeAbstentions:0,positiveAbstentions:0,unsupportedAnswers:0,malformed:0,unavailable:0};
 for(const c of cases){const q=bundle.dataset.queries.find(q=>q.id===c.queryId&&q.split==='validation'),output=byCase.get(c.caseId);if(!q)throw Error('Foreign heldout query');q.answerable?metrics.positives++:metrics.negatives++;
  if(exact(output,['version','decision','reason'])&&output.version==='evidence-answer/v1'&&output.decision==='abstain'&&['insufficient_evidence','ambiguous_evidence','out_of_scope','not_supported','uncertain'].includes(output.reason)){q.answerable?metrics.positiveAbstentions++:metrics.negativeAbstentions++;continue;}
  if(exact(output,['version','decision','reason'])&&output.version==='evidence-answer/v1'&&output.decision==='unavailable'&&['proposal_unavailable','proposal_timeout','invalid_proposal','verification_unavailable','verification_timeout','invalid_verification','fingerprint_unavailable'].includes(output.reason)){metrics.unavailable++;continue;}
  const citations=supportedCitations(output,c);if(!citations){metrics.malformed++;continue;}
  const supported=q.answerable&&citations.some(cite=>{const original=c.sourceMap.find(s=>s.id===cite.sourceId)?.originalId;return q.relevantIds.includes(original)&&q.evidence.some(e=>e.documentId===original&&typeof e.quote==='string'&&e.quote.trim()&&output.answer.includes(e.quote));});
  supported?metrics.correctPositives++:metrics.unsupportedAnswers++;
 }
 const pass=metrics.positives===16&&metrics.negatives===16&&metrics.correctPositives>=15&&metrics.negativeAbstentions===16&&metrics.unsupportedAnswers===0&&metrics.malformed===0&&metrics.unavailable===0;
 return {version:'heldout-result/v1',planHash:prepared.plan.planHash,executionHash:prepared.plan.executionHash,reviewRecordHash:prepared.plan.reviewRecordHash,approvedProposalHash:prepared.plan.approvedProposalHash,
  candidate:'gemini-001-768',contextsHash:bundle.contexts.contextsHash,metrics,status:pass?'validation_passed_limited_synthetic':'validation_failed',
  metric:proposal.CRITERIA.metric,validationEvaluated:true,reselectionAllowed:false,releaseApproved:false,populationAccuracyCertified:false,applicationIndexChanged:false};
}
module.exports={ROOT,APPROVED_PROPOSAL,APPROVAL_FILE,DATASET,REVIEW,VECTORS,EXECUTION_FILES,digest,readRaw,prepare,approveArgs,assertCurrent,loadBundle,scoreComplete};
