"use strict";
const {test}=require('node:test'),assert=require('node:assert/strict');
const {main,seed,quote}=require('./retention-preview.cjs');
test('retention preview fixture rejects unsupported action or database before connecting',async()=>{
 for(const args of [[],['apply'],['verity','apply']])await assert.rejects(main(args,{}));
 for(const module of ['verity','mba'])await assert.rejects(main([module],{DATABASE_URL:'postgresql://production.invalid'}));
});
test('retention fixture cannot overwrite nonempty application tables',async()=>{
 const sql=[];const client={query:async text=>{sql.push(text);if(text.includes('information_schema'))return {rows:[{table_name:'ai_operation_runs'}]};if(text.startsWith('SELECT COUNT'))return {rows:[{count:1}]};return {rows:[]};}};
 await assert.rejects(seed(client,'mba'),/empty/);assert.equal(sql.some(x=>x.startsWith('INSERT')),false);assert.equal(sql.at(-1),'ROLLBACK');
});
test('database table identifiers are quoted instead of interpolated as SQL',()=>{assert.equal(quote('NewsArticle'),'"NewsArticle"');assert.equal(quote('a";DROP'), '"a"";DROP"');});

test('fixture timestamp parameters are UTC strings rather than local-time driver Date objects',async()=>{
 const inserts=[];const client={query:async(text,params)=>{if(text.includes('information_schema'))return {rows:[{table_name:'ai_operation_runs'}]};if(text.startsWith('SELECT COUNT'))return {rows:[{count:0}]};if(text.startsWith('INSERT'))inserts.push(params);return {rows:[]};}};
 await seed(client,'mba');assert.equal(inserts.length,4);
 for(const args of inserts){assert.match(args[4],/Z$/);if(args[3]!==null)assert.match(args[3],/Z$/);}
});
