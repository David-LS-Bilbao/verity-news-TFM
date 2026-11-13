'use strict';
const { createHash } = require('node:crypto');
const CANDIDATES = Object.freeze([
  Object.freeze({ id: 'gemini-001-768', provider: 'google-gemini-api', model: 'gemini-embedding-001', dimensions: 768,
    documentRecipe: 'retrieval-document-v1', queryRecipe: 'retrieval-query-v1', normalization: 'l2-v1',
    inputPolicy: 'trim-utf8-max1000-v1', documentTemplate: 'title-newline-text-v1', queryTemplate: 'raw-text-v1', maxInputTokens: 2048, usdPerMillionInputTokens: 0.15 }),
  Object.freeze({ id: 'gemini-2-768', provider: 'google-gemini-api', model: 'gemini-embedding-2', dimensions: 768,
    documentRecipe: 'instruction-document-v1', queryRecipe: 'instruction-query-v1', normalization: 'l2-v1',
    inputPolicy: 'trim-utf8-max1000-v1', documentTemplate: 'title: {title} | text: {text}', queryTemplate: 'task: search result | query: {text}', maxInputTokens: 8192, usdPerMillionInputTokens: 0.20 }),
]);
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
function spaceId(profile) {
  const keys = ['provider','model','dimensions','documentRecipe','queryRecipe','normalization','inputPolicy','documentTemplate','queryTemplate'];
  for (const key of keys) if (profile[key] === undefined) throw Error('Incomplete embedding space');
  return hash(keys.map(key => [key,profile[key]]));
}
/** Constructs reviewable requests only; never sends them or reads credentials. */
function prepareRequest(candidateId, kind, input) {
  const profile=CANDIDATES.find(p=>p.id===candidateId);
  if(!profile || !['document','query'].includes(kind) || typeof input?.text!=='string' || !input.text.trim()) throw Error('Invalid embedding request');
  const text=input.text.trim(); const title=typeof input.title==='string' && input.title.trim()?input.title.trim():'none';
  let formatted=kind==='document'?title+'\n'+text:text;
  const body={model:'models/'+profile.model,outputDimensionality:profile.dimensions};
  if(profile.model==='gemini-embedding-001') body.taskType=kind==='document'?'RETRIEVAL_DOCUMENT':'RETRIEVAL_QUERY';
  else formatted=kind==='document'?`title: ${title} | text: ${text}`:`task: search result | query: ${text}`;
  if(Buffer.byteLength(formatted,'utf8')>1000) throw Error('Evaluation input exceeds fixed byte limit');
  body.content={parts:[{text:formatted}]};
  return {url:`https://generativelanguage.googleapis.com/v1beta/models/${profile.model}:embedContent`,
    body,spaceId:spaceId(profile),networkExecuted:false};
}
function validateDataset(dataset) {
  if (!dataset?.version || !Array.isArray(dataset.documents) || !dataset.documents.length || !Array.isArray(dataset.queries) || !dataset.queries.length) throw Error('Invalid evaluation dataset');
  const ids = new Set();
  for (const doc of dataset.documents) {
    if (!doc.id || ids.has(doc.id) || typeof doc.title !== 'string' || !doc.title.trim() || typeof doc.text !== 'string' || !doc.text.trim() || !doc.city || !doc.language || !/^\d{4}-\d{2}-\d{2}$/.test(doc.publishedAt)) throw Error('Invalid or duplicate document');
    ids.add(doc.id);
  }
  const queries = new Set();
  for (const query of dataset.queries) {
    if (!query.id || queries.has(query.id) || typeof query.text !== 'string' || !query.text.trim() || !Array.isArray(query.relevantIds) || new Set(query.relevantIds).size !== query.relevantIds.length) throw Error('Invalid or duplicate query');
    if (query.relevantIds.some(id => !ids.has(id) || !inScope(dataset.documents.find(doc => doc.id === id),query))) throw Error('Relevant document missing or outside query scope');
    queries.add(query.id);
  }
  return dataset;
}
function inScope(doc, query) {
  return (!query.city || query.city === doc.city) && (!query.language || query.language === doc.language) && (!query.minDate || doc.publishedAt >= query.minDate);
}
function plan(dataset) {
  validateDataset(dataset);
  const texts = dataset.documents.length + dataset.queries.length;
  const requests=[];
  for(const candidate of CANDIDATES) {
    dataset.documents.forEach(doc=>requests.push([candidate.id,'document',doc.id,prepareRequest(candidate.id,'document',doc).body]));
    dataset.queries.forEach(query=>requests.push([candidate.id,'query',query.id,prepareRequest(candidate.id,'query',query).body]));
  }
  return { datasetVersion: dataset.version, datasetHash: hash(dataset), requestsHash:hash(requests), documents: dataset.documents.length,
    queries: dataset.queries.length, pricingCheckedAt: '2026-11-12', currency: 'USD',
    candidates: CANDIDATES.map(profile => ({ ...profile, spaceId:spaceId(profile), maxAttempts:texts,
      reservedInputTokens:texts*profile.maxInputTokens,
      perAttemptReservationMicrosUSD:Math.ceil(profile.maxInputTokens*profile.usdPerMillionInputTokens),
      reservedCostUSD:texts*Math.ceil(profile.maxInputTokens*profile.usdPerMillionInputTokens)/1e6 })),
    maxAttempts:texts*CANDIDATES.length, retries:0, networkExecuted:false, applicationIndexChanged:false,
    requiresApprovedBudget:true, thresholdStatus:'proposed-not-approved',
    proposedThresholds:{recallAt3:0.9,mrrAt3:0.85,negativeAbstention:0.95,outOfScopeResults:0} };
}
function score(dataset, predictions, k=3) {
  validateDataset(dataset);
  if (!Number.isInteger(k) || k<1 || k>50) throw Error('Invalid top-k');
  if (predictions?.datasetHash !== hash(dataset) || !Array.isArray(predictions.rows) || predictions.rows.length !== dataset.queries.length || !predictions.system) throw Error('Prediction dataset mismatch');
  const docs = new Map(dataset.documents.map(doc => [doc.id,doc]));
  const rows = new Map();
  for (const row of predictions.rows) {
    if (!row.queryId || rows.has(row.queryId) || !Array.isArray(row.ids) || new Set(row.ids).size !== row.ids.length || row.ids.some(id => !docs.has(id)) || typeof row.abstained !== 'boolean' || (row.abstained && row.ids.length)) throw Error('Invalid predictions');
    rows.set(row.queryId,row);
  }
  let recall=0,mrr=0,positive=0,negative=0,rejected=0,outOfScope=0;
  const perQuery=[];
  for (const query of dataset.queries) {
    const row=rows.get(query.id); if (!row) throw Error('Missing prediction');
    const top=row.ids.slice(0,k); outOfScope+=top.filter(id=>!inScope(docs.get(id),query)).length;
    let r=null,rr=null;
    if (query.relevantIds.length) {
      positive++;r=top.filter(id=>query.relevantIds.includes(id)).length/query.relevantIds.length;
      const first=top.findIndex(id=>query.relevantIds.includes(id));rr=first<0?0:1/(first+1);recall+=r;mrr+=rr;
    } else {negative++;if(row.abstained)rejected++;}
    perQuery.push({queryId:query.id,recall:r,reciprocalRank:rr,abstained:row.abstained});
  }
  return {datasetHash:hash(dataset),system:predictions.system,k,answerable:positive,unanswerable:negative,
    recall:positive?recall/positive:null,mrr:positive?mrr/positive:null,
    negativeAbstention:negative?rejected/negative:null,outOfScopeResults:outOfScope,
    semanticQualityCertified:false,perQuery};
}
const stop=new Set('a al algo como con cual cuando de del el ella en es esta este ha hay la las lo los mas no o para por que se si sin su sus un una y'.split(' '));
function tokens(text) {return (text.toLowerCase().normalize('NFKD').replace(/\p{M}/gu,'').match(/[\p{L}\p{N}]+/gu)||[]).filter(x=>!stop.has(x));}
function lexicalBaseline(dataset, threshold=0.1) {
  validateDataset(dataset);
  if (!Number.isFinite(threshold) || threshold<0 || threshold>1) throw Error('Invalid lexical threshold');
  const texts=dataset.documents.map(doc=>tokens(doc.title+' '+doc.text));
  const df=new Map();for(const text of texts)for(const term of new Set(text))df.set(term,(df.get(term)||0)+1);
  const vector=terms=>{const counts=new Map();for(const term of terms) counts.set(term,(counts.get(term)||0)+1);
    return new Map([...counts].map(([term,tf])=>[term,tf*(Math.log((1+texts.length)/(1+(df.get(term)||0)))+1)]));};
  const vectors=texts.map(vector);
  const cosine=(a,b)=>{let dot=0,aa=0,bb=0;for(const[t,w]of a){dot+=w*(b.get(t)||0);aa+=w*w;}for(const w of b.values())bb+=w*w;return aa&&bb?dot/Math.sqrt(aa*bb):0;};
  return {datasetHash:hash(dataset),system:'lexical-tfidf-local-v1',threshold,
    rows:dataset.queries.map(query=>{const q=vector(tokens(query.text));
      const ids=dataset.documents.map((doc,i)=>({doc,score:cosine(q,vectors[i])})).filter(x=>inScope(x.doc,query)&&x.score>threshold)
        .sort((a,b)=>b.score-a.score||a.doc.id.localeCompare(b.doc.id)).map(x=>x.doc.id);
      return {queryId:query.id,ids,abstained:!ids.length};})};
}
/** Conservative reservation accounting, not billing evidence. No implicit retries. */
class AttemptBudget {
  constructor({maxAttempts,maxCostMicrosUSD}) {
    if(!Number.isSafeInteger(maxAttempts)||maxAttempts<1||!Number.isSafeInteger(maxCostMicrosUSD)||maxCostMicrosUSD<1)throw Error('Invalid budget');
    this.maxAttempts=maxAttempts;this.maxCostMicrosUSD=maxCostMicrosUSD;this.attempts=0;this.reservedMicrosUSD=0;
  }
  reserve(costMicrosUSD) {
    if(!Number.isSafeInteger(costMicrosUSD)||costMicrosUSD<1)throw Error('Invalid attempt reservation');
    if(this.attempts>=this.maxAttempts||this.reservedMicrosUSD+costMicrosUSD>this.maxCostMicrosUSD)throw Error('Evaluation budget exhausted');
    this.attempts++;this.reservedMicrosUSD+=costMicrosUSD;
    // Reservations are never refunded on timeout/failure: the provider may have billed.
    return {attempt:this.attempts,reservedMicrosUSD:this.reservedMicrosUSD};
  }
}
module.exports={CANDIDATES,hash,spaceId,prepareRequest,validateDataset,inScope,plan,score,lexicalBaseline,AttemptBudget};
