'use strict';
const path=require('node:path');
const {createRequire}=require('node:module');
const {requireIntegrationDatabase}=require('./database-guard.cjs');
const mba=require('./mba-reader-fixture.cjs');
const ROOT=path.resolve(__dirname,'../..');
const IDS=Object.freeze({article:'98765432-0000-4000-8000-000000000001',other:'98765432-0000-4000-8000-000000000002'});
async function withVerity(env,action){
 const connectionString=requireIntegrationDatabase({module:'verity',env});
 const req=createRequire(path.join(ROOT,'backend/package.json'));
 const client=new(req('pg').Client)({connectionString,connectionTimeoutMillis:5000,query_timeout:10000});
 try{await client.connect();const {rows}=await client.query('SELECT current_database() db,current_user owner');
 if(rows[0].db!=='verity_news_integration_test'||rows[0].owner!=='verity_integration')throw Error('Disposable Verity database required');
 return await action(client);}finally{await client.end();}
}
// The access-audit migration creates one coordination row even on a fresh DB.
async function assertFreshVerity(client){
 const {rows}=await client.query("SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename<>'_prisma_migrations'");
 if(!rows.some(row=>row.tablename==='admin_authority_state'))throw Error('Missing authority migration');
 for(const {tablename} of rows){
  if(!/^[a-z_]+$/.test(tablename))throw Error('Unknown table');
  if(tablename==='admin_authority_state'){
   const state=await client.query('SELECT id, active_operation_id FROM public.admin_authority_state');
   if(state.rows.length!==1||state.rows[0].id!=='global'||state.rows[0].active_operation_id!==null)
    throw Error('Expected idle global authority state');
   continue;
  }
  const count=await client.query('SELECT count(*) count FROM public."'+tablename+'"');
  if(Number(count.rows[0].count)!==0)throw Error('Refusing nonempty Verity database');
 }
}
async function seedVerity(env,identities){
 return withVerity(env,async client=>{
  await client.query('BEGIN');
  try{
   await assertFreshVerity(client);
   for(const [index,user]of identities.entries())await client.query('INSERT INTO users (id,email,name,location,"createdAt","updatedAt") VALUES ($1,$2,$3,$4,NOW(),NOW())',[user.uid,user.email,user.displayName,'fixture-city-'+index]);
   for(const [key,id]of Object.entries(IDS))await client.query('INSERT INTO articles (id,title,url,source,"publishedAt",summary,analysis,"internalReasoning","analyzedAt","updatedAt") VALUES ($1,$2,$3,$4,NOW(),$5,$6,$7,NOW(),NOW())',[id,'Ecosystem fixture '+key,'https://fixture.example.invalid/'+key,'Ecosystem fixture','Synthetic local summary',JSON.stringify({summary:'Synthetic local summary',biasScore:0}),'private-fixture-reasoning']);
   await client.query('INSERT INTO favorites ("userId","articleId","unlockedAnalysis") VALUES ($1,$2,true)',[identities[0].uid,IDS.article]);
   await client.query('COMMIT');return IDS;
  }catch(error){await client.query('ROLLBACK');throw error;}
 });
}
async function seed(env,identities){await seedVerity(env,identities);return mba.withDatabase(mba.seed,env);}
async function snapshot(env){return mba.withDatabase(mba.snapshot,env);}
module.exports={IDS,withVerity,assertFreshVerity,seedVerity,seed,snapshot};
