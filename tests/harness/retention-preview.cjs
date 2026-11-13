"use strict";
const path=require('node:path'),crypto=require('node:crypto');
const {createRequire}=require('node:module');
const {requireIntegrationDatabase}=require('./database-guard.cjs');
const REFERENCE=new Date('2026-11-13T12:00:00.000Z');
const hash=value=>crypto.createHash('sha256').update(value).digest('hex');
function quote(name){return '"'+name.replace(/"/g,'""')+'"';}
async function names(client){return (await client.query("SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE' AND table_name<>'_prisma_migrations' ORDER BY table_name")).rows.map(r=>r.table_name);}
async function fingerprint(client){const tables=[];for(const name of await names(client)){const {rows}=await client.query(`SELECT COUNT(*)::int AS count,COALESCE(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text),'[]'::jsonb)::text AS data FROM public.${quote(name)} t`);tables.push({name,count:rows[0].count,sha256:hash(rows[0].data)});}return hash(JSON.stringify(tables));}
async function seed(client,module){
 const tables=await names(client);if(!tables.includes('ai_operation_runs'))throw Error('Prepared schema required');
 await client.query('BEGIN');
 try{
  await client.query('LOCK TABLE '+tables.map(name=>'public.'+quote(name)).join(',')+' IN EXCLUSIVE MODE');
  for(const name of tables){if((await client.query('SELECT COUNT(*)::int AS count FROM public.'+quote(name))).rows[0].count)throw Error('Retention fixture requires empty application tables');}
  const cutoff=new Date(REFERENCE.getTime()-180*86400000);
  const rows=[[new Date(cutoff.getTime()-1),new Date(REFERENCE.getTime()-1)],[cutoff,new Date(REFERENCE.getTime()-1)],[new Date(REFERENCE.getTime()-86400000),REFERENCE],[REFERENCE,null]];
  for(const [index,[created,expires]]of rows.entries())await client.query(`INSERT INTO ai_operation_runs(id,module,operation_key,request_id,correlation_id,status,debug_payload_json,debug_payload_expires_at,created_at,updated_at) VALUES($1,$2,'retention_fixture','fixture-request','fixture-correlation','COMPLETED',$3::jsonb,$4,$5,$5)`,[`77777777-7777-4777-8777-${String(index+1).padStart(12,'0')}`,module,expires?'{}':null,expires?expires.toISOString():null,created.toISOString()]);
  await client.query('COMMIT');
 }catch(error){await client.query('ROLLBACK');throw error;}
}
async function main(args,env=process.env){
 if(args.length!==1||!['verity','mba'].includes(args[0]))throw Error('Choose one disposable module');
 const module=args[0],url=requireIntegrationDatabase({module,env});
 const directory=path.resolve(__dirname,module==='verity'?'../../backend':'../../media-bias-atlas/backend');
 const req=createRequire(path.join(directory,'package.json'));
 const {Client}=req('pg');const client=new Client({connectionString:url,connectionTimeoutMillis:5000});let prisma;let phase='connection';
 try{
  await client.connect();
  const identity=(await client.query('SELECT current_database() AS db,current_user AS owner')).rows[0];
  if(identity.db!==(module==='verity'?'verity_news_integration_test':'media_bias_atlas_integration_test')||identity.owner!==(module==='verity'?'verity_integration':'mba_integration'))throw Error('Unexpected disposable database identity');
  phase='seed';await client.query("SET TIME ZONE 'UTC'");await seed(client,module);const before=await fingerprint(client);
  process.env.DATABASE_URL=url;process.env.NODE_ENV='production';process.env.BIAS_AI_PROVIDER='disabled';
  for(const key of Object.keys(process.env))if(/API_KEY|TOKEN|SECRET|CREDENTIAL|FIREBASE_|SENTRY_DSN/i.test(key))delete process.env[key];
  let outboundAttempts=0;const block=()=>{outboundAttempts++;throw Error('Provider network forbidden');};globalThis.fetch=block;
  for(const id of ['node:http','node:https']){const http=require(id);http.request=block;http.get=block;}
  phase='client-loading';req('ts-node').register({project:path.join(directory,'tsconfig.json')});
  const {PrismaClient}=req('@prisma/client');
  prisma=module==='verity'?new PrismaClient({adapter:new (req('@prisma/adapter-pg').PrismaPg)({connectionString:url})}):new PrismaClient();
  const {AIObservabilityService}=require(path.join(directory,'src/infrastructure/observability/ai-observability.service.ts'));
  phase='preview';const service=new AIObservabilityService(prisma,{});const preview=await service.previewRetentionPolicies(REFERENCE);
  const after=await fingerprint(client);
  if(before!==after||preview.deletableRuns!==1||preview.scrubbableDebugPayloads!==1||outboundAttempts!==0)throw Error('Retention preview assertion failed: '+JSON.stringify({beforeSha256:before,afterSha256:after,preview,outboundAttempts}));
  return {module,referenceDate:REFERENCE.toISOString(),preview,beforeSha256:before,afterSha256:after,databaseUnchanged:true,outboundAttempts,applied:false};
 }catch(error){const detail=String(error?.message??'Unknown error').replace(/postgres(?:ql)?:\/\/[^\s"']+/g,'<DB_URL_OMITTED>').slice(0,1200);throw Error('Retention test '+phase+': '+detail);}
 finally{if(prisma)await prisma.$disconnect();await client.end();}
}
module.exports={main,seed,quote};
if(require.main===module)main(process.argv.slice(2)).then(result=>console.log(JSON.stringify(result,null,2))).catch(error=>{console.error(String(error.message).replace(/postgres(?:ql)?:\/\/[^\s"']+/g,'<DB_URL_OMITTED>'));console.error('Only empty guarded disposable databases are supported. No cleanup or production fallback.');process.exitCode=1;});
