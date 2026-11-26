'use strict';
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto'),{createRequire}=require('node:module');
const ROOT=path.resolve(__dirname,'../..'),RUN='real-editorial-baseline-20261114-v1',DIR=path.join(ROOT,'tmp/real-sources');
const {runArticles:probe}=require('./probe.cjs'),{createTransport}=require('./analysis-transport.cjs'),{openBudget}=require('../test-budget/guard.cjs');
const FILES=['backend/src/infrastructure/external/gemini.client.ts','backend/src/infrastructure/external/prompts/analysis.prompt.ts','backend/src/infrastructure/external/schemas/analysis-response.schema.ts','backend/src/config/constants.ts','media-bias-atlas/backend/src/infrastructure/ai/GeminiArticleBiasAIProvider.ts','media-bias-atlas/backend/src/infrastructure/ai/articleBiasPrompt.ts','media-bias-atlas/backend/src/application/parsers/ArticleBiasJsonParser.ts','tools/real-sources/probe.cjs','tools/real-sources/analysis-transport.cjs','tools/real-sources/editorial-sources-v1.json','tools/real-sources/pilot.cjs'];
const hash=x=>createHash('sha256').update(x).digest('hex');
const hashes=()=>Object.fromEntries(FILES.map(file=>[file,hash(fs.readFileSync(path.join(ROOT,file)))]));
function plan(profile='baseline'){if(!['baseline','candidate','candidate2'].includes(profile))throw Error('Unknown pilot profile');return{version:'verity-real-editorial-pilot/v1',runId:profile==='candidate2'?'real-editorial-candidate-20261114-v2':profile==='candidate'?'real-editorial-candidate-20261114-v1':RUN,pairedBaseline:profile!=='baseline'?RUN:null,defaultConnects:false,sources:['eldiario','guardian'],maxGetRequests:4,calibrationArticles:2,tasks:profile==='candidate2'?'deep and MBA metadata only on each of the same two frozen articles':'standard and deep on each selected public HTML candidate; MBA metadata only on those same two articles',maxGenerationAttempts:profile==='candidate2'?5:8,runCapMicrosEUR:profile==='candidate2'?250000:500000,campaignCapMicrosEUR:4000000,thinkingBudget:0,maxOutputTokens:4096,reservedArticles:'any other readable article: metadata/hash retained, not generated or scored',models:['gemini-2.5-flash'],appIngestionCertified:false,production:false};}
function sourceRows(input){return input.map(({metadata})=>({id:hash(metadata.url).slice(0,16),source:metadata.sourceName,sourceId:metadata.sourceId,url:metadata.url,title:metadata.title,publishedAt:metadata.publishedAt,chars:metadata.extractedChars,sha256:metadata.contentSha256,bodyCompletenessVerified:false}));}
function safeUsage(meta){if(!meta||typeof meta!=='object')return{known:false};const count=key=>Number.isSafeInteger(meta[key])&&meta[key]>=0?meta[key]:0;
 if(['promptTokenCount','candidatesTokenCount','thoughtsTokenCount','toolUsePromptTokenCount','totalTokenCount'].some(k=>meta[k]!==undefined&&(!Number.isSafeInteger(meta[k])||meta[k]<0)))return{known:false};
 const input=count('promptTokenCount')+count('toolUsePromptTokenCount'),output=count('candidatesTokenCount')+count('thoughtsTokenCount'),total=input+output;
 return{known:meta.totalTokenCount===total,prompt:input,outputIncludingThinking:output,total,thoughts:count('thoughtsTokenCount'),publishedRateEstimateMicrosUSD:Math.ceil((3*input+25*output)/10)};}
