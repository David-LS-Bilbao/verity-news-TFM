"use strict";
const {test}=require('node:test');const assert=require('node:assert/strict');
const {verifyDatabase,quoteTable,seed,withDatabase,main}=require('./mba-reader-fixture.cjs');
const {isolateEnvironment}=require('./mba-reader-server.cjs');
const valid={INTEGRATION_DATABASE_DISPOSABLE:'1',MBA_TEST_DATABASE_URL:'postgresql://mba_integration:integration_only@127.0.0.1:55433/media_bias_atlas_integration_test?schema=public'};
test('fixture refuses missing or development database before importing clients',async()=>{await assert.rejects(withDatabase(()=>{throw Error('must not reach action');},{}));await assert.rejects(withDatabase(()=>{}, {...valid,MBA_TEST_DATABASE_URL:'postgresql://user:secret@127.0.0.1:5432/development'}));});
test('actual database and owner must match the disposable target',async()=>{
 for(const row of [{database:'development',owner:'mba_integration'},{database:'media_bias_atlas_integration_test',owner:'other'}]){
  const client={query:async()=>({rows:[row]})};await assert.rejects(verifyDatabase(client));
 }
});
test('table identifiers cannot inject SQL and migration history cannot be selected',()=>{assert.equal(quoteTable('countries'),'public."countries"');for(const value of ['countries; DROP TABLE articles','_prisma_migrations','other.schema','"countries"'])assert.throws(()=>quoteTable(value));});
test('seed refuses any nonempty table before the first INSERT and rolls back',async()=>{const queries=[];const client={query:async(sql)=>{queries.push(sql);if(sql.includes('current_database'))return {rows:[{database:'media_bias_atlas_integration_test',owner:'mba_integration'}]};if(sql.includes('information_schema.tables'))return {rows:[{table_name:'articles'},{table_name:'countries'}]};if(sql.includes('COUNT(*)'))return {rows:[{count:1}]};return {rows:[]};}};await assert.rejects(seed(client),/nonempty/);assert.equal(queries.some(sql=>sql.startsWith('INSERT')),false);assert.equal(queries.at(-1),'ROLLBACK');});
test('server clears provider credentials and never falls back to inherited DATABASE_URL',()=>{const env={...valid,DATABASE_URL:'development',BIAS_AI_API_KEY:'private',GEMINI_API_KEY:'private',FIREBASE_PROJECT_ID:'private',CRON_SECRET:'private'};isolateEnvironment(env);assert.equal(env.DATABASE_URL,valid.MBA_TEST_DATABASE_URL);assert.equal(env.NODE_ENV,'production');assert.equal(env.BIAS_AI_PROVIDER,'disabled');for(const key of ['BIAS_AI_API_KEY','GEMINI_API_KEY','FIREBASE_PROJECT_ID','CRON_SECRET'])assert.equal(env[key],undefined);});
test('unknown fixture actions fail before any database access',async()=>{await assert.rejects(main(['reset'],{}),/Use seed or snapshot/);});
