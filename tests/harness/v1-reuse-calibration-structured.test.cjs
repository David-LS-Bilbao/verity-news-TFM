'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),os=require('node:os'),crypto=require('node:crypto'),{createRequire}=require('node:module');
const {buildRequest,requestGate,budgetPreflight,assertCompletedBaseline,checkStructuredResponse,assertOfflinePreparation,archiveRecipeAndRequests,archiveCalibrationData}=require('../../tools/v1-reuse/run-calibration-structured.cjs');
const req=createRequire(path.resolve(__dirname,'../../backend/package.json'));
if(!process[Symbol.for('ts-node.register.instance')])req('ts-node').register({project:path.resolve(__dirname,'../../backend/tsconfig.json'),files:true});
const {resolveStructuredEvidence,buildEvidenceCatalog}=req(path.resolve(__dirname,'../../backend/src/infrastructure/external/source-evidence.ts'));
const hash=x=>crypto.createHash('sha256').update(x).digest('hex'),source='Documento de prueba. Una ventaja decisiva, segun el informe. La directora conserva su cargo.',catalog=buildEvidenceCatalog(source);
const payload=()=>({evidenceProtocol:'source-spans-v1',biasEvidence:[{evidenceId:catalog[1].id,explanation:'Encuadre favorable'}],deep:{sections:{quoteEvidenceIds:[catalog[1].id]}}});

