'use strict';
const fs=require('node:fs');const {createHash}=require('node:crypto');
const {CANDIDATES,spaceId}=require('./core.cjs');const engine=require('./ledger-engine.cjs');
const {makeSpec,rankSplit}=require('./validation-protocol.cjs');
const fingerprint=text=>createHash('sha256').update(text,'utf8').digest('hex');
/** Explicit projection: golden labels, query IDs, split/family and original document IDs never enter input. */
function assembleInput(question,rankedDocuments){
 if(typeof question?.text!=='string'||!question.text.trim()||question.text.length>2000||!Array.isArray(rankedDocuments)||rankedDocuments.length>3)throw Error('Invalid evidence context');
 const sourceMap=[];
 const sources=rankedDocuments.map((doc,index)=>{
  if(typeof doc?.id!=='string'||typeof doc.text!=='string'||!doc.text.trim()||doc.text.length>2000)throw Error('Invalid evidence source');
  const id=`source-${index+1}`,sourceHash=fingerprint(doc.text);sourceMap.push({id,originalId:doc.id,sourceHash});
  return {id,text:doc.text,sourceHash};
 });
 return {input:{question:question.text,sources},sourceMap};
}
function buildCalibrationContext(dataset,review,ledger,candidateId,queryId){
 const query=dataset.queries.find(q=>q.id===queryId);
 if(!query||query.split!=='calibration')throw Error('Only calibration contexts are available to this prototype');
 const candidate=CANDIDATES.find(p=>p.id===candidateId);if(!candidate)throw Error('Explicit known retrieval candidate required');
 const spec=makeSpec(dataset,review);engine.validateLedger(spec,ledger,ledger.budgetMicrosUSD);
 if(ledger.attempts.length!==spec.maxAttempts||ledger.attempts.some(a=>a.status!=='completed'))throw Error('Complete saved embeddings required');
 const ranking=rankSplit(dataset,ledger,'calibration',candidate).find(row=>row.queryId===queryId).ranked
  .sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id)).slice(0,3);
 const docs=new Map(dataset.documents.filter(doc=>doc.split==='calibration').map(doc=>[doc.id,doc]));
 return {...assembleInput(query,ranking.map(row=>docs.get(row.id))),retrievalProfile:{candidate:candidate.id,spaceId:spaceId(candidate)}};
}
if(require.main===module){try{
 if(process.argv.length!==4)throw Error('Supply explicit candidate and calibration query');
 const file='tmp/phase3/embedding-validation-d3-validation-v2.json';if(fs.statSync(file).size>4*1024*1024)throw Error('Invalid ledger');
 const prepared=buildCalibrationContext(require('./fixtures/news-es-validation-v2.json'),require('./fixtures/news-es-validation-v2.review.json'),JSON.parse(fs.readFileSync(file,'utf8')),process.argv[2],process.argv[3]);
 console.log(JSON.stringify(prepared.input,null,2));
}catch{console.error('Only verified saved calibration contexts can be prepared. No provider request or held-out evaluation occurred.');process.exitCode=1;}}
module.exports={fingerprint,assembleInput,buildCalibrationContext};