function jsonText(data){const text=(data?.candidates?.[0]?.content?.parts||[]).filter(p=>p.thought!==true).map(p=>p.text||'').join('');try{return JSON.parse(text.replace(/^```(?:json)?\s*/,'').replace(/\s*```$/,''));}catch{return null;}}
function summaryOf(result){const raw=result.raw??{},a=result.analysis??{};return{summary:a.summary,effectiveMode:a.analysisModeUsed,biasScoreNormalized:a.biasScoreNormalized,leaningConfidence:a.leaningConfidence,formatError:a.formatError===true,biasRaw:a.biasRaw,biasScore:a.biasScore,biasIndicators:a.biasIndicators,articleLeaning:a.articleLeaning,reliabilityScore:a.reliabilityScore,traceabilityScore:a.traceabilityScore,factualityStatus:a.factualityStatus,shouldEscalate:a.should_escalate,claims:a.factCheck?.claims,deepSections:{known:a.deep?.sections?.known?.length??0,unknown:a.deep?.sections?.unknown?.length??0,quotes:a.deep?.sections?.quotes?.length??0,risks:a.deep?.sections?.risks?.length??0},rawModelScores:{biasRaw:raw.biasRaw,biasScoreNormalized:raw.biasScoreNormalized,reliabilityScore:raw.reliabilityScore,traceabilityScore:raw.traceabilityScore},checks:{normalization:Number.isFinite(a.biasRaw)&&Number.isFinite(a.biasScore)?Math.abs(Math.abs(a.biasRaw)/10-a.biasScore)<1e-9:null,noExternalTruthClaim:a.factualityStatus==='no_determinable',formatUsable:a.formatError!==true}};}
async function collect({probeImpl=probe}={}) {
 const frozen=hashes(),candidates=[];
 const descriptors=JSON.parse(fs.readFileSync(path.join(ROOT,'tools/real-sources/editorial-sources-v1.json'),'utf8')).articles;
 const sources=await probeImpl({articles:descriptors,onArticle:({metadata,text})=>{candidates.push({metadata,text});}});
 const selected=['eldiario','guardian'].map(id=>candidates.find(c=>c.metadata.sourceId===id));
 return {frozen,candidates,sources,selected,eligible:!selected.some(x=>!x)};
}
async function preflight(){
 const collected=await collect(),safe={version:'verity-real-editorial-preflight/v1',runId:RUN,eligible:collected.eligible,reason:collected.eligible?'ready':'readable-source-missing',sources:collected.sources,readableSources:collected.candidates.map(x=>x.metadata.sourceId),paidCalls:0,bodyTextSaved:false};
 fs.mkdirSync(DIR,{recursive:true});const file=path.join(DIR,RUN+'.preflight-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json');fs.writeFileSync(file,JSON.stringify(safe,null,2)+'\n',{flag:'wx'});
 console.log(JSON.stringify({eligible:safe.eligible,reason:safe.reason,readableSources:safe.readableSources,requests:safe.sources.requests,report:path.relative(ROOT,file),paidCalls:0}));return safe;
}
async function run(profile='baseline'){
 const settings=plan(profile),RUN=settings.runId;
 if(typeof process.env.GEMINI_API_KEY!=='string'||!process.env.GEMINI_API_KEY.trim())throw Error('Provider configuration missing');
 if(Date.now()>=Date.parse('2026-12-01T00:00:00Z'))throw Error('Pilot expired before alias migration');
 const marker=path.join(DIR,RUN+'.started.json'),report=path.join(DIR,RUN+'.report.json');if(fs.existsSync(marker)||fs.existsSync(report))throw Error('Pilot already consumed; no replay');
 const before=openBudget().inspect();if(before.remainingMicrosEUR<500000)throw Error('Campaign budget insufficient');
 const {frozen,candidates,sources,selected,eligible}=await collect();if(!eligible)throw Error('Two public readable source candidates required');
 const metadata=sourceRows(selected),reserved=sourceRows(candidates.filter(x=>!selected.includes(x)));let baselinePlanHash=null;
 if(profile!=='baseline'){
  const baseline=JSON.parse(fs.readFileSync(path.join(DIR,'real-editorial-baseline-20261114-v1.report.json'),'utf8'));
  if(baseline.status!=='diagnostic-completed'||baseline.calibration.length!==2)throw Error('Completed baseline required');
  for(const item of metadata){const previous=baseline.calibration.find(x=>x.sourceId===item.sourceId&&x.url===item.url);if(!previous||previous.sha256!==item.sha256)throw Error('Paired content changed; candidate refused before dispatch');}
  baselinePlanHash=baseline.planHash;
 }
 const protocol={...settings,sourceHashes:frozen,calibration:metadata,reserved,baselinePlanHash,checkedAt:new Date().toISOString()};
 if(JSON.stringify(hashes())!==JSON.stringify(frozen))throw Error('Sources changed before freeze');
 const planHash=hash(JSON.stringify(protocol));fs.mkdirSync(DIR,{recursive:true});fs.writeFileSync(marker,JSON.stringify({...protocol,planHash},null,2)+'\n',{flag:'wx'});
 process.env.NODE_ENV='test';process.env.LOG_LEVEL='silent';delete process.env.SENTRY_DSN;delete process.env.NEXT_PUBLIC_SENTRY_DSN;
 const req=createRequire(path.join(ROOT,'backend/package.json'));req('ts-node').register({project:path.join(ROOT,'backend/tsconfig.json')});
 const {GeminiClient}=req(path.join(ROOT,'backend/src/infrastructure/external/gemini.client.ts')),{TokenTaximeter}=req(path.join(ROOT,'backend/src/infrastructure/monitoring/token-taximeter.ts'));
 const mbaReq=createRequire(path.join(ROOT,'media-bias-atlas/backend/package.json'));
 const {GeminiArticleBiasAIProvider}=mbaReq(path.join(ROOT,'media-bias-atlas/backend/src/infrastructure/ai/GeminiArticleBiasAIProvider.ts')),{ArticleBiasJsonParser}=mbaReq(path.join(ROOT,'media-bias-atlas/backend/src/application/parsers/ArticleBiasJsonParser.ts'));
 const client=new GeminiClient(process.env.GEMINI_API_KEY,new TokenTaximeter()),mba=new GeminiArticleBiasAIProvider({apiKey:process.env.GEMINI_API_KEY,model:'gemini-2.5-flash',providerName:'gemini',timeoutMs:45000}),parser=new ArticleBiasJsonParser();
 const transport=createTransport({runId:RUN,planHash,maxCalls:settings.maxGenerationAttempts,subcapMicrosEUR:settings.runCapMicrosEUR}),restore=transport.install(),protectedFetch=globalThis.fetch,log=console.log,warn=console.warn,error=console.error,answers=[],generations=[];let stage='generate',failed=false,current=null;
 console.log=console.warn=console.error=()=>{};
 globalThis.fetch=async(input,options)=>{const response=await protectedFetch(input,options);const data=await response.clone().json();current={raw:jsonText(data),usage:safeUsage(data.usageMetadata),modelVersion:typeof data.modelVersion==='string'?data.modelVersion.slice(0,100):null,finishReason:data.candidates?.[0]?.finishReason??null};generations.push({usage:current.usage,modelVersion:current.modelVersion,finishReason:current.finishReason});return response;};
 try{
 for(let index=0;index<selected.length;index++){
  const input=selected[index],meta=metadata[index];
  for(const mode of (profile==='candidate2'?['deep']:['standard','deep'])){
   stage=meta.sourceId+'-'+mode;current=null;const analysis=await client.analyzeArticle({title:input.metadata.title,content:input.text,source:input.metadata.sourceName,language:meta.sourceId==='eldiario'?'es':'en',analysisMode:mode,inputQuality:'unknown',textSource:'direct_html_probe',contentChars:input.text.length});
   const summary=summaryOf({analysis,raw:current?.raw});answers.push({id:meta.id,source:meta.sourceId,requestedMode:mode,...summary});if(summary.formatError)throw Error('Model format unusable');
  }
  stage=meta.sourceId+'-mba';current=null;const response=await mba.analyzeArticle({articleId:meta.id,title:input.metadata.title,url:input.metadata.url,publishedAt:input.metadata.publishedAt});const parsed=parser.parse(response.rawText);answers.push({id:meta.id,source:meta.sourceId,requestedMode:'mba-metadata',...parsed,inputScope:'title-url-date-only',sourceBodyReadByModel:false});
 }
 stage='completed';
 }catch(e){failed=true;answers.push({status:'failed',stage,category:e?.name==='AnalysisPilotError'?e.code:e?.name||'Error',privateValuesLogged:false});}
 finally{globalThis.fetch=protectedFetch;restore();console.log=log;console.warn=warn;console.error=error;}
 const after=openBudget().inspect(),result={version:'verity-real-editorial-pilot-result/v1',status:failed?'diagnostic-failed':'diagnostic-completed',runId:RUN,planHash,stage,sources,calibration:metadata,reserved,answers,generations,transport:transport.inspect(),campaignBefore:before,campaignAfter:after,reservationDeltaMicrosEUR:after.reservedMicrosEUR-before.reservedMicrosEUR,invoice:false,appIngestionCertified:false,statisticalQualityCertified:false,promptsAutomaticallySelected:false,sourceTextSaved:false};
 fs.writeFileSync(report,JSON.stringify(result,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify({status:result.status,report:path.relative(ROOT,report),stage,answers:answers.length,providerCalls:transport.inspect().calls,reservationDeltaMicrosEUR:result.reservationDeltaMicrosEUR,campaignRemainingMicrosEUR:after.remainingMicrosEUR}));return result;
}
module.exports={plan,safeUsage,sourceRows,summaryOf,collect,preflight,run};
if(require.main===module){if(process.argv.length===2||process.argv[2]==='plan')console.log(JSON.stringify(plan()));else if(process.argv.length===3&&process.argv[2]==='plan-candidate')console.log(JSON.stringify(plan('candidate')));else if(process.argv.length===3&&process.argv[2]==='preflight')preflight().catch(()=>{console.error('Read-only source preflight failed; no paid operations possible.');process.exitCode=1;});else if(process.argv.length===3&&process.argv[2]==='run-candidate2')run('candidate2').catch(()=>{console.error('Targeted paired candidate refused or interrupted; no replay or private values logged.');process.exitCode=1;});else if(process.argv.length===3&&process.argv[2]==='run-candidate')run('candidate').catch(()=>{console.error('Paired candidate refused or interrupted; no replay or private values logged. Inspect marker and budget.');process.exitCode=1;});else if(process.argv.length===3&&process.argv[2]==='run')run().catch(()=>{console.error('Real editorial pilot refused or interrupted; no replay or private values logged. Inspect canonical budget and local marker.');process.exitCode=1;});else{console.error('Use plan or run');process.exitCode=1;}}
