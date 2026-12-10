// No database, Docker, credentials, DNS or filesystem mutations in this suite.
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const settings=require('../../tools/local/settings.cjs');
const drive=(letter,...parts)=>path.win32.join(letter+':'+path.win32.sep,...parts);
const env={LOCALAPPDATA:drive('C','Users','fixture','AppData','Local'),VERITY_LOCAL_PERSISTENT:'true'};
const privateConfig={databases:{verity:{password:'a'.repeat(64)},mba:{password:'b'.repeat(64)}}};
const id='00000000-0000-4000-8000-000000000001';
function database(kind='verity',changes={}){return{...env,DATABASE_URL:settings.urls(privateConfig)[kind],...changes};}
function memory(changes={}){
 const location=settings.paths(env),state={profile:settings.PROFILE,project:settings.PROJECT,session:id,pid:1234,ready:true,...changes.state};
 return{env,read:(file,encoding)=>{assert.equal(encoding,'utf8');if(file===location.session)return JSON.stringify(state);assert.equal(file,location.owned);return changes.marker??id;},alive:changes.alive||((pid,signal)=>{assert.equal(pid,1234);assert.equal(signal,0);})};
}
test('persistent profile uses dedicated names and ports distinct from disposable integration',()=>{
 assert.equal(settings.PROJECT,'verity-v2-local');
 for(const kind of ['verity','mba']){
  const connection=settings.urls(privateConfig)[kind],actual=new URL(connection);
  assert.equal(settings.requireLocalDatabase(kind,database(kind)),connection);
  assert.equal(actual.hostname,'127.0.0.1');assert.equal(actual.port,settings.TARGETS[kind].port);
  assert.ok(!actual.pathname.includes('integration_test'));
 }
 assert.throws(()=>settings.requireLocalDatabase('production',database()));
});
test('persistent guard rejects production, V1, remote, alias-host, wrong-user and modified-schema destinations',()=>{
 const valid=settings.urls(privateConfig).verity;
 const invalid=[valid.replace('127.0.0.1','remote.invalid'),valid.replace('127.0.0.1','localhost'),valid.replace(':55434/',':5432/'),
  valid.replace('verity_news_v2_local','verity_news'),valid.replace('verity_news_v2_local','verity_news_integration_test'),
  valid.replace('verity_v2_local:','postgres:'),valid.replace('?schema=public','?schema=private'),valid+'#fragment',valid+'&host=remote.invalid',valid+'&schema=public',valid.replace('postgresql:','https:'),valid.replace('a'.repeat(64),'')];
 for(const raw of invalid)assert.throws(()=>settings.requireLocalDatabase('verity',database('verity',{DATABASE_URL:raw})));
 assert.throws(()=>settings.requireLocalDatabase('mba',database('verity')));
});
test('integration flags and conflicting direct URLs are refused even for a valid local URL',()=>{
 for(const changes of [{VERITY_LOCAL_PERSISTENT:'false'},{INTEGRATION_DATABASE_DISPOSABLE:'1'},{INTEGRATION_DATABASE_DISPOSABLE:'0'},{INTEGRATION_DATABASE_DISPOSABLE:''},{VERITY_TEST_DATABASE_URL:'fixture'},{MBA_TEST_DATABASE_URL:''},{DIRECT_URL:'postgresql://remote.invalid/prod'},{DATABASE_URL_UNPOOLED:'fixture'}])assert.throws(()=>settings.requireLocalDatabase('verity',database('verity',changes)));
 const url=settings.urls(privateConfig).verity;assert.equal(settings.requireLocalDatabase('verity',database('verity',{DIRECT_URL:url,DATABASE_URL_UNPOOLED:url})),url);
});
test('URL constructors require generated passwords without revealing them on refusal',()=>{
 for(const config of [null,{}, {databases:{verity:{password:'short'}}}, {databases:{verity:{password:'secret-not-hex'.repeat(5)},mba:{password:'b'.repeat(64)}}}]){
  let message;try{settings.urls(config);}catch(error){message=error.message;}assert.ok(message);assert.ok(!message.includes('secret-not-hex'));
 }
});
test('state and backup paths stay outside repository, OneDrive and volume roots',()=>{
 const actual=settings.paths(env),sep=path.win32.sep;
 assert.equal(actual.root,path.win32.join(env.LOCALAPPDATA,'VerityNewsV2'));
 assert.equal(actual.owned,path.win32.join(actual.root,'owned'));assert.equal(actual.backups,drive('D','VerityNewsV2-Local','backups'));
 assert.ok(actual.privateFile.startsWith(actual.root+sep));
 const unsafe=['',drive('D'),'relative/folder',sep.repeat(2)+'server'+sep+'share'+sep+'backup','C:relative',drive('D','OneDrive','backups'),drive('D','OneDrive - Work','backups'),drive('D','safe')+sep+'..'+sep+'else',drive('D','safe')+sep+'.'+sep+'backups',drive('C','Users','fixture','AppData','Local','VerityNewsV2','backups')];
 for(const backup of unsafe)assert.throws(()=>settings.paths({...env,VERITY_LOCAL_BACKUP_DIR:backup}),backup);
 const repository=path.win32.resolve(__dirname,'../..');assert.throws(()=>settings.paths({...env,VERITY_LOCAL_BACKUP_DIR:repository}));
 assert.throws(()=>settings.paths({...env,LOCALAPPDATA:drive('C','OneDrive','Local')}));
 for(const backup of ['D:/OneDrive/backups','D:/OneDrive - Work/backups','D:/safe/../else'])assert.throws(()=>settings.paths({...env,VERITY_LOCAL_BACKUP_DIR:backup}));
});
test('ownership requires matching profile, UUID, marker, live supervisor and ready boolean',()=>{
 assert.equal(settings.session(id,memory()).project,settings.PROJECT);
 for(const changes of [{state:{profile:'verity-uat/v1'}},{state:{project:'v1'}},{state:{session:id.replace(/1$/,'2')}},{marker:'different'},{state:{pid:0}},{state:{pid:1.2}},{state:{ready:null}},{alive:()=>{throw Error('dead');}}])assert.throws(()=>settings.session(id,memory(changes)));
 assert.throws(()=>settings.session('not-a-uuid',memory()));
 assert.throws(()=>settings.session(id,memory({state:{ready:false}})),{code:'LOCAL_NOT_READY'});
 assert.equal(settings.session(id,{...memory({state:{ready:false}}),ready:false}).ready,false);
});
test('persistent compose requires private passwords, loopback ports and retained named volumes',()=>{
 const compose=fs.readFileSync(path.resolve(__dirname,'../../tools/local/compose.persistent.yml'),'utf8');
 assert.ok(!compose.includes('tmpfs:'));assert.ok(!compose.includes('storage_opt:'));
 assert.ok(compose.includes('127.0.0.1:55434:5432'));assert.ok(compose.includes('127.0.0.1:55435:5432'));
 assert.ok(compose.includes('${VERITY_LOCAL_DB_PASSWORD:?'));assert.ok(compose.includes('${MBA_LOCAL_DB_PASSWORD:?'));
 assert.ok(compose.includes('name: verity-v2-local-verity-data'));assert.ok(compose.includes('name: verity-v2-local-mba-data'));
 assert.equal(compose.split('restart: unless-stopped').length-1,2);
});
