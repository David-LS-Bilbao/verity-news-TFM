// Only owned local process locks, never locks or deletes unrelated files.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const settings=require('./settings.cjs');
async function withWriter(role,operation,env=process.env,{wait=true}={}){
 if(!['rss','backup','retention'].includes(role))throw Error('Invalid local lock role');
 const file=path.join(settings.paths(env).root,'writer.lock');let owned=false;
 for(let i=0;i<1200;i++){
  if(role==='rss'&&fs.existsSync(path.join(settings.paths(env).root,'maintenance.json')))throw Error('Local maintenance in progress');
  try{fs.writeFileSync(file,JSON.stringify({profile:settings.PROFILE,pid:process.pid,role})+'\n',{flag:'wx',mode:0o600});owned=true;break;}
  catch(error){
   if(error.code!=='EEXIST')throw error;
   const old=JSON.parse(fs.readFileSync(file,'utf8'));if(old.profile!==settings.PROFILE||!Number.isSafeInteger(old.pid))throw Error('Unowned local writer lock');
   try{process.kill(old.pid,0);}catch(dead){if(dead.code==='ESRCH'){fs.unlinkSync(file);continue;}throw dead;}
   if(!wait)throw Object.assign(Error('Local writer busy'),{code:'RSS_BUSY'});
   await new Promise(resolve=>setTimeout(resolve,250));
  }
 }
 if(!owned)throw Error('Local writer lock timeout');
 try{return await operation();}finally{const actual=JSON.parse(fs.readFileSync(file,'utf8'));if(actual.pid!==process.pid||actual.role!==role)throw Error('Local writer lock ownership changed');fs.unlinkSync(file);}
}
module.exports={withWriter};
