"use strict";
const protocol=require('./evidence-holdout-protocol-v1.cjs');
function main(args,dependencies={}){
 // Reject apply/retry/resume before touching a corpus, credentials or the budget state.
 if(!(args.length===0||(args.length===1&&args[0]==='plan')))throw Error('Plan-only: explicit D3 decision and a separately reviewed executor are required');
 const plan=(dependencies.makePlan||protocol.makePlan)();
 (dependencies.print||console.log)(JSON.stringify(plan,null,2));return plan;
}
module.exports={main};
if(require.main===module){try{main(process.argv.slice(2));}catch{console.error('Holdout plan refused. No reserved labels, ranking, provider call, budget reset or product activation.');process.exitCode=1;}}
