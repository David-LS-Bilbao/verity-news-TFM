'use strict';
// One no-retry Jina request for a public HTML article that declared a paywall.
// Writes metadata only; never persists or prints the extracted article body.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const ROOT=path.resolve(__dirname,'../..'),DIR=path.join(ROOT,'tmp/real-sources');
const RUN='v2-phase2-paywall-20261209-v1',RESERVATION=10000;
const {openBudget}=require('../test-budget/guard.cjs');
const jina=require('./jina-probe.cjs');
function plan(){return{version:'verity-v2-jina-paywall-probe/v1',defaultConnects:false,runId:RUN,maxJinaCalls:1,noRetries:true,reservationMicrosEUR:RESERVATION,articleBodySaved:false,databaseWrites:0};}
function articleFromReport(raw){
 const file=path.resolve(raw||'');
 if(!file.startsWith(DIR+path.sep)||!path.basename(file).startsWith('phase2-access-')||fs.statSync(file).size>50000)throw Error('Access report refused');
 const report=JSON.parse(fs.readFileSync(file,'utf8'));
 if(report.version!=='verity-v2-public-access-probe/v1'||report.bodySaved!==false||report.paidCalls!==0)throw Error('Access evidence refused');
 const matches=report.results.filter(item=>item.status==='read'&&item.httpStatus===200&&item.freeFalse===true);
 if(matches.length!==1)throw Error('Expected exactly one observed subscriber article');
 const article={sourceId:'elpais',url:matches[0].url};
 jina.validateArticle(article);
 return article;
}
async function run(raw){
 const article=articleFromReport(raw),budget=openBudget();
 if(budget.inspect().remainingMicrosEUR<RESERVATION)throw Error('Cumulative budget exhausted');
 const marker=path.join(DIR,RUN+'.started.json');
 if(fs.existsSync(marker))throw Error('Paywall probe already consumed; no retry');
 const protocol={...plan(),article},planHash=crypto.createHash('sha256').update(JSON.stringify(protocol)).digest('hex');
 const key=jina.privateKey(),client=jina.actualClient(key);
 const transport=jina.createJinaTransport({article,apiKey:key,runId:RUN,planHash,maxCalls:1,profile:'whole-page'},{budget});
 fs.writeFileSync(marker,JSON.stringify({...protocol,planHash},null,2)+'\n',{flag:'wx'});
 const restore=transport.install();let outcome;
 try{
  const extracted=await client.scrapeUrl(article.url);
  const {detectPaywall}=require(path.join(ROOT,'backend/src/application/services/paywall-detector.ts'));
  const decision=detectPaywall({sourceDomain:'elpais.com',metadataFlags:extracted.metadataFlags,extractedText:extracted.content,snippet:''});
  outcome={status:'extracted',extractedChars:extracted.content?.length??0,metadataFlags:extracted.metadataFlags??null,
   policyStatus:decision.accessStatus,analysisBlocked:decision.analysisBlocked,accessReason:decision.accessReason};
 }catch{outcome={status:'extractor-failed',metadataFlags:null,policyStatus:null,analysisBlocked:null};}
 finally{restore();}
 const result={version:plan().version,runId:RUN,articleUrl:article.url,checkedAt:new Date().toISOString(),...outcome,
  transport:transport.inspect(),articleBodySaved:false,databaseWrites:0,invoice:false};
 fs.writeFileSync(path.join(DIR,RUN+'.report.json'),JSON.stringify(result,null,2)+'\n',{flag:'wx'});
 return result;
}
async function main(args){if(!args.length||args[0]==='plan'){console.log(JSON.stringify(plan()));return;}
 if(args.length!==2||args[0]!=='run')throw Error('Use plan or run <access-report>');
 const r=await run(args[1]);console.log(JSON.stringify({status:r.status,policyStatus:r.policyStatus,analysisBlocked:r.analysisBlocked,accessReason:r.accessReason,
  jinaCalls:r.transport.calls,httpStatus:r.transport.httpStatus,providerTokens:r.transport.providerTokens,articleBodySaved:r.articleBodySaved}));}
if(require.main===module)main(process.argv.slice(2)).catch(()=>{console.error('Jina paywall probe refused; no retry and no private data logged.');process.exitCode=1;});
module.exports={plan,articleFromReport,run};
