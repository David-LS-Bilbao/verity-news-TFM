'use strict';
// Manual development data only: never evaluates quality or dispatches a provider request.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{createRequire}=require('node:module');
const {requireIntegrationDatabase}=require('../../tests/harness/database-guard.cjs');
const ROOT=path.resolve(__dirname,'../..');
const sha=value=>crypto.createHash('sha256').update(value).digest('hex');
function validate(env,identities){
 const connectionString=requireIntegrationDatabase({module:'verity',env});requireIntegrationDatabase({module:'mba',env});
 if(env.FIREBASE_PROJECT_ID!=='verity-news-staging-768c7'||env.DATABASE_URL!==connectionString)throw Error('Explicit isolated staging target required');
 if(!Array.isArray(identities)||identities.length!==3||new Set(identities.map(u=>u.uid)).size!==3||identities.some(u=>typeof u.uid!=='string'||!/^verity-validation-[a-zA-Z0-9-]+$/.test(u.uid)||typeof u.email!=='string'||!u.email.startsWith('verity-validation-')||!u.email.endsWith('@example.invalid')||typeof u.displayName!=='string'||!u.displayName.startsWith('verity-validation:')))throw Error('Only three owned temporary staging identities are allowed');
 return connectionString;
}
function artifact(directory,name,max){
 const file=path.join(directory,name+'.json'),before=fs.lstatSync(file);if(!before.isFile()||before.isSymbolicLink()||before.size<1||before.size>max)throw Error('Unsafe qualification artifact');
 const fd=fs.openSync(file,fs.constants.O_RDONLY|(fs.constants.O_NOFOLLOW||0));try{const opened=fs.fstatSync(fd);if(!opened.isFile()||opened.ino!==before.ino||opened.dev!==before.dev||opened.size!==before.size)throw Error('Qualification artifact changed');const raw=fs.readFileSync(fd,'utf8');if(Buffer.byteLength(raw)>max)throw Error('Oversized qualification artifact');return JSON.parse(raw);}finally{fs.closeSync(fd);}
}
function qualified(){
 const protocol=require('../embedding-eval/qualification-run-v2.cjs'),current=protocol.plan();protocol.assertCurrent(current);
 require('../ci/qualification-replay-v2.cjs').approved(current.planHash);
 let directory=ROOT;for(const part of ['tmp','phase3','rag-qualification-v2',current.planHash]){directory=path.join(directory,part);const stat=fs.lstatSync(directory);if(!stat.isDirectory()||stat.isSymbolicLink())throw Error('Unsafe qualification directory');}
 const plan=artifact(directory,'plan',2*1024*1024),ledger=artifact(directory,'ledger',16*1024*1024),result=artifact(directory,'result',2*1024*1024),{planHash,...body}=plan;
 if(planHash!==current.planHash||sha(JSON.stringify(body))!==current.planHash||plan.version!=='rag-qualification/v2'||ledger.version!=='rag-qualification-ledger/v2'||ledger.planHash!==planHash||result.planHash!==planHash||result.version!=='rag-qualification-result/v2'||result.productionCut!==false||result.previousHeldoutReused!==false)throw Error('Completed reviewed qualification provenance required');
 const context=require('../embedding-eval/qualification-context-v2.cjs'),m=context.materialize(),tasks=context.buildRequests(m);
 if(m.articles.length!==32||m.chunks.length!==64||m.queries.length!==96||tasks.length!==160||!Array.isArray(ledger.vectors)||ledger.vectors.length!==160||!Array.isArray(ledger.attempts)||ledger.attempts.length<160)throw Error('Unexpected qualification inventory');
 const vectors=new Map();for(const row of ledger.vectors){if(vectors.has(row.key))throw Error('Duplicate saved vector');vectors.set(row.key,row);}
 for(const [i,t]of tasks.entries()){const v=vectors.get(t.key),a=ledger.attempts[i];if(!v||v.namespace!==m.namespace||v.requestHash!==t.requestHash||t.requestHash!==sha(JSON.stringify(t.body))||a.kind!=='embedding-'+t.kind||a.requestHash!==t.requestHash||a.reservationMicrosEUR!==385||a.status!=='response_received'||a.httpStatus!==200||!Array.isArray(v.vector)||v.vector.length!==768||v.vector.some(n=>typeof n!=='number'||!Number.isFinite(n))||Math.abs(Math.hypot(...v.vector)-1)>1e-5)throw Error('Saved embedding provenance mismatch');}
 const ids=m.articles.map(a=>a.id);if(new Set(ids).size!==32||ids.some(id=>!/^87000000-0000-4000-8000-\d{12}$/.test(id)))throw Error('Unexpected fixture identities');
 // No score, retrieval ranking, labels inspection or provider call is performed here.
 return {planHash,m,tasks,vectors};
}
function analysis(article,index){
 const quote=(article.content.match(/[^.!?]+[.!?]/)||[article.content.slice(0,180)])[0].trim(),summary='[FICTICIO · PRECALCULADO] '+article.content.split('\n\n')[0].split(/(?<=[.!?])\s/).slice(0,2).join(' '),deep=index<2,biasRaw=index%3===0?0:2;
 return {summary,analysisModeUsed:deep?'deep':'standard',qualityNotice:'Ejemplo de interfaz redactado a mano para pruebas; no calculado por IA.',biasScore:Math.abs(biasRaw)/10,biasRaw,biasScoreNormalized:Math.abs(biasRaw)/10,biasIndicators:biasRaw?['Ejemplo sintético de encuadre']:[],biasComment:'Valor de demostración; no es una evaluación real de un medio.',articleLeaning:'indeterminada',leaningConfidence:'baja',clickbaitScore:5,reliabilityScore:60,traceabilityScore:55,factualityStatus:'plausible_but_unverified',evidence_needed:['No se han contrastado fuentes externas: noticia completamente ficticia.'],should_escalate:false,reliabilityComment:'Sólo muestra de interfaz; no certifica veracidad.',sentiment:'neutral',mainTopics:['Actualidad local'],factCheck:{claims:[quote],verdict:'SupportedByArticle',reasoning:'La frase figura en el texto sintético; no verifica hechos del mundo real.'},...(deep?{deep:{sections:{known:[quote],unknown:['No constan comprobaciones externas en este ejemplo ficticio.'],quotes:[quote],risks:['No interpretar un dato sintético como una noticia real.']}}}:{})};
}
async function seed(env,identities){
 const connectionString=validate(env,identities),q=qualified();
 // Existing fixture enforces empty application tables and seeds owned users plus the MBA reader sample.
 const mbaSnapshot=await require('../../tests/harness/ecosystem-fixture.cjs').seed(env,identities);
 const local=createRequire(path.join(ROOT,'backend/package.json'));local('ts-node').register({project:path.join(ROOT,'backend/tsconfig.json'),transpileOnly:true});
 const {PrismaClient}=local('@prisma/client'),{PrismaPg}=local('@prisma/adapter-pg');
 const {ParallelEmbeddingIndex,DEFAULT_DESCRIPTOR,descriptorId,sourceHash}=require('../../backend/src/infrastructure/rag/parallel-embedding-index.ts');
 const {ParallelEmbeddingBackfillService}=require('../../backend/src/application/services/parallel-embedding-backfill.service.ts');
 if(descriptorId(DEFAULT_DESCRIPTOR)!==q.m.namespace)throw Error('Current namespace differs from saved vectors');
 const prisma=new PrismaClient({adapter:new PrismaPg({connectionString})}),ids=q.m.articles.map(a=>a.id),allowed=new Set(ids),topicIds=Array.from({length:4},(_,i)=>'98640000-0000-4000-8000-'+String(i+1).padStart(12,'0')),blockedIds=['98650000-0000-4000-8000-000000000001','98650000-0000-4000-8000-000000000002'];
 try{
  const db=await prisma.$queryRawUnsafe('SELECT current_database() db,current_user owner');if(db[0]?.db!=='verity_news_integration_test'||db[0]?.owner!=='verity_integration')throw Error('Disposable database identity mismatch');
  await prisma.$transaction(async tx=>{
   if(await tx.article.count({where:{id:{in:[...ids,...blockedIds]}}})||await tx.topic.count({where:{id:{in:topicIds}}}))throw Error('UAT refuses existing fixture identities');
   await tx.topic.createMany({data:['Local','Economía','Ciencia','Sociedad'].map((name,i)=>({id:topicIds[i],name,slug:['local','economia','ciencia','sociedad'][i],description:'Categoría ficticia para pruebas locales',order:i}))});
   for(const [i,a]of q.m.articles.entries()){const value=analysis(a,i);await tx.article.create({data:{id:a.id,title:a.title,content:a.content,description:'[FICTICIO] Noticia sintética para pruebas de uso, sin hechos reales.',url:'https://uat.example.invalid/noticias/'+a.id,urlToImage:null,source:'Pruebas ficticias UAT',author:'Redacción sintética UAT',publishedAt:new Date(Date.now()-i*3600000),language:a.language,topicId:topicIds[i%4],category:['local','economia','ciencia','sociedad'][i%4],accessStatus:a.accessStatus,analysisBlocked:a.analysisBlocked,summary:value.summary,biasScore:value.biasScore,analysis:JSON.stringify(value),analyzedAt:new Date(),internalReasoning:null}});}
   for(const [i,id]of blockedIds.entries())await tx.article.create({data:{id,title:i?'[FICTICIO] Documento con acceso restringido':'[FICTICIO] Noticia tras un muro de pago',description:'Ejemplo de acceso limitado para comprobar la interfaz.',content:null,url:'https://uat.example.invalid/bloqueadas/'+id,urlToImage:null,source:'Pruebas ficticias UAT',author:'Redacción sintética UAT',publishedAt:new Date(),language:'es',topicId:topicIds[0],accessStatus:i?'RESTRICTED':'PAYWALLED',analysisBlocked:true,accessReason:i?'Contenido restringido en el escenario de prueba':'Muro de pago simulado; no se accede al contenido',summary:null,biasScore:null,analysis:null,analyzedAt:null,internalReasoning:null}});
   await tx.favorite.createMany({data:ids.map(articleId=>({userId:identities[0].uid,articleId,unlockedAnalysis:true}))});
   await tx.favorite.createMany({data:ids.slice(2,4).map(articleId=>({userId:identities[1].uid,articleId,unlockedAnalysis:true}))});
  });
  const index=new ParallelEmbeddingIndex(prisma,DEFAULT_DESCRIPTOR);
  const scoped={id:index.id,planBatch:async options=>{const selected=ids.slice().sort().filter(id=>options.afterArticleId===undefined||id>options.afterArticleId).slice(0,options.limit+1),items=[];for(const articleId of selected.slice(0,options.limit)){const page=await index.planBatch({limit:1,scope:{articleId}});if(page.items.length!==1||page.items[0].articleId!==articleId||page.items[0].sourceHash!==sourceHash(q.m.articles.find(a=>a.id===articleId)))throw Error('Manual UAT source differs from qualified snapshot');items.push(page.items[0]);}return {items,nextCursor:selected.length>options.limit?items.at(-1).articleId:null};},claim:item=>{if(!allowed.has(item.articleId))throw Error('Foreign UAT claim');return index.claim(item);},complete:(claim,v)=>index.complete(claim,v),markUncertain:claim=>index.markUncertain(claim)};
  const docs=q.tasks.filter(t=>t.kind==='document'),byText=new Map(docs.map(t=>[t.text,t]));if(docs.length!==64||byText.size!==64)throw Error('Ambiguous saved documents');let reused=0;
  const provider={async embed(kind,text){if(kind!=='document')throw Error('Only saved documents may be indexed');const task=byText.get(text.trim()),record=task&&q.vectors.get(task.key);if(!record||record.namespace!==index.id)throw Error('No exact paid vector for UAT chunk');reused++;return [...record.vector];}};
  const backfill=new ParallelEmbeddingBackfillService(scoped,provider),result=await backfill.run({limit:100,maxCalls:64});if(result.completed!==32||result.calls!==64||result.stale||result.paused||reused!==64)throw Error('Incomplete manual UAT index');
  return {version:'verity-uat-fixture/v1',purpose:'manual development only; no quality evaluation',articles:36,qualifiedArticles:32,indexed:32,reusedDocumentVectors:64,newProviderCalls:0,topics:4,blockedArticles:2,standardArticles:30,deepArticles:2,qualificationHash:q.planHash,namespace:q.m.namespace,readerAUnlocked:32,readerBUnlocked:2,mbaSnapshot};
 }finally{await prisma.$disconnect();}
}
module.exports={validate,qualified,analysis,seed};
