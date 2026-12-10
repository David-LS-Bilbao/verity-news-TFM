// Policy-only tests: no Docker, filesystem inspection, DB or external services.
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {DEFAULT_POLICY,validatePolicy,assessSpace}=require('../../tools/local/storage-policy.cjs');
const GiB=1024**3;
function measures(verity=10*GiB,mba=0){return{
 databases:{verity:{bytes:verity},mba:{bytes:mba}},
 filesystems:[{name:'docker-data',totalBytes:100*GiB,freeBytes:80*GiB},{name:'backup-drive',totalBytes:200*GiB,freeBytes:100*GiB}],
 backupBytes:GiB,
};}
function clone(value){return JSON.parse(JSON.stringify(value));}

test('default policy is a shared 40 GiB operational budget with preview retention and favorite protection',()=>{
 assert.deepEqual(validatePolicy(),DEFAULT_POLICY);assert.equal(DEFAULT_POLICY.databaseBudgetBytes,40*GiB);
 assert.equal(DEFAULT_POLICY.newsRetentionDays,30);assert.equal(DEFAULT_POLICY.keepFavorites,true);
 assert.equal(DEFAULT_POLICY.retentionMode,'preview');assert.equal(DEFAULT_POLICY.dailyCopies,7);assert.equal(DEFAULT_POLICY.weeklyCopies,4);
 assert.ok(Object.isFrozen(DEFAULT_POLICY));
});

test('validation copies and freezes policy without altering caller input; apply remains explicit and non-destructive',()=>{
 const input={...DEFAULT_POLICY,retentionMode:'apply'},before=clone(input),validated=validatePolicy(input);
 assert.notEqual(validated,input);assert.ok(Object.isFrozen(validated));assert.deepEqual(input,before);
 const assessed=assessSpace(measures(34*GiB),input);assert.equal(assessed.retentionMode,'apply');assert.equal(assessed.automaticDeletion,false);
});

test('rejects missing/unknown fields, unsafe thresholds, disabled favorite protection and invalid values',()=>{
 const missing={...DEFAULT_POLICY};delete missing.newsRetentionDays;
 const invalid=[null,[],{},missing,{...DEFAULT_POLICY,force:true},{...DEFAULT_POLICY,version:'other'},
  { ...DEFAULT_POLICY,databaseBudgetBytes:0 },{ ...DEFAULT_POLICY,databaseBudgetBytes:'42949672960' },
  { ...DEFAULT_POLICY,databaseBudgetBytes:Infinity },{ ...DEFAULT_POLICY,databaseBudgetBytes:NaN },
  { ...DEFAULT_POLICY,databaseBudgetBytes:1.5 },{ ...DEFAULT_POLICY,databaseBudgetBytes:Number.MAX_SAFE_INTEGER+1 },
  { ...DEFAULT_POLICY,warningPercent:0 },{ ...DEFAULT_POLICY,warningPercent:85 },
  { ...DEFAULT_POLICY,warningPercent:70.5 },{ ...DEFAULT_POLICY,cleanupPercent:96 },
  { ...DEFAULT_POLICY,stopPercent:100 },{ ...DEFAULT_POLICY,stopPercent:-1 },
  { ...DEFAULT_POLICY,minFreeBytes:0 },{ ...DEFAULT_POLICY,minFreeBytes:-1 },
  { ...DEFAULT_POLICY,newsRetentionDays:0 },{ ...DEFAULT_POLICY,newsRetentionDays:'30' },
  { ...DEFAULT_POLICY,keepFavorites:false },{ ...DEFAULT_POLICY,keepFavorites:'true' },
  { ...DEFAULT_POLICY,retentionMode:'auto-delete' },{ ...DEFAULT_POLICY,dailyCopies:0 },
  { ...DEFAULT_POLICY,weeklyCopies:-1 },{ ...DEFAULT_POLICY,weeklyCopies:1.2 },
 ];
 for(const input of invalid)assert.throws(()=>validatePolicy(input),{code:'LOCAL_STORAGE_POLICY_INVALID'});
});

test('both databases count toward one budget; backups remain separate and never authorize deletion',()=>{
 const input=measures(20*GiB,8*GiB),output=assessSpace(input);
 assert.equal(output.state,'warning');assert.equal(output.usedBytes,28*GiB);assert.equal(output.percent,70);
 assert.equal(output.remainingBytes,12*GiB);assert.equal(output.backupBytes,GiB);assert.equal(output.canIngest,true);
 assert.equal(output.automaticDeletion,false);assert.deepEqual(output.alerts,['database_budget_warning']);
});

