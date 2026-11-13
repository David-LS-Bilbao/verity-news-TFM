"use strict";
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const proposal=require('../../tools/embedding-eval/evidence-holdout-protocol-v1.cjs');
const protocol=require('../../tools/embedding-eval/heldout-protocol-v1.cjs'),context=require('../../tools/embedding-eval/heldout-context-v1.cjs'),runner=require('../../tools/embedding-eval/heldout-run-v1.cjs');
const {hash}=require('../../tools/embedding-eval/core.cjs'),{makeSpec}=require('../../tools/embedding-eval/validation-protocol.cjs'),engine=require('../../tools/embedding-eval/ledger-engine.cjs'),guard=require('../../tools/test-budget/guard.cjs');
require('../../backend/node_modules/ts-node').register({project:path.resolve(__dirname,'../../backend/tsconfig.json'),transpileOnly:true});
const runtime={...require('../../backend/src/infrastructure/external/gemini-evidence.adapter.ts'),...require('../../backend/src/application/use-cases/answer-from-evidence.usecase.ts'),...require('../../backend/src/infrastructure/security/sha256-evidence-fingerprinter.ts')};
function independent(){const documents=[],queries=[];
 for(const [splitIndex,split]of ['calibration','validation'].entries())for(let family=0;family<8;family++){
  const city='FixtureCity'+(splitIndex*2+Math.floor(family/4)),familyId=split+'-family-'+family,refs=[];
  for(let d=0;d<2;d++){const id='doc-'+splitIndex+'-'+family+'-'+d,quote='El importe anunciado fue '+(1000+splitIndex*100+family*2+d)+' euros.';refs.push(id);
   documents.push({id,title:'Expediente '+id,text:'Información ficticia de '+city+'. '+quote+' Se conserva este dato del expediente '+family+' variante '+d+'.',city,language:'es',publishedAt:'2026-02-01',split,family:familyId});}
  for(let q=0;q<4;q++){const answerable=q<2,doc=documents.find(d=>d.id===refs[0]),quote=doc.text.match(/El importe[^.]+\./)[0];
   queries.push({id:'query-'+splitIndex+'-'+family+'-'+q,text:(answerable?'¿Qué importe anunció':'¿Qué dato no publicado falta en')+' el expediente '+family+' de '+city+' consulta '+q+'?',city,language:'es',minDate:'2026-01-01',split,family:familyId,answerable,
    relevantIds:answerable?[refs[0]]:[],topicalIds:answerable?[]:[refs[0]],expectedAnswer:answerable?'SECRET_EXPECTED_'+family:null,
    evidence:answerable?[{documentId:refs[0],quote}]:[],...(answerable?{}:{missingFact:'SECRET_MISSING_FACT not present in source documents'})});
  }
 }
 const dataset={version:'news-es-validation-v2',documents,queries},review={datasetHash:hash(dataset),status:'independent-agent-reviewed',humanReviewed:false,documentsReviewed:32,queriesReviewed:64,unanswerableReviewed:32};
 const spec=makeSpec(dataset,review),ledger=engine.createLedger(spec,200000,'live');
 for(const task of spec.tasks){const id=task.key.split(':').slice(2).join(':'),q=queries.find(q=>q.id===id),docId=q?(q.relevantIds[0]||q.topicalIds[0]):id,index=documents.findIndex(d=>d.id===docId),v=Array(768).fill(0);v[index]=1;
  ledger.attempts.push({key:task.key,requestHash:task.requestHash,spaceId:task.spaceId,reservation:task.reservation,status:'completed',httpStatus:200});ledger.vectors[task.key]=v;}
 return{dataset,review,ledger};
}
function fixture({approval=true}={}){const root=fs.mkdtempSync(path.join(os.tmpdir(),'verity-heldout-execution-'));const source=independent();
 for(const file of [...proposal.FILES,...protocol.EXECUTION_FILES]){const target=path.join(root,file);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,file.includes('node_modules/')?JSON.stringify({version:file.includes('ts-node')?'10.9.2':'5.9.3'}):'SYNTHETIC_CODE_FIXTURE:'+file);}
 for(const [file,value]of [[protocol.DATASET,source.dataset],[protocol.REVIEW,source.review],[protocol.VECTORS,source.ledger]])fs.writeFileSync(path.join(root,file),JSON.stringify(value));
 const p=proposal.makePlan({root,nodeVersion:'v24.11.0'}),approvedProposalHash=p.planHash;
 if(approval)fs.writeFileSync(path.join(root,protocol.APPROVAL_FILE),JSON.stringify({decision:'approved-D3-holdout-only',planHash:p.planHash,candidate:'gemini-001-768',criteriaHash:p.criteriaHash,retrievalHash:p.retrievalHash,budgetUSD:'0.10',cumulativeBudgetEUR:'4.00',scope:'one-heldout-evaluation-no-production-cut'}));
 const prepare=()=>protocol.prepare({root,nodeVersion:'v24.11.0',approvedProposalHash});
 const budget=guard.openBudget({stateFile:path.join(root,'budget.json')});budget.initialize();
 return{root,source,prepare,budget,args(p){return['apply','--approved-plan',p.plan.planHash,'--review-hash',p.plan.reviewRecordHash,'--execution-hash',p.plan.executionHash,'--budget-usd','0.10','--total-budget-eur','4.00'];},close(){const target=path.resolve(root);if(path.dirname(target)!==path.resolve(os.tmpdir())||!path.basename(target).startsWith('verity-heldout-execution-'))throw Error('Unsafe fixture cleanup');fs.rmSync(target,{recursive:true,force:true});}};
}
function providerValue(input,forceAnswers=false){if(input.version==='evidence-support/v1')return{decision:'supported'};if(!forceAnswers&&input.question.includes('no publicado'))return{decision:'abstain',reason:'insufficient_evidence'};return{decision:'answer',answerEvidenceIndex:0,evidence:[{sourceId:input.sources[0].id,quote:input.sources[0].text}]};}
function wire(value,usage={promptTokenCount:50,candidatesTokenCount:20,totalTokenCount:70}){return new Response(JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(value)}]}}],usageMetadata:usage}),{headers:{'content-type':'application/json'}});}
function options(x,p,fetchImpl,extra={}){return{apiKey:'fixture-key',fetchImpl,budget:x.budget,runtime,wait:async()=>{},simulated:true,...extra};}
async function computedRows(p,bundle){const rows=[],attempts=[];for(const c of bundle.contexts.cases){const adapter=new runtime.GeminiEvidenceAdapter({generate:async(stage,payload)=>providerValue(payload.input)}),service=new runtime.AnswerFromEvidenceUseCase(adapter,adapter,new runtime.Sha256EvidenceFingerprinter(),10000),output=await service.execute(c.input);rows.push({caseId:c.caseId,caseHash:c.caseHash,planHash:p.plan.planHash,output});
 for(const stage of output.decision==='answer'?['proposal','verification']:['proposal'])attempts.push({caseId:c.caseId,caseHash:c.caseHash,stage,requestHash:'a'.repeat(64),reservation:1229,status:'completed'});
 }return{rows,attempts};}

