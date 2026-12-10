// Pure local storage policy. No I/O, database clients, services or deletion capabilities.
'use strict';

const DEFAULT_POLICY=Object.freeze({
 version:'verity-local-storage-policy/v1',
 databaseBudgetBytes:40*1024**3,
 warningPercent:70,
 cleanupPercent:85,
 stopPercent:95,
 minFreeBytes:5*1024**3,
 newsRetentionDays:30,
 keepFavorites:true,
 retentionMode:'preview',
 dailyCopies:7,
 weeklyCopies:4,
});
const KEYS=Object.freeze(Object.keys(DEFAULT_POLICY));
const plain=value=>value!==null&&typeof value==='object'&&!Array.isArray(value)&&Object.getPrototypeOf(value)===Object.prototype;
const integer=(value,min=0)=>Number.isSafeInteger(value)&&value>=min;

/** Validate a complete policy; missing/unknown fields never silently change the safety limits. */
function validatePolicy(input=DEFAULT_POLICY){
 if(!plain(input)||Object.keys(input).length!==KEYS.length||KEYS.some(key=>!Object.hasOwn(input,key))||
    Object.keys(input).some(key=>!KEYS.includes(key))||input.version!==DEFAULT_POLICY.version||
    !integer(input.databaseBudgetBytes,1)||!integer(input.minFreeBytes,1)||
    !integer(input.warningPercent,1)||!integer(input.cleanupPercent,1)||!integer(input.stopPercent,1)||
    !(input.warningPercent<input.cleanupPercent&&input.cleanupPercent<input.stopPercent&&input.stopPercent<100)||
    !integer(input.newsRetentionDays,1)||input.keepFavorites!==true||
    !['preview','apply'].includes(input.retentionMode)||!integer(input.dailyCopies,1)||!integer(input.weeklyCopies)){
  throw Object.assign(Error('Invalid local storage policy'),{code:'LOCAL_STORAGE_POLICY_INVALID'});
 }
 return Object.freeze({...input});
}

function result(state,alerts,policy,usedBytes=null,backupBytes=null){
 return Object.freeze({
  state,
  canIngest:state!=='blocked',
  alerts:Object.freeze([...alerts]),
  usedBytes,
  percent:policy&&usedBytes!==null?usedBytes/policy.databaseBudgetBytes*100:null,
  remainingBytes:policy&&usedBytes!==null?Math.max(0,policy.databaseBudgetBytes-usedBytes):null,
  databaseBudgetBytes:policy?.databaseBudgetBytes??null,
  retentionMode:policy?.retentionMode??null,
  automaticDeletion:false,
  backupBytes,
 });
}

/**
 * Input: { databases:{verity:{bytes},mba:{bytes}},
 *          filesystems:[{name,totalBytes,freeBytes}], backupBytes?:number }.
 * Returns normal|warning|retention_due|blocked with safe aggregate measurements.
 * The combined 40 GiB budget is operational, not a physical Docker quota.
 * A result can recommend a retention preview; this module never purges anything.
 */
function assessSpace(measurements,policy=DEFAULT_POLICY){
 let checked;
 try{checked=validatePolicy(policy);}catch{return result('blocked',['invalid_policy'],null);}
 if(!plain(measurements)||!plain(measurements.databases)||
    Object.keys(measurements.databases).length!==2||
    !Object.hasOwn(measurements.databases,'verity')||!Object.hasOwn(measurements.databases,'mba')){
  return result('blocked',['invalid_measurements'],checked);
 }
 const databases=measurements.databases;
 if(!plain(databases.verity)||!plain(databases.mba)||!integer(databases.verity.bytes)||!integer(databases.mba.bytes)){
  return result('blocked',['invalid_measurements'],checked);
 }
 const usedBytes=databases.verity.bytes+databases.mba.bytes;
 if(!Number.isSafeInteger(usedBytes))return result('blocked',['invalid_measurements'],checked);
 const hasBackupBytes=measurements.backupBytes!==undefined;
 if(hasBackupBytes&&!integer(measurements.backupBytes))return result('blocked',['invalid_measurements'],checked,usedBytes);
 const backupBytes=hasBackupBytes?measurements.backupBytes:null;
 const filesystems=measurements.filesystems;
 if(!Array.isArray(filesystems)||filesystems.length===0||filesystems.some(item=>!plain(item)||
    typeof item.name!=='string'||!item.name.trim()||item.name.length>240||
    !integer(item.totalBytes,1)||!integer(item.freeBytes)||item.freeBytes>item.totalBytes)||
    new Set(filesystems.map(item=>item.name)).size!==filesystems.length){
  return result('blocked',['invalid_measurements'],checked,usedBytes,backupBytes);
 }
 // Compare integer products exactly, even near Number.MAX_SAFE_INTEGER.
 const reached=percent=>BigInt(usedBytes)*100n>=BigInt(checked.databaseBudgetBytes)*BigInt(percent);
 let state='normal';const alerts=[];
 if(reached(checked.stopPercent)){state='blocked';alerts.push('database_budget_stop');}
 else if(reached(checked.cleanupPercent)){state='retention_due';alerts.push('retention_preview_due');}
 else if(reached(checked.warningPercent)){state='warning';alerts.push('database_budget_warning');}
 if(reached(100))alerts.push('database_budget_exceeded');
 if(filesystems.some(item=>item.freeBytes<checked.minFreeBytes)){state='blocked';alerts.push('filesystem_low_space');}
 return result(state,alerts,checked,usedBytes,backupBytes);
}

module.exports={DEFAULT_POLICY,validatePolicy,assessSpace};
