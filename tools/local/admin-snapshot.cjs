// Monitor output only: canonical budget is inspected, never initialized/reserved or altered.
'use strict';
const fs=require('node:fs'),path=require('node:path'),settings=require('./settings.cjs');
function writeAdminBudgetSnapshot(env=process.env,deps={}){
 if(env.VERITY_LOCAL_PERSISTENT!=='true')throw Error('Explicit persistent profile required');
 const observedAt=(deps.now||(()=>new Date()))().toISOString();let snapshot={version:'verity-admin-budget-snapshot/v1',profile:settings.PROFILE,observedAt,state:'unavailable',capMicrosEUR:null,reservedMicrosEUR:null,remainingMicrosEUR:null};
 try{const b=(deps.inspect||(()=>require('../test-budget/guard.cjs').openBudget().inspect()))();
  if(b.capMicrosEUR!==4000000||![b.reservedMicrosEUR,b.remainingMicrosEUR].every(x=>Number.isSafeInteger(x)&&x>=0)||b.reservedMicrosEUR+b.remainingMicrosEUR!==b.capMicrosEUR)throw Error('Budget snapshot refused');
  snapshot={...snapshot,state:'available',capMicrosEUR:b.capMicrosEUR,reservedMicrosEUR:b.reservedMicrosEUR,remainingMicrosEUR:b.remainingMicrosEUR};
 }catch{/* No raw ledger, attempt IDs, provider errors or filesystem paths are returned. */}
 (deps.write||((value)=>{const file=path.join(settings.paths(env).root,'admin-budget-status.json'),next=file+'.tmp-'+process.pid;fs.writeFileSync(next,JSON.stringify(value)+'\n',{mode:0o600});fs.renameSync(next,file);}))(snapshot);
 return snapshot;
}
module.exports={writeAdminBudgetSnapshot};
