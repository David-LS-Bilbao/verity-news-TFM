'use strict';
// Explicit read-only V1 news snapshot. No application bootstrap, user tables or providers.
const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process'),{createHash}=require('node:crypto');
const ROOT=path.resolve(__dirname,'../..'),CONTAINER='verity-news-postgres',VOLUME='verity-news_postgres_data';
const RUN='v1-news-snapshot-20261115-v1',DIR=path.join(ROOT,'tmp/v1-reuse',RUN);
const MAX_BYTES=32*1024*1024,hash=x=>createHash('sha256').update(x).digest('hex');
function plan(){return{version:'verity-v1-news-snapshot/v1',defaultConnects:false,sourceContainer:CONTAINER,sourceVolume:VOLUME,readOnlyTransaction:true,metadataMaximum:10000,bodySampleMaximum:180,excludes:['users','favorites','chats','messages','search_history','internalReasoning','embeddings','credential values'],providerCalls:0,target:'ignored local corpus only; no UAT or production import'};}
function safeUrl(value){if(!value)return null;try{const u=new URL(value);if(!['http:','https:'].includes(u.protocol)||u.username||u.password||[...u.searchParams.keys()].some(k=>/token|api.?key|secret|signature|password|authorization/i.test(k)))return null;return value;}catch{return null;}}
function sanitizeAnalysis(raw){let parsed;try{parsed=typeof raw==='string'?JSON.parse(raw):raw;}catch{return null;}
 const visit=v=>Array.isArray(v)?v.map(visit):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).filter(([k])=>!/reasoning|chain.?of.?thought|api.?key|password|secret|token|authorization/i.test(k)).map(([k,x])=>[k,visit(x)])):v;
 return visit(parsed);
}
function assertSource(info){if(info?.Name!=='/'+CONTAINER||info?.Config?.Image!=='pgvector/pgvector:pg16'||info?.State?.Running!==true||!info.Mounts?.some(m=>m.Type==='volume'&&m.Name===VOLUME&&m.Destination==='/var/lib/postgresql/data'))throw Error('Original local V1 container required');}
function command(args,input){const r=spawnSync('docker',args,{cwd:ROOT,input,encoding:'utf8',maxBuffer:MAX_BYTES,timeout:60000,windowsHide:true});if(r.status!==0||r.error)throw Error('Docker snapshot command failed');return r.stdout;}
const SQL=`BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout='30s';
WITH ranked AS (
 SELECT id,row_number() OVER(PARTITION BY coalesce(category,'uncategorized') ORDER BY "publishedAt" DESC,id) rn
 FROM articles WHERE NOT analysis_blocked AND access_status NOT IN ('PAYWALLED','RESTRICTED') AND length(coalesce(content,''))>=800
), chosen AS (
 SELECT id FROM ranked WHERE rn<=8
 UNION SELECT id FROM articles WHERE NOT analysis_blocked AND access_status NOT IN ('PAYWALLED','RESTRICTED') AND analysis IS NOT NULL
 UNION SELECT id FROM articles WHERE NOT analysis_blocked AND access_status='PUBLIC'
), sample AS (
 SELECT a.id,a.title,a.description,a.content,a.url,a."urlToImage",a.source,a.author,a."publishedAt",a.category,a.language,a."topicId",a.summary,a."biasScore",a.analysis,a."analyzedAt",a.access_status,a.analysis_blocked
 FROM articles a JOIN chosen c USING(id) ORDER BY (a.access_status='PUBLIC') DESC,(a.analysis IS NOT NULL) DESC,a."publishedAt" DESC,a.id LIMIT 180
)
SELECT json_build_object(
 'source',json_build_object('database',current_database(),'serverVersion',current_setting('server_version'),'transactionReadOnly',current_setting('transaction_read_only'),'capturedAt',transaction_timestamp()),
 'inventory',json_build_object('articles',(SELECT count(*) FROM articles),'withBody800',(SELECT count(*) FROM articles WHERE length(coalesce(content,''))>=800),'withAnalysis',(SELECT count(*) FROM articles WHERE analysis IS NOT NULL),'sources',(SELECT count(*) FROM sources),'topics',(SELECT count(*) FROM topics),'oldest',(SELECT min("publishedAt") FROM articles),'newest',(SELECT max("publishedAt") FROM articles),'access',(SELECT json_agg(t) FROM(SELECT access_status,analysis_blocked,count(*) total FROM articles GROUP BY access_status,analysis_blocked ORDER BY access_status,analysis_blocked)t)),
 'articles',coalesce((SELECT json_agg(t) FROM(SELECT id,title,description,url,"urlToImage",source,author,"publishedAt",category,language,"topicId",access_status,analysis_blocked,length(coalesce(content,'')) content_chars,(analysis IS NOT NULL) has_historical_analysis FROM articles ORDER BY "publishedAt" DESC,id LIMIT 10000)t),'[]'::json),
 'sample',coalesce((SELECT json_agg(sample) FROM sample),'[]'::json),
 'sources',coalesce((SELECT json_agg(t) FROM(SELECT id,name,url,category,location,reliability,"isActive","createdAt","updatedAt" FROM sources ORDER BY id LIMIT 500)t),'[]'::json),
 'topics',coalesce((SELECT json_agg(t) FROM(SELECT id,name,slug,description,"order" FROM topics ORDER BY "order",id LIMIT 100)t),'[]'::json)
);
COMMIT;`;
function prepare(data){if(data.source?.database!=='verity_news'||data.source?.transactionReadOnly!=='on')throw Error('Read-only V1 database required');if(data.articles.length!==data.inventory.articles||data.sample.length>180||data.sources.length!==data.inventory.sources||data.topics.length!==data.inventory.topics)throw Error('Snapshot inventory incomplete');
 for(const a of data.articles){a.url=safeUrl(a.url);a.urlToImage=safeUrl(a.urlToImage);}
 for(const s of data.sources)s.url=safeUrl(s.url);
 for(const a of data.sample){if(a.analysis_blocked||['PAYWALLED','RESTRICTED'].includes(a.access_status))throw Error('Restricted body refused');a.url=safeUrl(a.url);a.urlToImage=safeUrl(a.urlToImage);a.contentSha256=hash(a.content||'');a.historicalAnalysis=sanitizeAnalysis(a.analysis);delete a.analysis;a.historicalPromptVersion='unknown-v1';a.provenance='V1 historical snapshot; not V2 generation or factual ground truth';a.currentPublicAccessVerified=false;a.bodyCompletenessVerified=false;}
 return data;
}
function keyNames(file){if(!fs.existsSync(file))return[];const names=[];for(const line of fs.readFileSync(file,'utf8').split(/\r?\n/)){const m=line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/);if(m)names.push(m[1]);}return [...new Set(names)].sort();}
function keyAvailability(){const names=keyNames(path.join(ROOT,'backend/.env'));return{file:'backend/.env',namesOnly:true,providers:{Gemini:names.includes('GEMINI_API_KEY'),Jina:names.includes('JINA_API_KEY'),NewsAPI:names.includes('NEWS_API_KEY')||names.includes('NEWSAPI_KEY')},note:'Names present only; credential validity not checked. Never import database/Firebase/jobs wholesale.'};}
async function run(){if(fs.existsSync(DIR))throw Error('Snapshot already exists; overwrite refused');const endpoint=command(['context','inspect','--format','{{.Endpoints.docker.Host}}']).trim();if(!/^(npipe:|unix:)/.test(endpoint))throw Error('Local Docker required');assertSource(JSON.parse(command(['inspect',CONTAINER]))[0]);
 const ignored=spawnSync('git',['-c','safe.directory='+ROOT.replaceAll('\\','/'),'check-ignore','tmp/v1-reuse/'+RUN+'/snapshot.json'],{cwd:ROOT,encoding:'utf8',windowsHide:true});if(ignored.status!==0)throw Error('Ignored snapshot directory required');
 const raw=command(['exec','-i',CONTAINER,'sh','-c','exec psql -X -q -A -t -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'],SQL);
 const data=prepare(JSON.parse(raw.trim())),corpus={...plan(),runId:RUN,...data},body=JSON.stringify(corpus,null,2)+'\n';
 const budget=require('../test-budget/guard.cjs').openBudget().inspect();
 const summary={...plan(),runId:RUN,source:data.source,inventory:data.inventory,copied:{metadata:data.articles.length,bodies:data.sample.filter(a=>a.content).length,historicalAnalyses:data.sample.filter(a=>a.historicalAnalysis).length,sources:data.sources.length,topics:data.topics.length,publicLabelled:data.sample.filter(a=>a.access_status==='PUBLIC').length,unknownAccess:data.sample.filter(a=>a.access_status==='UNKNOWN').length},snapshotSha256:hash(body),bytes:Buffer.byteLength(body),credentials:keyAvailability(),budget,importedIntoUAT:false};
 fs.mkdirSync(DIR,{recursive:true});fs.writeFileSync(path.join(DIR,'snapshot.json'),body,{flag:'wx',mode:0o600});fs.writeFileSync(path.join(DIR,'summary.json'),JSON.stringify(summary,null,2)+'\n',{flag:'wx'});
 const saved=fs.readFileSync(path.join(DIR,'snapshot.json'));if(hash(saved)!==summary.snapshotSha256)throw Error('Snapshot checksum mismatch');console.log(JSON.stringify(summary));return summary;
}
module.exports={plan,safeUrl,sanitizeAnalysis,assertSource,prepare,keyNames};
if(require.main===module){if(process.argv.length===2||process.argv[2]==='plan')console.log(JSON.stringify(plan()));else if(process.argv.length===3&&process.argv[2]==='run')run().catch(e=>{console.error(JSON.stringify({status:'snapshot-failed',category:e.name,privateValuesLogged:false}));process.exitCode=1;});else{console.error('Use plan or run');process.exitCode=1;}}
