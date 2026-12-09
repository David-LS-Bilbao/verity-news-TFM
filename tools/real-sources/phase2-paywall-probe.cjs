'use strict';
// Bounded public HTML metadata check. No bypass, Jina, AI, database or saved HTML.
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '../..');
const LIMIT = 8, MAX_BYTES = 1_000_000;
async function main() {
  if (process.argv[2] !== 'run' || process.argv.length !== 4) {
    console.log(JSON.stringify({version:'verity-v2-public-access-probe/v1',defaultConnects:false,maxArticles:LIMIT,maxBytesPerArticle:MAX_BYTES,bodySaved:false,paidCalls:0}));
    return;
  }
  const file = path.resolve(process.argv[3]);
  if (!file.startsWith(path.join(ROOT,'tmp/real-sources') + path.sep)) throw Error('Report path refused');
  const source = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (source.version !== 'verity-v2-rss-catalog-probe/v1') throw Error('Source report refused');
  const items = source.results.filter(row => row.status === 'parsed' && row.references.some(ref => ref.module === 'verity'))
    .flatMap(row => row.sample || []).filter(item => {
      try { const url=new URL(item.url);return url.protocol==='https:'&&url.hostname==='elpais.com'&&!url.username&&!url.password&&(!url.port||url.port==='443')&&!url.hash; } catch { return false; }
    });
  const selected = [...new Map(items.map(item => [item.url,item])).values()].slice(0,LIMIT);
  const results = [];
  for (const item of selected) {
    try {
      const response = await fetch(item.url,{redirect:'error',signal:AbortSignal.timeout(10000),headers:{'User-Agent':'VerityNews-LocalProbe/1.0','Accept':'text/html'}});
      if (response.status !== 200 || !/text\/html/i.test(response.headers.get('content-type')||'')) {
        await response.body?.cancel();results.push({url:item.url,status:'unavailable',httpStatus:response.status});continue;
      }
      const reader=response.body.getReader(), chunks=[];let bytes=0;
      try { for (;;) { const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;
        if(bytes>MAX_BYTES){await reader.cancel();throw Error('size-limit');}chunks.push(Buffer.from(value)); } }
      finally {reader.releaseLock();}
      const html=Buffer.concat(chunks).toString('utf8');
      const freeFalse=/["']isAccessibleForFree["']\s*:\s*(?:false|["']false["'])/i.test(html);
      const freeTrue=/["']isAccessibleForFree["']\s*:\s*(?:true|["']true["'])/i.test(html);
      const subscriber=/["'](?:isSubscriberContent|isSuscriberContent)["']\s*:\s*(?:true|["']true["'])/i.test(html);
      results.push({url:item.url,status:'read',httpStatus:200,bytes,freeFalse,freeTrue,subscriber});
    } catch { results.push({url:item.url,status:'request-failed'}); }
  }
  const report={version:'verity-v2-public-access-probe/v1',checkedAt:new Date().toISOString(),results,bodySaved:false,paidCalls:0,databaseWrites:0};
  const output=path.join(ROOT,'tmp/real-sources/phase2-access-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json');
  fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
  console.log(JSON.stringify({report:path.relative(ROOT,output),read:results.filter(x=>x.status==='read').length,freeFalse:results.filter(x=>x.freeFalse).length,freeTrue:results.filter(x=>x.freeTrue).length,subscriber:results.filter(x=>x.subscriber).length,paidCalls:0}));
}
main().catch(()=>{console.error('Public access probe refused or failed; no article body saved.');process.exitCode=1;});
