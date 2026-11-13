"use strict";
const {CANDIDATES,hash,spaceId,inScope}=require('./core.cjs');
const {assembleInput}=require('./evidence-calibration-context.cjs');
const PROFILE=CANDIDATES.find(p=>p.id==='gemini-001-768');
const freeze=value=>{if(value&&typeof value==='object'){Object.freeze(value);for(const v of Object.values(value))freeze(v);}return value;};
function projection(dataset){return {
 documents:dataset.documents.map(d=>({id:d.id,text:d.text,split:d.split,city:d.city,language:d.language,publishedAt:d.publishedAt})),
 queries:dataset.queries.map(q=>({id:q.id,text:q.text,split:q.split,city:q.city,language:q.language,minDate:q.minDate})),
};}
function exact(value,keys){return value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).sort().join(',')===[...keys].sort().join(',');}
function buildContexts(data,ledger){
 if(!exact(data,['documents','queries'])||!Array.isArray(data.documents)||!Array.isArray(data.queries)||data.documents.length!==32||data.queries.length!==64)throw Error('Invalid retrieval projection');
 const ids=new Set();for(const [rows,keys]of [[data.documents,['id','text','split','city','language','publishedAt']],[data.queries,['id','text','split','city','language','minDate']]])for(const row of rows){
  if(!exact(row,keys)||typeof row.id!=='string'||ids.has(row.id)||typeof row.text!=='string'||!row.text.trim()||row.text.length>2000||!['calibration','validation'].includes(row.split))throw Error('Invalid or labeled retrieval item');ids.add(row.id);
 }
 const docs=data.documents.filter(d=>d.split==='validation'),queries=data.queries.filter(q=>q.split==='validation');
 if(docs.length!==16||queries.length!==32)throw Error('Invalid heldout scope');
 function vector(kind,id){const v=ledger?.vectors?.[PROFILE.id+':'+kind+':'+id];if(!Array.isArray(v)||v.length!==768||v.some(x=>!Number.isFinite(x)))throw Error('Saved selected-space vector required');const norm=Math.hypot(...v);if(!Number.isFinite(norm)||Math.abs(norm-1)>1e-6)throw Error('Saved selected-space vector required');return v;}
 const savedDocs=new Map(docs.map(d=>[d.id,vector('document',d.id)]));
 const cases=queries.map((q,index)=>{
  const query=vector('query',q.id);
  const ranked=docs.filter(d=>inScope(d,q)).map(d=>({doc:d,score:query.reduce((sum,v,i)=>sum+v*savedDocs.get(d.id)[i],0)}))
   .sort((a,b)=>b.score-a.score||a.doc.id.localeCompare(b.doc.id)).slice(0,3);
  if(ranked.length!==3)throw Error('Three scoped evidence sources required');
  const prepared=assembleInput(q,ranked.map(r=>r.doc));
  const body={caseId:'heldout:c'+String(index+1).padStart(2,'0'),candidate:PROFILE.id,queryId:q.id,input:prepared.input,sourceMap:prepared.sourceMap};
  return {...body,caseHash:hash(body)};
 });
 return freeze({candidate:PROFILE.id,spaceId:spaceId(PROFILE),contextsHash:hash(cases),cases});
}
module.exports={PROFILE,projection,buildContexts};