test('plan is opaque and inert, including when reserved source bytes are not JSON',async()=>{const x=fixture({approval:false});try{
 fs.writeFileSync(path.join(x.root,protocol.DATASET),'OPAQUE_RESERVED_NOT_JSON');const frozen=proposal.makePlan({root:x.root,nodeVersion:'v24.11.0'}),p=protocol.prepare({root:x.root,nodeVersion:'v24.11.0',approvedProposalHash:frozen.planHash});
 const before=x.budget.inspect();let displayed;await runner.main(['plan'],new Proxy({},{get(){throw Error('credentials read');}}),{prepare:()=>p,print:v=>displayed=v});
 assert.equal(p.plan.approvalStatus,'pending');for(const key of ['reservedDataParsed','rankingComputed','validationEvaluated','networkExecuted'])assert.equal(p.plan[key],false);assert.equal(displayed.includes('OPAQUE_RESERVED_NOT_JSON'),false);assert.deepEqual(x.budget.inspect(),before);assert.throws(()=>protocol.loadBundle(p,[]));
 }finally{x.close();}});

test('retrieval uses only selected namespace, stable top3 and same-split scope; provider projection has no labels',()=>{const x=fixture();try{const projected=context.projection(x.source.dataset),c=context.buildContexts(projected,x.source.ledger);assert.equal(c.cases.length,32);assert.equal(c.candidate,'gemini-001-768');
 for(const row of c.cases){const q=x.source.dataset.queries.find(q=>q.id===row.queryId);assert.deepEqual(Object.keys(row.input).sort(),['question','sources']);assert.equal(row.input.sources.length,3);for(const m of row.sourceMap){const d=x.source.dataset.documents.find(d=>d.id===m.originalId);assert.equal(d.split,'validation');assert.equal(d.city,q.city);assert.equal(d.language,q.language);assert(d.publishedAt>=q.minDate);}for(const key of ['expectedAnswer','answerable','relevantIds','topicalIds','missingFact','family','queryId'])assert.equal(JSON.stringify(row.input).includes('"'+key+'"'),false);}
 assert.equal(context.buildContexts(projected,x.source.ledger).contextsHash,c.contextsHash);const bad=structuredClone(x.source.ledger);delete bad.vectors['gemini-001-768:query:'+c.cases[0].queryId];assert.throws(()=>context.buildContexts(projected,bad));
 const labeled=structuredClone(projected);labeled.queries[0].answerable=true;assert.throws(()=>context.buildContexts(labeled,x.source.ledger));
 }finally{x.close();}});

