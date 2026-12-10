// A backup retains this lock through restore verification and rotation, without blocking app reads.
'use strict';
const fs=require('node:fs'),path=require('node:path'),{randomUUID}=require('node:crypto'),settings=require('./settings.cjs');
async function withBackupOperation(operation,env=process.env,deps={}){
 const file=path.join(deps.root||settings.paths(env).root,'backup-operation.lock');
 const owner={profile:settings.PROFILE,pid:process.pid,nonce:randomUUID()};
 try{fs.writeFileSync(file,JSON.stringify(owner)+'\n',{flag:'wx',mode:0o600});}
 catch(error){if(error.code==='EEXIST')throw Object.assign(Error('A backup or verification operation is already active; review a stale lock before retrying'),{code:'BACKUP_IN_PROGRESS'});throw error;}
 try{return await operation();}
 finally{const actual=JSON.parse(fs.readFileSync(file,'utf8'));if(actual.profile!==owner.profile||actual.pid!==owner.pid||actual.nonce!==owner.nonce)throw Error('Backup operation lock ownership changed');fs.unlinkSync(file);}
}
module.exports={withBackupOperation};
