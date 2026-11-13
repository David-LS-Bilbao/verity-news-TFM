#!/usr/bin/env node
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {plan,score,lexicalBaseline}=require('./core.cjs');
const dataset=require('./fixtures/news-es-v1.json');
function main(args) {
  if(args.length===1 && args[0]==='plan')return plan(dataset);
  if(args.length===1 && args[0]==='lexical')return score(dataset,lexicalBaseline(dataset));
  if(args.length===2 && args[0]==='score') {
    const file=path.resolve(args[1]);
    if(fs.statSync(file).size>2*1024*1024)throw Error('Prediction file too large');
    return score(dataset,JSON.parse(fs.readFileSync(file,'utf8')));
  }
  throw Error('Usage: node tools/embedding-eval/run.cjs plan|lexical|score predictions.json. No live execution implemented.');
}
if(require.main===module){try{console.log(JSON.stringify(main(process.argv.slice(2)),null,2));}
catch{console.error('Invalid evaluation command or input. No network requests were made.');process.exitCode=1;}}
module.exports={main};