test('approval hashes, current source files, exact budgets and fixed model cannot be bypassed',async()=>{const x=fixture();try{const p=x.prepare(),good=x.args(p);assert.doesNotThrow(()=>protocol.approveArgs(good,p));
 for(const at of [2,4,6,8,10]){const bad=[...good];bad[at]=at<8?'0'.repeat(64):'9.00';assert.throws(()=>protocol.approveArgs(bad,p));}
 let touched=false;for(const args of [['retry'],['resume'],['apply','--candidate','gemini-2-768']])await assert.rejects(runner.main(args,new Proxy({},{get(){touched=true;throw Error('private');}})));assert.equal(touched,false);
 const stale=[...good];stale[2]='0'.repeat(64);await assert.rejects(runner.main(stale,new Proxy({},{get(){touched=true;throw Error('private');}}),{prepare:()=>p}));assert.equal(touched,false);
 fs.appendFileSync(path.join(x.root,protocol.EXECUTION_FILES[0]),'changed');assert.throws(()=>protocol.assertCurrent(p));let calls=0;await assert.rejects(runner.perform(p,good,options(x,p,async()=>{calls++;})));assert.equal(calls,0);assert.equal(x.budget.inspect().attempts,0);
 }finally{x.close();}});

test('complete simulated execution reserves before each dispatch and persists hashes rather than reserved texts',async()=>{const x=fixture();try{const p=x.prepare();let calls=0;
 const result=await runner.perform(p,x.args(p),options(x,p,async(_url,init)=>{calls++;const state=x.budget.inspect();assert.equal(state.statusCounts.dispatched,1);const input=JSON.parse(JSON.parse(init.body).contents[0].parts[0].text);
 const encoded=JSON.stringify(input);assert.equal(encoded.includes('SECRET_EXPECTED'),false);assert.equal(encoded.includes('SECRET_MISSING'),false);assert.equal(encoded.includes('"answerable"'),false);assert(input.sources.every(s=>/^s[1-3]$/.test(s.id)));
 const saved=JSON.parse(fs.readFileSync(path.join(x.root,'tmp/phase3/evidence-heldout-v1',p.plan.planHash,'ledger.json')));assert.equal(saved.attempts.at(-1).status,'reserved');return wire(providerValue(input));}));
 assert.equal(calls,48);assert.equal(result.status,'validation_passed_limited_synthetic');assert.deepEqual([result.metrics.correctPositives,result.metrics.negativeAbstentions],[16,16]);assert.equal(result.releaseApproved,false);assert.equal(result.executionMode,'simulated');assert.equal(result.newEmbeddingRequests,0);assert.equal(x.budget.inspect().reservedMicrosEUR,48*1537);
 const dir=path.join(x.root,'tmp/phase3/evidence-heldout-v1',p.plan.planHash);for(const name of fs.readdirSync(dir)){const raw=fs.readFileSync(path.join(dir,name),'utf8');for(const q of x.source.dataset.queries)assert.equal(raw.includes(q.text),false);for(const d of x.source.dataset.documents)assert.equal(raw.includes(d.text),false);assert.equal(raw.includes('SECRET_'),false);}
 await assert.rejects(runner.perform(p,x.args(p),options(x,p,async()=>{calls++;})));assert.equal(calls,48);assert.equal(x.budget.inspect().attempts,48);
 const record=JSON.parse(fs.readFileSync(path.join(x.root,protocol.APPROVAL_FILE)));fs.writeFileSync(path.join(x.root,protocol.APPROVAL_FILE),JSON.stringify(record,null,2));const reformatted=x.prepare();assert.notEqual(reformatted.plan.planHash,p.plan.planHash);assert.equal(reformatted.plan.reviewRecordHash,p.plan.reviewRecordHash);await assert.rejects(runner.perform(reformatted,x.args(reformatted),options(x,reformatted,async()=>{calls++;})));assert.equal(calls,48);
 }finally{x.close();}});

