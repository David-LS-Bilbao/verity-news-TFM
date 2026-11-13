"use strict";
const path=require('node:path');
const {createRequire}=require('node:module');
const {createHash}=require('node:crypto');
const {requireIntegrationDatabase}=require('./database-guard.cjs');
const ID=Object.freeze({countryES:'33333333-3333-4333-8333-333333333333',countryFR:'44444444-4444-4444-8444-444444444444',outletA:'11111111-1111-4111-8111-111111111111',outletB:'22222222-2222-4222-8222-222222222222',feedA:'55555555-5555-4555-8555-555555555555',feedB:'66666666-6666-4666-8666-666666666666'});
const DATE='2026-11-10T12:00:00.000Z';
const digest=value=>createHash('sha256').update(value).digest('hex');
const uuid=(prefix,index)=>`${prefix}000000-0000-4000-8000-${String(index).padStart(12,'0')}`;
function quoteTable(name){if(!/^[a-z][a-z0-9_]*$/.test(name))throw Error('Unexpected public table');return 'public."'+name+'"';}
async function verifyDatabase(client){
 const {rows}=await client.query('SELECT current_database() AS database, current_user AS owner');
 if(rows[0]?.database!=='media_bias_atlas_integration_test'||rows[0]?.owner!=='mba_integration')throw Error('Disposable MBA database identity mismatch');
}
async function tableNames(client){const {rows}=await client.query("SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE' AND table_name<>'_prisma_migrations' ORDER BY table_name");if(!rows.length)throw Error('Prepared MBA schema required');return rows.map(row=>row.table_name);}
async function withDatabase(action,env=process.env){
 // Must succeed before importing or instantiating any DB client.
 const url=requireIntegrationDatabase({module:'mba',env});
 const localRequire=createRequire(path.resolve(__dirname,'../../media-bias-atlas/backend/package.json'));
 const {Client}=localRequire('pg');const client=new Client({connectionString:url,connectionTimeoutMillis:5000,query_timeout:10000});
 try{await client.connect();await verifyDatabase(client);await client.query("SET TIME ZONE 'UTC'");return await action(client);}finally{await client.end();}
}
async function snapshot(client){
 await verifyDatabase(client);await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
 try{const tables=[];for(const name of await tableNames(client)){
  const {rows}=await client.query(`SELECT COUNT(*)::int AS count,COALESCE(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text),'[]'::jsonb)::text AS data FROM ${quoteTable(name)} t`);
  tables.push({name,count:rows[0].count,sha256:digest(rows[0].data)});
 }await client.query('COMMIT');return {version:'mba-reader-snapshot/v1',tables,sha256:digest(JSON.stringify(tables))};}
 catch(error){await client.query('ROLLBACK');throw error;}
}
async function seed(client){
 await verifyDatabase(client);await client.query('BEGIN');
 try{
  await client.query("SET LOCAL lock_timeout='5s'");const tables=await tableNames(client);
  await client.query('LOCK TABLE '+tables.map(quoteTable).join(',')+' IN EXCLUSIVE MODE');
  for(const table of tables){const {rows}=await client.query(`SELECT COUNT(*)::int AS count FROM ${quoteTable(table)}`);if(rows[0].count!==0)throw Error('Fixture seed refuses any nonempty public application table');}
  for(const [id,code,name]of [[ID.countryES,'ES','España'],[ID.countryFR,'FR','Francia']])await client.query('INSERT INTO countries(id,code,name,created_at,updated_at) VALUES($1,$2,$3,$4,$4)',[id,code,name,DATE]);
  for(const [id,name,url]of [[ID.outletA,'Diario Norte','https://diario-norte.test'],[ID.outletB,'Revista Sur','https://revista-sur.test']])await client.query('INSERT INTO outlets(id,country_id,name,website_url,created_at,updated_at) VALUES($1,$2,$3,$4,$5,$5)',[id,ID.countryES,name,url,DATE]);
  for(const [id,outlet,url]of [[ID.feedA,ID.outletA,'https://diario-norte.test/rss'],[ID.feedB,ID.outletB,'https://revista-sur.test/rss']])await client.query('INSERT INTO rss_feeds(id,outlet_id,url,category,is_active,last_checked_at,created_at,updated_at) VALUES($1,$2,$3,$4,true,$5,$5,$5)',[id,outlet,url,'politica',DATE]);
  for(let index=1;index<=8;index++){
   const article=uuid('a1',index),analysis=uuid('b1',index);const published=`2026-11-${String(index).padStart(2,'0')}T12:00:00.000Z`;const analyzed=index===6||index===8?null:'2026-11-09T12:00:00.000Z';const label=index<=4?'CENTER':index<=6?'LEFT':'RIGHT';
   await client.query(`INSERT INTO articles(id,feed_id,title,url,published_at,is_political,classification_status,classification_reason,classified_at,created_at,updated_at) VALUES($1,$2,$3,$4,$5,true,'COMPLETED','Fixture sintético',$6,$6,$6)`,[article,index<=6?ID.feedA:ID.feedB,'Noticia política ficticia '+index,`https://news-fixture.test/article-${index}`,published,DATE]);
   await client.query(`INSERT INTO article_bias_analysis(id,article_id,status,provider,model,ideology_label,confidence,summary,reasoning_short,analyzed_at,created_at,updated_at) VALUES($1,$2,'COMPLETED','fixture','synthetic-no-ai',$3::"IdeologyLabel",0.8,'Análisis ficticio ya calculado','Solo prueba local',$4,$5,$5)`,[analysis,article,label,analyzed,DATE]);
  }
  // Prevent the real bootstrap from inserting default prices after the baseline snapshot.
  for(const [index,provider]of ['gemini','google'].entries())await client.query(`INSERT INTO ai_model_pricing(id,provider,model,currency,input_cost_micros_per_1m,output_cost_micros_per_1m,is_active,valid_from,created_at,updated_at) VALUES($1,$2,'gemini-2.5-flash','EUR',71250,285000,true,$3,$3,$3)`,[uuid('c1',index+1),provider,DATE]);
  await client.query('COMMIT');return snapshot(client);
 }catch(error){await client.query('ROLLBACK');throw error;}
}
async function assertFixture(client){
 await verifyDatabase(client);
 const {rows}=await client.query('SELECT id,code FROM countries ORDER BY code');
 if(rows.length!==2||!rows.some(row=>row.id===ID.countryES&&row.code==='ES')||!rows.some(row=>row.id===ID.countryFR&&row.code==='FR'))throw Error('Expected reader fixture missing');
 const prices=await client.query("SELECT provider FROM ai_model_pricing WHERE model='gemini-2.5-flash' AND is_active=true AND valid_to IS NULL");
 if(prices.rows.length!==2||!['gemini','google'].every(provider=>prices.rows.some(row=>row.provider===provider)))throw Error('Prepared fixture pricing catalog required');
}
async function main(args,env=process.env){if(args.length!==1||!['seed','snapshot'].includes(args[0]))throw Error('Use seed or snapshot');const value=await withDatabase(args[0]==='seed'?seed:snapshot,env);console.log(JSON.stringify(value,null,2));}
module.exports={ID,DATE,quoteTable,verifyDatabase,tableNames,withDatabase,snapshot,seed,assertFixture,main};
if(require.main===module)main(process.argv.slice(2)).catch(()=>{console.error('Reader fixture stopped: verify disposable MBA target, schema and empty tables. No cleanup, reset or fallback is performed.');process.exitCode=1;});