test('structured calibration requires exactly seven operations within independent run and cumulative campaign limits',()=>{
 assert.equal(budgetPreflight(Array(7).fill({reservationMicrosEUR:40000}),{remainingMicrosEUR:1841055}),280000);
 assert.throws(()=>budgetPreflight(Array(2).fill({reservationMicrosEUR:1}),{remainingMicrosEUR:1841055}));
 assert.throws(()=>budgetPreflight(Array(7).fill({reservationMicrosEUR:80000}),{remainingMicrosEUR:1841055}));
 assert.throws(()=>budgetPreflight(Array(7).fill({reservationMicrosEUR:40000}),{remainingMicrosEUR:279999}));
});
test('actual structured references resolve exactly against their own source without becoming editorial approval',()=>{
 const result=checkStructuredResponse(payload(),source,'deep',resolveStructuredEvidence);
 assert.equal(result.compliant,true);assert.equal(result.editorialApproval,false);assert.deepEqual(result.resolvedDeepQuotes,[catalog[1].text]);assert.equal(result.resolvedBiasIndicators[0],'Encuadre favorable: «'+catalog[1].text+'»');
});
test('missing and incorrect protocols never pass despite usable legacy text',()=>{
 for(const marker of [undefined,'wrong']){const p={...payload(),biasIndicators:['Encuadre: "Una ventaja decisiva, segun el informe."']};if(marker===undefined)delete p.evidenceProtocol;else p.evidenceProtocol=marker;const r=checkStructuredResponse(p,source,'deep',resolveStructuredEvidence);assert.equal(r.compliant,false);assert.deepEqual(r.resolvedBiasIndicators,[]);assert.deepEqual(r.resolvedDeepQuotes,[]);}
});
test('foreign, malformed or repeated references fail protocol compliance rather than silently passing the filtered answer',()=>{
 const foreign=buildEvidenceCatalog(source+' Otra noticia.')[1].id;
 for(const id of [foreign,'unknown',1.5]){const p=payload();p.biasEvidence[0].evidenceId=id;p.deep.sections.quoteEvidenceIds=[id];const r=checkStructuredResponse(p,source,'deep',resolveStructuredEvidence);assert.equal(r.compliant,false);assert.deepEqual(r.resolvedBiasIndicators,[]);}
 const p=payload();p.deep.sections.quoteEvidenceIds.push(catalog[1].id);assert.equal(checkStructuredResponse(p,source,'deep',resolveStructuredEvidence).compliant,false);
});
test('empty explicit references can be protocol-valid without implying sufficient editorial evidence',()=>{
 const r=checkStructuredResponse({evidenceProtocol:'source-spans-v1',biasEvidence:[],deep:{sections:{quoteEvidenceIds:[]}}},source,'deep',resolveStructuredEvidence);
 assert.equal(r.compliant,true);assert.equal(r.editorialApproval,false);assert.deepEqual(r.resolvedDeepQuotes,[]);
 assert.equal(checkStructuredResponse({evidenceProtocol:'source-spans-v1',biasEvidence:[]},source,'deep',resolveStructuredEvidence).compliant,false);
});
test('emitting free citation fields violates the new generation contract even if structured IDs are valid',()=>{
 const p=payload();p.biasIndicators=[];const checked=checkStructuredResponse(p,source,'deep',resolveStructuredEvidence);assert.equal(checked.compliant,false);assert.equal(checked.freeCitationFieldsReturned,true);assert.equal(checked.freeCitationNonEmptyArrays.biasIndicators,false);p.biasIndicators=['Inventado'];assert.equal(checkStructuredResponse(p,source,'deep',resolveStructuredEvidence).freeCitationNonEmptyArrays.biasIndicators,true);
 const q=payload();q.deep.sections.quotes=[];assert.equal(checkStructuredResponse(q,source,'deep',resolveStructuredEvidence).compliant,false);
});
test('offline recipe checks bind ordered tasks, request bytes, reservations, source hashes and prior test evidence',()=>{
 const tasks=Array.from({length:7},(_,n)=>({id:'source-'+n,mode:n<5?'standard':'deep'})),prepared=tasks.map((_,n)=>({body:JSON.stringify({n}),reservationMicrosEUR:40000}));
 const offline={version:'verity-structured-evidence-offline/v1',promptVersion:'1.3.0',repairPromptVersion:'1.1.0',evidenceProtocol:'source-spans-v1',validationOpened:false,providerCalls:0,inputFileSha256:'input',sourceHashes:{},prepared:prepared.map((p,i)=>({task:tasks[i],requestSha256:hash(p.body),reservationMicrosEUR:p.reservationMicrosEUR})),estimatedBatchReservationMicrosEUR:280000};
 const verification={sourceHashesUnchanged:true,providerCalls:0,validationOpened:false,tests:{backend:{passed:1737,failed:0},typecheck:'passed'}};
 assert.equal(assertOfflinePreparation(offline,verification,prepared,tasks,'input'),true);
 assert.throws(()=>assertOfflinePreparation({...offline,promptVersion:'1.2.4'},verification,prepared,tasks,'input'));
 assert.throws(()=>assertOfflinePreparation(offline,{...verification,validationOpened:true},prepared,tasks,'input'));
 assert.throws(()=>assertOfflinePreparation(offline,verification,[{...prepared[0],body:'changed'},...prepared.slice(1)],tasks,'input'));
 assert.throws(()=>assertOfflinePreparation(offline,verification,prepared,tasks.slice().reverse(),'input'));
});
test('SDK serialization stays zero-temperature/thinking and forbids more than one dispatch per operation',async()=>{
 const {GoogleGenerativeAI}=req('@google/generative-ai'),content='Offline source for structured-calibration serialization.',proto={sanitizeInput:x=>x,resolveAnalysisMode:x=>x,normalizeAnalysisMode:x=>x,selectContentForAnalysis:x=>x,getAnalysisPromptDescriptor:()=>({template:'offline'}),populateAnalysisPrompt:()=>content,normalizeTextSource:x=>x,getMaxOutputTokensForMode:()=>2200},p=buildRequest(proto,{content,title:'Title',source:'Source'},'deep'),gate=requestGate(p),oldFetch=globalThis.fetch,undo=[];let calls=0;
 try{for(const name of ['node:http','node:https'])for(const method of ['request','get']){const t=require(name),old=t[method];t[method]=()=>{throw Error('Network forbidden');};undo.push(()=>t[method]=old);}globalThis.fetch=async(url,opts)=>{const prepared=gate(url,opts),body=JSON.parse(prepared.body);assert.equal(body.generationConfig.temperature,0);assert.equal(body.generationConfig.thinkingConfig.thinkingBudget,0);calls++;return new Response(JSON.stringify({candidates:[{content:{role:'model',parts:[{text:'Offline'}]},finishReason:'STOP'}]}),{headers:{'content-type':'application/json'}});};const m=new GoogleGenerativeAI('offline-key').getGenerativeModel({model:'gemini-2.5-flash'});await m.generateContent({contents:[{role:'user',parts:[{text:content}]}],generationConfig:{maxOutputTokens:2200,temperature:0}});assert.equal(calls,1);assert.throws(()=>gate('unused',{}),/Additional dispatch/);}finally{globalThis.fetch=oldFetch;for(const f of undo.reverse())f();}
});
test('recipe archive preserves source bytes and request bodies without credential headers',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'verity-structured-archive-')),root=path.resolve(__dirname,'../..'),file='tools/v1-reuse/run-calibration-structured.cjs',body=JSON.stringify({contents:[{role:'user',parts:[{text:'offline'}]}]});
 try{const archive=archiveRecipeAndRequests(dir,{[file]:hash(fs.readFileSync(path.join(root,file)))},[{body,reservationMicrosEUR:1,maxOutputTokens:1600}],[{id:'offline',mode:'standard'}]);assert.equal(hash(fs.readFileSync(path.join(dir,'recipe',file))),hash(fs.readFileSync(path.join(root,file))));const request=JSON.parse(fs.readFileSync(path.join(dir,archive[0].file)));assert.deepEqual(request.body,JSON.parse(body));assert.equal(request.bodySha256,hash(body));assert.equal(Object.hasOwn(request,'headers'),false);assert.equal(JSON.stringify(request).includes('api-key'),false);assert.throws(()=>archiveRecipeAndRequests(dir,{'../outside':hash('')},[],[]),/Unsafe/);}finally{const target=path.resolve(dir),allowed=path.resolve(os.tmpdir())+path.sep;if(!target.startsWith(allowed))throw Error('Unsafe temp cleanup');fs.rmSync(target,{recursive:true,force:true});}
});
test('completed prior protocol evidence is checked without demanding that current client equals the old recipe',()=>{
 const tasks=Array.from({length:7},(_,n)=>({id:'source-'+n,mode:n<5?'standard':'deep'})),protocol={runId:'prior',tasks,sourceHashes:{'backend/src/infrastructure/external/gemini.client.ts':'old-hash'}},plan={...protocol,planHash:hash(JSON.stringify(protocol))},result={runId:'prior',planHash:plan.planHash,status:'generation-completed-pending-editorial-review',validationOpened:false,answers:tasks.map(task=>({task,analysis:{}})),receipts:tasks.map(task=>({task}))};
 assert.equal(assertCompletedBaseline(plan,result),true);assert.throws(()=>assertCompletedBaseline(plan,{...result,validationOpened:true}));assert.throws(()=>assertCompletedBaseline(plan,{...result,answers:result.answers.slice(0,6)}));
});