test('wrong negative answers consume at most64 calls and fail without choosing a different candidate',async()=>{const x=fixture();try{const p=x.prepare();x.budget.reserve({attemptId:'prior-work',planHash:'a'.repeat(64),requestHash:'b'.repeat(64),reservationMicrosEUR:3901632});let calls=0;
 const result=await runner.perform(p,x.args(p),options(x,p,async(_url,init)=>{calls++;return wire(providerValue(JSON.parse(JSON.parse(init.body).contents[0].parts[0].text),true));})).catch(()=>{const l=JSON.parse(fs.readFileSync(path.join(x.root,'tmp/phase3/evidence-heldout-v1',p.plan.planHash,'ledger.json')));throw Error('Synthetic boundary failed: calls='+calls+'; attempts='+l.attempts.length+'; last='+JSON.stringify(l.attempts.at(-1))+'; budget='+JSON.stringify(x.budget.inspect())+'; stopped='+fs.readFileSync(path.join(x.root,'tmp/phase3/evidence-heldout-v1',p.plan.planHash,'result.json'),'utf8'));});
 assert.equal(calls,64);assert.equal(result.status,'validation_failed');assert.equal(result.metrics.unsupportedAnswers,16);assert.equal(result.candidate,'gemini-001-768');assert.equal(result.reselectionAllowed,false);assert.equal(result.reservedMicrosUSD,78656);assert.equal(x.budget.inspect().reservedMicrosEUR,4000000);
 }finally{x.close();}});

test('network uncertainty retains its full reservation and permanently refuses a second run',async()=>{const x=fixture();try{const p=x.prepare();let calls=0;const opts=options(x,p,async()=>{calls++;throw Error('private provider detail');});await assert.rejects(runner.perform(p,x.args(p),opts));assert.equal(calls,1);assert.equal(x.budget.inspect().reservedMicrosEUR,1537);assert.equal(x.budget.inspect().statusCounts.request_failed,1);
 const stopped=JSON.parse(fs.readFileSync(path.join(x.root,'tmp/phase3/evidence-heldout-v1',p.plan.planHash,'result.json')));assert.equal(stopped.validationEvaluated,false);assert.equal(JSON.stringify(stopped).includes('private'),false);await assert.rejects(runner.perform(p,x.args(p),opts));assert.equal(calls,1);
 }finally{x.close();}});

test('malformed response or incompatible usage stops before scoring and never retries',async()=>{for(const response of [()=>wire({}, {promptTokenCount:10,candidatesTokenCount:3,totalTokenCount:14}),()=>new Response('private invalid body',{headers:{'content-type':'application/json'}})]){const x=fixture();try{const p=x.prepare();let calls=0;await assert.rejects(runner.perform(p,x.args(p),options(x,p,async()=>{calls++;return response();})));assert.equal(calls,1);assert.equal(x.budget.inspect().reservedMicrosEUR,1537);const result=JSON.parse(fs.readFileSync(path.join(x.root,'tmp/phase3/evidence-heldout-v1',p.plan.planHash,'result.json')));assert.equal(result.validationEvaluated,false);}finally{x.close();}}});

