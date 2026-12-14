/** Explicit live RSS pass into the owned local UAT only. No provider clients or keys. */
import path from 'node:path';
import assert from 'node:assert/strict';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { ManagedRssWorker } from '../src/infrastructure/admin/managed-rss.worker';
const ROOT=path.resolve(__dirname,'../..');
async function main(){
 const expected=process.argv[2],operation=process.argv[3],category=process.argv[4];
 const persistent=process.env.VERITY_LOCAL_PERSISTENT==='true';
 const session=persistent?(id:string)=>require(path.join(ROOT,'tools/local/settings.cjs')).session(id):require(path.join(ROOT,'tools/uat/rss.cjs')).session;
 if(persistent)await require(path.join(ROOT,'tools/local/operations.cjs')).requireSpace();
 session(expected);
 assert.equal(process.env.VERITY_UAT_SESSION,expected);
 assert.equal(process.env.VERITY_UAT_LIVE_RSS,'true');assert.equal(process.env.VERITY_UAT_OFFLINE_AI,'true');
 assert.equal(process.env.VERITY_AI_ENABLED,'false');assert.equal(process.env.VERITY_BACKGROUND_JOBS_ENABLED,'false');
 for(const name of ['GEMINI_API_KEY','GOOGLE_API_KEY','JINA_API_KEY','OPENAI_API_KEY','BIAS_AI_API_KEY','FIREBASE_PRIVATE_KEY','FIREBASE_CLIENT_EMAIL','ADMIN_API_SECRET','NODE_OPTIONS','HTTP_PROXY','HTTPS_PROXY'])assert.ok(!process.env[name]);
 assert.ok(operation==='all'||operation==='category'||(operation==='feed'&&/^[0-9a-f-]{36}$/.test(category)));
 const db=persistent?require(path.join(ROOT,'tools/local/settings.cjs')).requireLocalDatabase('verity',process.env):require(path.join(ROOT,'tests/harness/database-guard.cjs')).requireIntegrationDatabase({module:'verity',env:process.env});
 assert.equal(process.env.DATABASE_URL,db);
 const prisma=new PrismaClient({adapter:new PrismaPg({connectionString:db})});
 try{
  const identity=await prisma.$queryRaw<Array<{db:string;owner:string}>>`SELECT current_database() db,current_user owner`;
  assert.equal(identity[0].db,persistent?'verity_news_v2_local':'verity_news_integration_test');assert.equal(identity[0].owner,persistent?'verity_v2_local':'verity_integration');
  const before=await prisma.article.count();
  let inProgress: Promise<void> | null = null;
  const worker=new ManagedRssWorker(prisma,async()=>{
   session(expected);
   if(persistent){
    // Categories in the same batch share the concurrent storage measurement, never a cached permission.
    inProgress??=Promise.resolve(require(path.join(ROOT,'tools/local/operations.cjs')).requireSpace()).then(()=>{}).finally(()=>{inProgress=null;});
    await inProgress;
   }
  });
  if(operation==='feed'){
   const data=await worker.sync(category);
   session(expected);
   await prisma.$disconnect();
   process.stdout.write('UAT_RSS_RESULT '+JSON.stringify({version:'verity-uat-live-rss/v1',operation,data,paidAiCalls:0})+'\n',()=>process.exit(0));
   return;
  }
  const data=operation==='all'?await worker.all():await worker.category(category);
  const outcomes='results' in data?Object.values(data.results):[data];
  assert.ok(outcomes.some(result=>result.success&&result.totalFetched>0),'All RSS categories failed');
  session(expected);
  const totalArticles=await prisma.article.count(),latest=await prisma.article.findFirst({where:{NOT:{url:{startsWith:'https://fixture.example.invalid/'}}},orderBy:{publishedAt:'desc'},select:{publishedAt:true}});
  const result={version:'verity-uat-live-rss/v1',operation,data,before,totalArticles,newArticles:totalArticles-before,successfulCategories:outcomes.filter(x=>x.success&&x.totalFetched>0).length,failedCategories:outcomes.filter(x=>!x.success).length,latestPublication:latest?.publishedAt.toISOString(),checkedAt:new Date().toISOString(),paidAiCalls:0,articleBodiesSaved:false};
  await prisma.$disconnect();
  process.stdout.write('UAT_RSS_RESULT '+JSON.stringify(result)+'\n',()=>process.exit(0));
 }catch(error){await prisma.$disconnect();throw error;}
}
const work=process.env.VERITY_LOCAL_PERSISTENT==='true'?()=>require(path.join(ROOT,'tools/local/locks.cjs')).withWriter('rss',main,process.env,{wait:process.argv[3]!=='feed'}):main;
Promise.resolve().then(work).catch(()=>{console.error('Live RSS worker failed; private values omitted.');process.exit(1);});