test('calibration data archive contains no reserved cases and retains original approval provenance',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'verity-structured-data-'));
 try{const inputsRaw=Buffer.from(JSON.stringify({partition:'calibration',cases:[{id:'cal-only',content:'Offline data'}]})),refs=Buffer.from(JSON.stringify({partition:'calibration',cases:[{id:'cal-only'}]})),approval={version:'offline',recordedAt:'2026-11-21',decision:'accepted-provisionally-by-user',acceptedCaseIds:{calibration:['cal-only'],validation:['RESERVED_SENTINEL']},proposalSha256:'proposal-hash',referenceFileSha256:{'calibration-current-review.json':'ref-hash','validation-current-review.json':'RESERVED_HASH'},rubricSha256:'rubric-hash',providerCalls:0},approvalRaw=Buffer.from(JSON.stringify(approval)),proposal={rubricProposal:{minimumScore:8},proposedRequests:{validation:['RESERVED_SENTINEL']}};const entries=archiveCalibrationData(dir,{inputsRaw,refs,approval,approvalRaw,proposal});assert.equal(entries.length,6);const saved=JSON.parse(fs.readFileSync(path.join(dir,'recipe-data/calibration-approval.json')));assert.deepEqual(saved.acceptedCalibrationIds,['cal-only']);assert.equal(saved.sourceApprovalSha256,hash(approvalRaw));for(const entry of entries){const text=fs.readFileSync(path.join(dir,entry.file),'utf8');assert.equal(text.includes('RESERVED_SENTINEL'),false);assert.equal(text.includes('RESERVED_HASH'),false);assert.equal(hash(text),entry.sha256);}}
 finally{const target=path.resolve(dir),allowed=path.resolve(os.tmpdir())+path.sep;if(!target.startsWith(allowed))throw Error('Unsafe temp cleanup');fs.rmSync(target,{recursive:true,force:true});}
});