test('cancel during pacing and failed persistence cannot dispatch a provider request',async()=>{for(const mode of ['cancel','save']){const x=fixture();try{const p=x.prepare(),controller=new AbortController();let calls=0;
 await assert.rejects(runner.perform(p,x.args(p),options(x,p,async()=>{calls++;},{signal:controller.signal,...(mode==='cancel'?{wait:async()=>controller.abort()}:{onSave:async value=>{if(value.attempts.length)throw Error('failed save hook');}})})));
 assert.equal(calls,0);assert.equal(x.budget.inspect().reservedMicrosEUR,0);
 }finally{x.close();}}});

test('cancelled preflight and insufficient cumulative budget never dispatch or open an execution latch',async()=>{for(const mode of ['cancel','budget']){const x=fixture();try{const p=x.prepare(),controller=new AbortController();if(mode==='cancel')controller.abort();else x.budget.reserve({attemptId:'earlier',planHash:'a'.repeat(64),requestHash:'b'.repeat(64),reservationMicrosEUR:3999999});let calls=0;
 await assert.rejects(runner.perform(p,x.args(p),options(x,p,async()=>{calls++;},{signal:controller.signal})));assert.equal(calls,0);assert.equal(fs.existsSync(path.join(x.root,'tmp/phase3/evidence-heldout-v1')),false);
 }finally{x.close();}}});

test('scorer rejects incomplete, duplicate and foreign attempts; malformed outputs cannot pass',async()=>{const x=fixture();try{const p=x.prepare(),bundle=protocol.loadBundle(p,x.args(p)),{rows,attempts}=await computedRows(p,bundle);assert.equal(protocol.scoreComplete(p,bundle,rows,attempts).status,'validation_passed_limited_synthetic');
 assert.throws(()=>protocol.scoreComplete(p,bundle,rows.slice(1),attempts));const duplicate=structuredClone(rows);duplicate[1]=duplicate[0];assert.throws(()=>protocol.scoreComplete(p,bundle,duplicate,attempts));assert.throws(()=>protocol.scoreComplete(p,bundle,rows,attempts.slice(1)));
 const oneAbstention=structuredClone(rows);oneAbstention[0].output={version:'evidence-answer/v1',decision:'abstain',reason:'uncertain'};assert.equal(protocol.scoreComplete(p,bundle,oneAbstention,attempts).status,'validation_passed_limited_synthetic');oneAbstention[1].output=oneAbstention[0].output;assert.equal(protocol.scoreComplete(p,bundle,oneAbstention,attempts).status,'validation_failed');
 const malformed=structuredClone(rows);malformed[0].output={decision:'answer',answer:'SECRET_MALFORMED'};const score=protocol.scoreComplete(p,bundle,malformed,attempts);assert.equal(score.status,'validation_failed');assert.equal(score.metrics.malformed,1);assert.equal(JSON.stringify(score).includes('SECRET_MALFORMED'),false);
 const wrong=structuredClone(rows);wrong[0].output.citations[0].sourceHash='0'.repeat(64);assert.equal(protocol.scoreComplete(p,bundle,wrong,attempts).metrics.malformed,1);
 }finally{x.close();}});

test('concurrent callers cannot consume the same D3 approval twice',async()=>{const x=fixture();try{const p=x.prepare();let calls=0;const opts=options(x,p,async(_url,init)=>{calls++;return wire(providerValue(JSON.parse(JSON.parse(init.body).contents[0].parts[0].text)));});
 const results=await Promise.allSettled([runner.perform(p,x.args(p),opts),runner.perform(p,x.args(p),opts)]);assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal(results.filter(r=>r.status==='rejected').length,1);assert.equal(calls,48);assert.equal(x.budget.inspect().reservedMicrosEUR,48*1537);
 }finally{x.close();}});
