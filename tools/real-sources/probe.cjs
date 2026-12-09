'use strict';
// Read-only source probe. No application bootstrap, credentials, DB, providers or paid extraction.
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const ROOT=path.resolve(__dirname,'../..');
const SOURCES=Object.freeze([
 Object.freeze({id:'rtve',name:'RTVE',feed:'https://www.rtve.es/api/noticias.rss',hosts:Object.freeze(['www.rtve.es','rtve.es']),documentation:'https://www.rtve.es/rss/'}),
 Object.freeze({id:'bbc',name:'BBC News',feed:'https://feeds.bbci.co.uk/news/world/rss.xml',hosts:Object.freeze(['feeds.bbci.co.uk','www.bbc.co.uk','www.bbc.com','bbc.co.uk','bbc.com']),documentation:'https://operations.bbc.co.uk/platform/feeds/UkNews.htm'}),
 Object.freeze({id:'guardian',name:'The Guardian',feed:'https://www.theguardian.com/world/rss',hosts:Object.freeze(['www.theguardian.com','theguardian.com']),documentation:'https://www.theguardian.com/help/feeds'}),
 Object.freeze({id:'eldiario',name:'elDiario.es',feed:'https://www.eldiario.es/rss/',hosts:Object.freeze(['www.eldiario.es','eldiario.es']),documentation:'https://www.eldiario.es/Feeds.html'}),
 Object.freeze({id:'elpais',name:'EL PAÍS',feed:'https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/portada',hosts:Object.freeze(['elpais.com','www.elpais.com']),documentation:'https://elpais.com/info/rss/'}),
]);
const DEFAULT_IDS=Object.freeze(['rtve','bbc','guardian']);
const LIMITS=Object.freeze({requests:12,articlesPerFeed:2,maxBytes:2000000,timeoutMs:15000,maxRedirects:2});
const hash=text=>createHash('sha256').update(text).digest('hex');
function plan(){return {version:'verity-real-sources-probe/v1',defaultConnects:false,sources:SOURCES.filter(x=>DEFAULT_IDS.includes(x.id)).map(({id,name,feed,documentation})=>({id,name,feed,documentation})),alternatives:SOURCES.filter(x=>!DEFAULT_IDS.includes(x.id)).map(({id,name,feed,documentation})=>({id,name,feed,documentation})),limits:LIMITS,scope:'direct GET, installed RSS parser and HTML paragraph candidate; not app ingestion, Jina or model quality',saved:'metadata/status/length/hash only; no body text',paidCalls:0};}
function approvedUrl(raw,source){
 if(!SOURCES.includes(source))throw Error('source-not-approved');
 let url;try{url=new URL(raw);}catch{throw Error('invalid-url');}
 if(url.protocol!=='https:'||url.username||url.password||url.hash||url.port&&url.port!=='443'||!source.hosts.includes(url.hostname))throw Error('destination-not-approved');
 return url;
}
function dependencies(){const {createRequire}=require('node:module'),req=createRequire(path.join(ROOT,'backend/package.json')),Parser=req('rss-parser');return{parser:new Parser(),cheerio:req('cheerio')};}
function createReader({fetchImpl=globalThis.fetch,limits=LIMITS}={}){
 let requests=0;
 return{count:()=>requests,async read(raw,source){
  let url=approvedUrl(raw,source);
  for(let redirect=0;redirect<=limits.maxRedirects;redirect++){
   if(requests>=limits.requests)throw Error('request-limit');requests++;
   const response=await fetchImpl(url.href,{method:'GET',redirect:'manual',signal:AbortSignal.timeout(limits.timeoutMs),headers:{'User-Agent':'VerityNews-LocalSourceProbe/1.0 (read-only; no-bypass)',Accept:'application/rss+xml,application/xml,text/xml,text/html;q=0.8'}});
   if([301,302,303,307,308].includes(response.status)){
    await response.body?.cancel();if(redirect===limits.maxRedirects)throw Error('redirect-limit');
    const location=response.headers.get('location');if(!location)throw Error('redirect-without-location');url=approvedUrl(new URL(location,url).href,source);continue;
   }
   const type=response.headers.get('content-type')||'';
   if(response.status!==200){await response.body?.cancel();return {status:response.status,url:url.href,type,bytes:0,text:''};}
   const length=response.headers.get('content-length');if(length&&Number(length)>limits.maxBytes){await response.body?.cancel();throw Error('body-limit');}
   const chunks=[];let bytes=0;const reader=response.body?.getReader();if(!reader)return{status:response.status,url:url.href,type,bytes:0,text:''};
   try{for(;;){const chunk=await reader.read();if(chunk.done)break;bytes+=chunk.value.byteLength;if(bytes>limits.maxBytes){await reader.cancel();throw Error('body-limit');}chunks.push(Buffer.from(chunk.value));}}finally{reader.releaseLock();}
   return{status:response.status,url:url.href,type,bytes,text:Buffer.concat(chunks).toString('utf8')};
  }
  throw Error('redirect-limit');
 }};
}
function reason(error){const value=error?.message;return['source-not-approved','invalid-url','destination-not-approved','request-limit','redirect-limit','redirect-without-location','body-limit','not-rss','unsafe-xml','not-html'].includes(value)?value:error?.name==='TimeoutError'||error?.name==='AbortError'?'timeout':'network-or-parse-error';}
function analyzeHtml(html,source,cheerio,includeText=false){
 const $=cheerio.load(html),paywall=[];
 $('script[type="application/ld+json"]').each((_index,node)=>{
  try{const value=JSON.parse($(node).text());const visit=x=>{if(!x||typeof x!=='object')return;if(x.isAccessibleForFree===false||x.isAccessibleForFree==='false')paywall.push(true);if(Array.isArray(x))x.forEach(visit);else for(const key of ['@graph','mainEntity','hasPart'])visit(x[key]);};visit(value);}catch{}
 });
 $('script,style,noscript,nav,footer,aside').remove();
 const selectors=source.id==='bbc'?['[data-component="text-block"] p','article p']:source.id==='guardian'?['.article-body-commercial-selector p','[data-gu-name="body"] p','article p']:source.id==='eldiario'?['.article-text p','.article-body p','article p']:['.article-body p','.text p','article p'];
 let text='';let selector=null;
 for(const candidate of selectors){const extracted=$(candidate).map((_i,n)=>$(n).text().trim()).get().filter(Boolean).join('\n\n').replace(/[ \t]+/g,' ').trim();if(extracted.length>text.length){text=extracted;selector=candidate;}}
 const description=($('meta[name="description"]').attr('content')||$('meta[property="og:description"]').attr('content')||'').trim();
 return{status:paywall.length?'declared-restricted':text.length>=1000?'readable-candidate':text.length?'short-candidate':'metadata-only',paywallDeclared:paywall.length>0,extractedChars:paywall.length?0:text.length,paragraphSelector:selector,contentSha256:paywall.length||!text?null:hash(text),metadataDescriptionChars:description.length,bodyCompletenessVerified:false,...(includeText&&!paywall.length?{bodyText:text}:{})};
}
async function run({fetchImpl=globalThis.fetch,clock=()=>new Date(),modules,onArticle,sources:sourceIds=DEFAULT_IDS,requestLimit=sourceIds.length===1?3:12}={}){
 if(!Array.isArray(sourceIds)||sourceIds.length<1||sourceIds.length>3||new Set(sourceIds).size!==sourceIds.length||sourceIds.some(id=>!SOURCES.some(s=>s.id===id)))throw Error('source-selection-not-approved');
 if(!Number.isInteger(requestLimit)||requestLimit<1||requestLimit>12||(sourceIds.length===1&&requestLimit>3))throw Error('request-limit-not-approved');
 const selected=sourceIds.map(id=>SOURCES.find(s=>s.id===id));
 const {parser,cheerio}=modules||dependencies(),reader=createReader({fetchImpl,limits:{...LIMITS,requests:requestLimit}}),results=[];
 for(const source of selected){
  const item={id:source.id,name:source.name,feedUrl:source.feed,documentation:source.documentation,feed:null,articles:[]};results.push(item);
  try{
   const feed=await reader.read(source.feed,source);item.feed={httpStatus:feed.status,finalUrl:feed.url,contentType:feed.type,bytes:feed.bytes};
   if(feed.status!==200){item.feed.outcome='http-unavailable';continue;}
   if(!/^\s*(?:<\?xml[^>]*>\s*)?<(?:rss|feed|rdf:RDF)\b/i.test(feed.text))throw Error('not-rss');if(/<!DOCTYPE|<!ENTITY/i.test(feed.text))throw Error('unsafe-xml');
   const parsed=await parser.parseString(feed.text);const dated=(parsed.items||[]).map((x,index)=>({x,index,date:new Date(x.isoDate||x.pubDate||0)}));dated.sort((a,b)=>(Number.isFinite(+b.date)?+b.date:0)-(Number.isFinite(+a.date)?+a.date:0)||a.index-b.index);
   item.feed.outcome='parsed';item.feed.items=dated.length;item.feed.sha256=hash(feed.text);item.feed.newestPublishedAt=dated[0]&&Number.isFinite(+dated[0].date)&&+dated[0].date>0?dated[0].date.toISOString():null;
   const seen=new Set();
   for(const {x,date}of dated){if(item.articles.length>=LIMITS.articlesPerFeed)break;if(!x.link||seen.has(x.link))continue;seen.add(x.link);
    const article={url:String(x.link),title:String(x.title||'').slice(0,300),publishedAt:Number.isFinite(+date)&&+date>0?date.toISOString():null};item.articles.push(article);
    try{const result=await reader.read(article.url,source);Object.assign(article,{httpStatus:result.status,finalUrl:result.url,contentType:result.type,bytes:result.bytes});if(result.status!==200){article.status=[401,403,429].includes(result.status)?'access-blocked':'http-unavailable';continue;}if(!/text\/html|application\/xhtml\+xml/i.test(result.type))throw Error('not-html');const {bodyText,...analysis}=analyzeHtml(result.text,source,cheerio,Boolean(onArticle));Object.assign(article,analysis);if(onArticle&&analysis.status==='readable-candidate'){try{await onArticle({metadata:{...article,sourceId:source.id,sourceName:source.name},text:bodyText});}catch{throw Object.assign(Error('article-consumer-failed'),{consumerFailure:true});}}}catch(error){if(error?.consumerFailure)throw error;article.status='probe-failed';article.reason=reason(error);}
   }
  }catch(error){if(error?.consumerFailure)throw error;item.feed={...item.feed,outcome:'probe-failed',reason:reason(error)};}
 }
 return{version:'verity-real-sources-probe/v1',checkedAt:clock().toISOString(),requests:reader.count(),paidCalls:0,databaseWrites:0,sourceLimit:selected.length,articleLimit:selected.length*2,requestLimit,scope:plan().scope,bodyTextSaved:false,results};
}
async function runArticles({articles,fetchImpl=globalThis.fetch,clock=()=>new Date(),modules,onArticle}={}){
 if(!Array.isArray(articles)||articles.length<1||articles.length>2||new Set(articles.map(a=>a?.sourceId)).size!==articles.length||new Set(articles.map(a=>a?.url)).size!==articles.length)throw Error('article-selection-not-approved');
 const selected=articles.map(item=>{
  if(!item||typeof item.sourceId!=='string'||typeof item.url!=='string'||item.title!==undefined&&typeof item.title!=='string'||item.sourceContentSha256!==undefined&&item.sourceContentSha256!==null&&!/^[a-f0-9]{64}$/.test(item.sourceContentSha256))throw Error('article-selection-not-approved');
  const source=SOURCES.find(source=>source.id===item.sourceId);approvedUrl(item.url,source);
  return {source,item};
 });
 const {cheerio}=modules||dependencies(),reader=createReader({fetchImpl,limits:{...LIMITS,requests:4}}),results=[];
 for(const {source,item}of selected){
  const date=item.publishedAt?new Date(item.publishedAt):null;
  const article={sourceId:source.id,sourceName:source.name,url:item.url,title:(item.title||'').slice(0,300),publishedAt:date&&Number.isFinite(+date)?date.toISOString():null,priorContentSha256:item.sourceContentSha256||null,contentChanged:null};results.push(article);
  try{
   const response=await reader.read(item.url,source);Object.assign(article,{httpStatus:response.status,finalUrl:response.url,contentType:response.type,bytes:response.bytes});
   if(response.status!==200){article.status=[401,403,429].includes(response.status)?'access-blocked':'http-unavailable';continue;}
   if(!/text\/html|application\/xhtml\+xml/i.test(response.type))throw Error('not-html');
   const {bodyText,...analysis}=analyzeHtml(response.text,source,cheerio,Boolean(onArticle));Object.assign(article,analysis);
   if(article.priorContentSha256&&analysis.contentSha256)article.contentChanged=article.priorContentSha256!==analysis.contentSha256;
   if(onArticle&&analysis.status==='readable-candidate'){
    try{await onArticle({metadata:{...article},text:bodyText});}catch{throw Object.assign(Error('article-consumer-failed'),{consumerFailure:true});}
   }
  }catch(error){if(error?.consumerFailure)throw error;article.status='probe-failed';article.reason=reason(error);}
 }
 return{version:'verity-real-articles-probe/v1',checkedAt:clock().toISOString(),requests:reader.count(),requestLimit:4,articleLimit:2,paidCalls:0,databaseWrites:0,bodyTextSaved:false,scope:plan().scope,results};
}
async function main(args){if(!args.length||args.length===1&&args[0]==='plan'){console.log(JSON.stringify(plan(),null,2));return;}if(args[0]!=='run'||args.length>2||args.length===2&&args[1]!=='eldiario')throw Error('Use plan, run or run eldiario');
 const result=await run(args[1]?{sources:[args[1]]}:{}),dir=path.join(ROOT,'tmp/real-sources');fs.mkdirSync(dir,{recursive:true});const file=path.join(dir,'probe-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json');fs.writeFileSync(file,JSON.stringify(result,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify({report:path.relative(ROOT,file),requests:result.requests,paidCalls:0,results:result.results.map(x=>({id:x.id,feed:x.feed?.outcome,items:x.feed?.items,newestPublishedAt:x.feed?.newestPublishedAt,articles:x.articles.map(a=>({status:a.status,httpStatus:a.httpStatus,extractedChars:a.extractedChars,reason:a.reason}))}))}));
}
module.exports={SOURCES,DEFAULT_IDS,LIMITS,plan,approvedUrl,createReader,analyzeHtml,run,runArticles,main};
if(require.main===module)main(process.argv.slice(2)).catch(()=>{console.error('Real-source probe refused; no private values or article bodies logged.');process.exitCode=1;});