for(const [bytes,state,canIngest,alert]of [
 [28*GiB-1,'normal',true,null],[28*GiB,'warning',true,'database_budget_warning'],
 [34*GiB-1,'warning',true,'database_budget_warning'],[34*GiB,'retention_due',true,'retention_preview_due'],
 [38*GiB-1,'retention_due',true,'retention_preview_due'],[38*GiB,'blocked',false,'database_budget_stop'],
 [40*GiB,'blocked',false,'database_budget_stop'],[41*GiB,'blocked',false,'database_budget_stop'],
])test('exact boundary '+bytes+' bytes yields '+state,()=>{
 const output=assessSpace(measures(bytes));assert.equal(output.state,state);assert.equal(output.canIngest,canIngest);
 assert.equal(output.automaticDeletion,false);if(alert)assert.ok(output.alerts.includes(alert));else assert.deepEqual(output.alerts,[]);
 assert.equal(output.remainingBytes,Math.max(0,40*GiB-bytes));
 if(bytes>=40*GiB)assert.ok(output.alerts.includes('database_budget_exceeded'));
});

test('minimum free space is enforced for every filesystem, including the backup destination',()=>{
 const enough=measures();enough.filesystems[0].freeBytes=5*GiB;assert.equal(assessSpace(enough).canIngest,true);
 const low=measures();low.filesystems[1].freeBytes=5*GiB-1;const output=assessSpace(low);
 assert.equal(output.state,'blocked');assert.equal(output.canIngest,false);assert.ok(output.alerts.includes('filesystem_low_space'));
});

test('invalid or absent measurements fail closed without throwing',()=>{
 const invalid=[null,undefined,{},[],{databases:{}},measures('12'),measures(-1),measures(NaN),measures(Infinity),
  {...measures(),databases:{verity:{bytes:0}}},
  {...measures(),databases:{verity:{bytes:0},mba:{bytes:0},unexpected:{bytes:0}}},
  {...measures(),databases:{verity:{bytes:Number.MAX_SAFE_INTEGER},mba:{bytes:1}}},
  {...measures(),filesystems:[]},{...measures(),filesystems:undefined},
  {...measures(),filesystems:[{name:'data',totalBytes:100,freeBytes:101}]},
  {...measures(),filesystems:[{name:'data',totalBytes:100,freeBytes:-1}]},
  {...measures(),filesystems:[{name:' ',totalBytes:100,freeBytes:0}]},
  {...measures(),filesystems:[{name:'data',totalBytes:0,freeBytes:0}]},
  {...measures(),filesystems:[{name:'data',totalBytes:'100',freeBytes:0}]},
  {...measures(),filesystems:[{name:'data',totalBytes:100,freeBytes:0},{name:'data',totalBytes:100,freeBytes:0}]},
  {...measures(),backupBytes:-1},{...measures(),backupBytes:'100'},{...measures(),backupBytes:null},
 ];
 for(const input of invalid){const output=assessSpace(input);assert.equal(output.state,'blocked');assert.equal(output.canIngest,false);assert.equal(output.automaticDeletion,false);assert.deepEqual(output.alerts,['invalid_measurements']);}
 const invalidPolicy=assessSpace(measures(),{...DEFAULT_POLICY,stopPercent:100});assert.equal(invalidPolicy.canIngest,false);assert.deepEqual(invalidPolicy.alerts,['invalid_policy']);
});

test('measurements are read-only and optional backup count is accepted',()=>{
 const input=measures(),before=clone(input);const output=assessSpace(input);assert.deepEqual(input,before);
 assert.ok(Object.isFrozen(output));assert.ok(Object.isFrozen(output.alerts));
 delete input.backupBytes;assert.equal(assessSpace(input).backupBytes,null);
 assert.equal(assessSpace(input).state,'normal');
});

test('combined warnings retain the critical filesystem stop even if DB size is under the limit',()=>{
 const input=measures(34*GiB);input.filesystems[0].freeBytes=1;const output=assessSpace(input);
 assert.equal(output.state,'blocked');assert.deepEqual(output.alerts,['retention_preview_due','filesystem_low_space']);
});

test('threshold comparisons remain exact for large safe-integer budgets',()=>{
 const policy={...DEFAULT_POLICY,databaseBudgetBytes:9_000_000_000_000_000};
 const beforeStop=assessSpace(measures(8_549_999_999_999_999),policy);
 const atStop=assessSpace(measures(8_550_000_000_000_000),policy);
 assert.equal(beforeStop.state,'retention_due');assert.equal(atStop.state,'blocked');
});
