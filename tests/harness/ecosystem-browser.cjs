'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const {createRequire}=require('node:module');
const {IDS}=require('./ecosystem-fixture.cjs');
const ORIGIN='http://127.0.0.1:3164',VERITY='http://127.0.0.1:3160',MBA='http://127.0.0.1:3162';
function responseDiagnostic(base,status,body,failure){
 const codes=new Set(['IDENTITY_UNAVAILABLE','UNAUTHENTICATED','FORBIDDEN','INVALID_TOKEN','AUTHENTICATION_REQUIRED']);
 return{service:base===VERITY?'verity':base===MBA?'mba':base===ORIGIN?'next':'unknown',status:Number.isInteger(status)&&status>=100&&status<=599?status:null,code:codes.has(body?.code)?body.code:null,transport:['timeout','fetch-failed','cancelled'].includes(failure)?failure:null};
}
function assertionKind(error){
 const names={toHaveValue:'value',toBeVisible:'visibility',toBeEditable:'editable',toHaveURL:'navigation',toHaveCount:'count'};
 return (Object.hasOwn(names,error?.matcherResult?.name)?names[error.matcherResult.name]:null)|| (error?.name==='AssertionError'?'comparison':error?.name==='TimeoutError'?'timeout':'browser-action');
}
async function withCompletedChecks(completed,action){
 try{return await action();}catch(error){error.completedChecks=[...completed,...(Array.isArray(error.completedChecks)?error.completedChecks:[])];throw error;}
}
async function runChecks({identities,tokens,admin,projectId,signal,stopMba}){
 const checks=[];let lastRequest=null;
 async function request(base,route,token,options={}){
  if(signal?.aborted)throw Error('Cancelled');
  let response;try{response=await fetch(base+route,{...options,redirect:'error',headers:{...(token?{Authorization:'Bearer '+token}:{}),'Content-Type':'application/json',...options.headers},signal:AbortSignal.timeout(20000)});}catch(error){lastRequest=responseDiagnostic(base,null,null,error?.name==='TimeoutError'?'timeout':signal?.aborted?'cancelled':'fetch-failed');throw error;}
  let body;try{body=await response.json();}catch{body=null;}
  lastRequest=responseDiagnostic(base,response.status,body);
  return{status:response.status,body};
 }
 async function check(name,action){lastRequest=null;try{await action();checks.push(name);}catch{throw Object.assign(Error('Ecosystem assertion failed'),{check:name,responseDiagnostic:lastRequest,completedChecks:[...checks]});}}
 const [a,b,administrator]=tokens;
 await check('anonymous_profile_denied',async()=>assert.equal((await request(VERITY,'/api/user/me')).status,401));
 await check('invalid_token_denied',async()=>assert.equal((await request(VERITY,'/api/user/me','invalid')).status,401));
 for(const [index,token]of [a,b].entries())await check('own_profile_'+index,async()=>{const result=await request(VERITY,'/api/user/me',token);assert.equal(result.status,200);assert.equal(result.body.data.id,identities[index].uid);});
 await check('profile_write_and_isolation',async()=>{
  const result=await request(VERITY,'/api/user/me',a,{method:'PATCH',body:JSON.stringify({location:'Ecosystem A edited'})});assert.equal(result.status,200);
  assert.equal((await request(VERITY,'/api/user/me',a)).body.data.location,'Ecosystem A edited');
  assert.equal((await request(VERITY,'/api/user/me',b)).body.data.location,'fixture-city-1');
 });
 await check('favorite_write_and_isolation',async()=>{
  assert.equal((await request(VERITY,'/api/news/'+IDS.other+'/favorite',a,{method:'PATCH'})).status,200);
  const own=await request(VERITY,'/api/news/'+IDS.other,a),other=await request(VERITY,'/api/news/'+IDS.other,b);
  assert.equal(own.status,200);assert.equal(other.status,200);
  assert.equal(own.body.data.isFavorite,true);assert.equal(other.body.data.isFavorite,false);
 });
 await check('analysis_entitlement_and_private_reasoning',async()=>{const own=await request(VERITY,'/api/news/'+IDS.article,a);assert.equal(own.status,200);assert.equal(own.body.data.summary,'Synthetic local summary');for(const token of [undefined,b]){const result=await request(VERITY,'/api/news/'+IDS.article,token);assert.equal(result.status,200);assert.equal(result.body.data.analysis,null);assert.equal(result.body.data.summary,null);}assert.ok(!JSON.stringify(own.body).includes('private-fixture-reasoning'));});
 await check('own_usage_not_global',async()=>{const result=await request(VERITY,'/api/user/token-usage',a);assert.equal(result.status,200);assert.equal(result.body.data.scope,'user');assert.equal(result.body.data.tokens,null);assert.equal(result.body.data.cost,null);});
 await check('reader_admin_denied',async()=>assert.equal((await request(VERITY,'/api/admin/session',a)).status,403));
 await check('next_reader_admin_denied',async()=>assert.equal((await request(ORIGIN,'/api/internal/ai-usage/session',a)).status,403));
 await check('next_admin_session',async()=>assert.equal((await request(ORIGIN,'/api/internal/ai-usage/session',administrator)).status,200));
 for(const route of ['overview','runs','prompts','compare'])await check('observer_both_sources_'+route,async()=>{
  const result=await request(ORIGIN,'/api/internal/ai-usage/'+route,administrator);assert.equal(result.status,200);
  assert.equal(result.body.sources.length,2);assert.ok(result.body.sources.every(source=>source.available===true));
 });
 await check('admin_without_internal_secret_denied',async()=>assert.equal((await request(VERITY,'/api/admin/ai-usage/overview',administrator)).status,401));
 await check('mba_countries_public',async()=>{const result=await request(MBA,'/api/countries');assert.equal(result.status,200);assert.match(JSON.stringify(result.body),/Spain|Espa\u00f1a|ES/);});
 await check('mba_next_proxy_public',async()=>assert.equal((await request(ORIGIN,'/api/media-atlas/countries')).status,200));
 await check('mba_public_outlet_profile',async()=>{const {ID}=require('./mba-reader-fixture.cjs');assert.equal((await request(MBA,'/api/outlets/'+ID.outletA+'/bias-profile')).status,200);});
 await check('mba_anonymous_write_denied',async()=>assert.equal((await request(MBA,'/api/outlets',null,{method:'POST',body:'{}'})).status,401));
 await check('mba_reader_write_denied',async()=>assert.equal((await request(MBA,'/api/outlets',a,{method:'POST',body:'{}'})).status,403));
 await check('verity_reader_ingest_denied',async()=>assert.equal((await request(VERITY,'/api/ingest/trigger',a,{method:'POST',body:'{}'})).status,403));
 const ui=await withCompletedChecks(checks,()=>visual(identities,projectId,signal));checks.push(...ui);
 await check('revoked_admin_old_token_denied',async()=>{
  await admin.setCustomUserClaims(identities[2].uid,{});
  assert.equal((await request(VERITY,'/api/admin/session',administrator)).status,403);
  assert.equal((await request(ORIGIN,'/api/internal/ai-usage/session',administrator)).status,403);
  assert.equal((await request(MBA,'/api/admin/ai-usage/overview',administrator)).status,403);

 });
 // Restore only this owned fixture's claim for the following Observer degradation check.
 await admin.setCustomUserClaims(identities[2].uid,{admin:true});
 await check('mba_shutdown_isolated',async()=>{if(typeof stopMba!=='function')throw Error('Owned server control required');await stopMba();});
 await check('news_survives_mba_shutdown',async()=>assert.equal((await request(VERITY,'/api/news?limit=1')).status,200));
 await check('mba_proxy_unavailable_after_shutdown',async()=>assert.equal((await request(ORIGIN,'/api/media-atlas/countries')).status,503));
 await check('observer_partial_after_mba_shutdown',async()=>{
  const result=await request(ORIGIN,'/api/internal/ai-usage/overview',administrator);assert.equal(result.status,200);
  assert.equal(result.body.sources.length,2);assert.equal(result.body.sources.filter(source=>source.available).length,1);
  assert.equal(result.body.sources.find(source=>source.key==='verity').available,true);
  assert.equal(result.body.sources.find(source=>source.key==='mba').available,false);
 });

 await check('disabled_reader_identity_denied',async()=>{
  await admin.updateUser(identities[0].uid,{disabled:true});
  assert.equal((await request(VERITY,'/api/user/me',a)).status,401);
 });
 await check('revoked_reader_old_token_denied',async()=>{
  // Firebase revocation cutoffs have one-second precision. Keep the original ID
  // token and cross a second boundary before revoking its refresh-token family.
  await new Promise(resolve=>setTimeout(resolve,1100));
  await admin.revokeRefreshTokens(identities[1].uid);
  assert.equal((await request(VERITY,'/api/user/me',b)).status,401);
 });
 return checks;
}
function allowedBrowser(raw,projectId){try{const url=new URL(raw);return [ORIGIN,VERITY,MBA].includes(url.origin)||(url.protocol==='https:'&&(!url.port||url.port==='443')&&['identitytoolkit.googleapis.com','securetoken.googleapis.com','firebase.googleapis.com',projectId+'.firebaseapp.com'].includes(url.hostname));}catch{return false;}}
async function visual(identities,projectId,signal,engine='chromium'){
 assert.ok(['chromium','firefox','webkit'].includes(engine));
 const req=createRequire(path.resolve(__dirname,'../../frontend/package.json')),pw=req('@playwright/test'),expect=pw.expect.configure({timeout:15000});
 const browser=await pw[engine].launch({headless:true});let phase='browser_start';const completed=[];let limited=false;
 async function step(name,action){phase=name;if(signal?.aborted)throw Error('Cancelled');await action();if(limited)throw Error('Local request limit reached');completed.push(name);}
 try{
  const context=await browser.newContext({viewport:{width:1440,height:1000},serviceWorkers:'block'});
  await context.route('**/*',route=>allowedBrowser(route.request().url(),projectId)?route.continue():route.abort());
  const page=await context.newPage();page.setDefaultTimeout(25000);
  context.on('response',response=>{
   if(response.status()===429&&[ORIGIN,VERITY,MBA].includes(new URL(response.url()).origin))limited=true;
  });
  // Let same-origin preloads finish before forcing another document navigation.
  // Readiness and privacy are still asserted on the new page, independently.
  async function navigate(tab,path){
   if(tab.url()!=='about:blank')await tab.waitForLoadState('networkidle');
   await tab.goto(ORIGIN+path,{waitUntil:'domcontentloaded'});
  }
  async function reload(tab){
   await tab.waitForLoadState('networkidle');
   await tab.reload({waitUntil:'domcontentloaded'});
  }
  async function login(user,label){
   await step(label+'_route',()=>navigate(page,'/login'));
   await step(label+'_form',async()=>{await expect(page.getByLabel('Email',{exact:true})).toBeEditable();await page.getByLabel('Email',{exact:true}).fill(user.email);await page.getByLabel('Contrase\u00f1a',{exact:true}).fill(user.password);});
   await step(label+'_submit',()=>page.locator('form button[type="submit"]').click());
   await step(label+'_landing',async()=>{await expect(page.getByRole('heading',{name:'Verifica tu correo',exact:true})).toBeVisible();await page.getByRole('button',{name:'Seguir leyendo noticias',exact:true}).click();await expect(page).toHaveURL(ORIGIN+'/');});
   // The URL changes before Firebase and the signed-in navigation settle.
   await step(label+'_authenticated',()=>expect(page.locator('aside:visible a[href="/profile"]')).toBeVisible());
  }
  async function logout(label){
   // The profile page is standalone. Return to the actual home navigation to sign out.
   await step(label+'_home',()=>navigate(page,'/'));
   await step(label+'_profile_ready',()=>expect(page.locator('aside:visible a[href="/profile"]')).toBeVisible());
   const button=page.locator('aside:visible').getByRole('button',{name:/^(Salir|Cerrar sesi\u00f3n)$/});
   await step(label+'_button',()=>expect(button).toBeVisible());
   await step(label+'_click',()=>button.click());
   // Wait for observable completion on the protected profile route. A forced goto
   // immediately after click can interrupt Firebase's asynchronous sign-out.
   await step(label+'_identity_cleared',()=>expect(page.locator('aside:visible a[href="/profile"]')).toHaveCount(0));
   await step(label+'_login_route',()=>navigate(page,'/login'));
   await step(label+'_login_form',async()=>{await expect(page).toHaveURL(ORIGIN+'/login');await expect(page.getByLabel('Email',{exact:true})).toBeEditable();});
  }
  await login(identities[0],'browser_login_a');
  const reject=page.getByRole('button',{name:'Rechazar',exact:true});if(await reject.isVisible())await reject.click();
  await step('browser_profile_a_route',()=>navigate(page,'/profile'));
  await step('browser_profile_a_value',()=>expect(page.getByLabel('Email',{exact:true})).toHaveValue(identities[0].email));
  await step('browser_reload_a',()=>reload(page));
  await step('browser_reload_a_identity',()=>expect(page.getByLabel('Email',{exact:true})).toHaveValue(identities[0].email));
  await logout('browser_logout_a');
  await login(identities[1],'browser_login_b');
  await step('browser_profile_b_route',()=>navigate(page,'/profile'));
  await step('browser_profile_b_value',()=>expect(page.getByLabel('Email',{exact:true})).toHaveValue(identities[1].email));
  await step('browser_profile_b_not_a',()=>expect(page.getByLabel('Email',{exact:true})).not.toHaveValue(identities[0].email));
  await step('browser_b_storage_no_a',async()=>{
   const leaked=await page.evaluate(({uid,email})=>Object.values(localStorage).some(value=>value.includes(uid)||value.includes(email)),{uid:identities[0].uid,email:identities[0].email});assert.equal(leaked,false);
  });
  await logout('browser_logout_b');
  await login(identities[2],'browser_login_admin');
  await step('browser_admin_observer_route',()=>navigate(page,'/admin/ai-usage'));
  await step('browser_admin_observer_heading',()=>expect(page.getByRole('heading',{name:'Gesti\u00f3n de uso de Inteligencia Artificial',exact:true})).toBeVisible());
  // Keep a live detail and a separate history entry in the same Firebase session.
  // Read only the explicit synthetic fixture. Never include a UID or a token in diagnostics.
  const detail=await context.newPage(), history=await context.newPage();
  const usersUrl=ORIGIN+'/admin/users';
  const navigation=tab=>tab.getByRole('navigation',{name:'Navegación administrativa'});
  async function denied(tab){
   await expect(tab).toHaveURL(usersUrl);
   await expect(tab.getByRole('heading',{name:'Acceso administrativo',exact:true})).toBeVisible({timeout:15000});
   await expect(navigation(tab)).toHaveCount(0);
   await expect(tab.locator('#user-access-heading')).toHaveCount(0);
   await expect(tab.getByLabel('Consultar una cuenta por UID')).toHaveCount(0);
   const privateData=await tab.evaluate(values=>values.some(value=>document.body.innerText.includes(value)),
    [identities[0].uid,identities[0].email,identities[2].uid,identities[2].email]);
   assert.equal(privateData,false);
  }
  await step('browser_admin_detail',async()=>{
   await detail.goto(usersUrl);
   await expect(navigation(detail).getByRole('link')).toHaveCount(9,{timeout:15000});
   await detail.getByLabel('Consultar una cuenta por UID').fill(identities[0].uid);
   await detail.getByRole('button',{name:'Consultar UID',exact:true}).click();
   await expect(detail.locator('section[aria-labelledby="user-access-heading"]').getByText('Plan efectivo',{exact:true})).toBeVisible({timeout:15000});
  });
  await step('browser_admin_history_ready',async()=>{
   await history.goto(usersUrl);
   await history.getByLabel('Consultar una cuenta por UID').fill(identities[0].uid);
   await expect(history.getByText(/El orden corresponde a la paginación/)).toBeVisible({timeout:15000});
  });
  await step('browser_admin_history_home',async()=>{
   await navigate(history,'/');
   await expect(history.locator('aside:visible a[href="/profile"]')).toBeVisible({timeout:15000});
  });
  await step('browser_admin_focus_retains_detail',async()=>{
   await detail.bringToFront();
   await expect(detail.locator('#user-access-heading')).toBeVisible({timeout:10000});
  });
  await page.bringToFront();
  await logout('browser_logout_admin');
  await step('browser_logout_clears_live_detail',()=>denied(detail));
  await step('browser_logout_history_denied',async()=>{
   await history.bringToFront();
   await history.waitForLoadState('networkidle');
   await history.goBack({waitUntil:'domcontentloaded'});
   await denied(history);
  });
  await step('browser_logout_reload_denied',async()=>{
   await reload(history);
   await denied(history);
  });
  await page.bringToFront();
  await login(identities[1],'browser_reader_after_admin');
  await step('browser_reader_after_admin_profile',async()=>{
   await navigate(page,'/profile');
   await expect(page.getByLabel('Email',{exact:true})).toHaveValue(identities[1].email,{timeout:15000});
  });
  await step('browser_reader_live_tab_denied',()=>denied(detail));
  await step('browser_reader_history_denied',()=>denied(history));
  await step('browser_reader_after_admin_isolated',async()=>{
   const fresh=await context.newPage();
   await fresh.goto(usersUrl,{waitUntil:'domcontentloaded'});
   await denied(fresh);
  });
  return completed;
 }catch(error){throw Object.assign(Error('Browser ecosystem check failed'),{check:limited?'browser_local_rate_limit':phase,assertionKind:assertionKind(error),completedChecks:[...completed]});}finally{await browser.close();}
}
module.exports={ORIGIN,VERITY,MBA,responseDiagnostic,assertionKind,withCompletedChecks,allowedBrowser,runChecks,visual};
