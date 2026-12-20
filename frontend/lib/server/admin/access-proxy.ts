import 'server-only';
import { privateReason, visibleReason } from '@/lib/admin/reason';
import { NextRequest, NextResponse } from 'next/server';
import { ensureAiUsageAuth } from '@/lib/server/ai-usage-admin';

const CAPABILITIES = ['users.plan.write','users.status.write','users.sessions.revoke','sources.write','sources.sync','mba.write','mba.ai.request','operations.backup.request'] as const;
const ACTIONS = ['access','status','revoke-sessions','administration'] as const;
const STATUSES = ['PENDING','COMPLETED','FAILED','PARTIAL','RECONCILIATION_REQUIRED'];
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const VERSION = /^[a-f0-9]{64}$/;
const ERROR_CODES = new Set(['ORIGIN_MISMATCH','AUTH_REQUIRED','IDENTITY_INVALID','CAPABILITY_REQUIRED','REAUTH_REQUIRED','MFA_REQUIRED','VALIDATION_ERROR','NOT_FOUND','VERSION_CONFLICT','IDEMPOTENCY_CONFLICT','OWNER_PROTECTED','RATE_LIMITED','IDENTITY_UNAVAILABLE','AUDIT_UNAVAILABLE','COORDINATION_UNAVAILABLE','RECONCILIATION_REQUIRED','CLAIMS_TOO_LARGE']);
type Resource = 'authority'|'access'|'status'|'revoke-sessions'|'administration'|'audit'|'operations';
class AccessProxyError extends Error { constructor(readonly status: number, readonly code: string) { super(code); } }
const object = (value:unknown):Record<string,unknown> => { if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('Invalid administrative object');return value as Record<string,unknown>; };
function text(value:unknown,max=256):string { if(typeof value!=='string'||value.length>max||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value))throw new Error('Invalid administrative text');return value; }
function boolean(value:unknown):boolean { if(typeof value!=='boolean')throw new Error('Invalid administrative boolean');return value; }
function instant(value:unknown):string { const date=text(value,40);if(!Number.isFinite(Date.parse(date))||new Date(date).toISOString()!==date)throw new Error('Invalid administrative date');return date; }
function plan(value:unknown):'FREE'|'PREMIUM' { if(value!=='FREE'&&value!=='PREMIUM')throw new Error('Invalid administrative plan');return value; }
function caps(value:unknown):string[] { if(!Array.isArray(value)||value.length>CAPABILITIES.length||value.some(v=>typeof v!=='string'||!CAPABILITIES.includes(v as typeof CAPABILITIES[number]))||new Set(value).size!==value.length)throw new Error('Invalid administrative capabilities');return [...value]; }
function uid(value:unknown):string { const id=text(value,128);if(!id||/[\u0000-\u001f\u007f]/.test(id)||id==='.'||id==='..')throw new AccessProxyError(400,'VALIDATION_ERROR');return id; }
function version(value:unknown):string { const parsed=text(value,64);if(!VERSION.test(parsed))throw new Error('Invalid administrative version');return parsed; }
function override(value:unknown) { if(value===null)return null;const p=object(value);return{plan:p.plan===null?null:plan(p.plan),deepAnalysis:p.deepAnalysis===null?null:boolean(p.deepAnalysis),startsAt:instant(p.startsAt),expiresAt:p.expiresAt===null?null:instant(p.expiresAt)}; }
function snapshot(value:unknown) { const p=object(value);return{uid:uid(p.uid),version:version(p.version),basePlan:plan(p.basePlan),baseDeepAnalysis:boolean(p.baseDeepAnalysis),plan:plan(p.plan),deepAnalysis:boolean(p.deepAnalysis),override:override(p.override),admin:boolean(p.admin),owner:boolean(p.owner),capabilities:caps(p.capabilities),disabled:boolean(p.disabled)}; }
function operation(value:unknown) { const p=object(value),id=text(p.id,36),action=text(p.action,32),status=text(p.status,32);if(!UUID.test(id)||!ACTIONS.includes(action as typeof ACTIONS[number])||!STATUSES.includes(status))throw new Error('Invalid administrative operation');const code=p.resultCode===null?null:text(p.resultCode,80);if(code!==null&&!/^[A-Z][A-Z_0-9]*$/.test(code))throw new Error('Invalid administrative result');return{id,actorUid:uid(p.actorUid),targetUid:uid(p.targetUid),action,reason:visibleReason(text(p.reason,500)),status,createdAt:instant(p.createdAt),completedAt:p.completedAt===null?null:instant(p.completedAt),resultCode:code,before:p.before===null?null:snapshot(p.before),after:p.after===null?null:snapshot(p.after)}; }
function envelope(value:unknown,resource:Resource,limit=20) { const v=object(value),m=object(v.meta),p=object(m.period);if(v.success!==true||m.schemaVersion!=='verity-admin/v1'||p.from!==null||p.to!==null||p.timezone!=='UTC'||!Array.isArray(m.sources)||m.sources.length!==1)throw new Error('Invalid administrative envelope');const s=object(m.sources[0]);if(s.key!=='verity'||s.state!=='available')throw new Error('Invalid administrative source');const meta={schemaVersion:'verity-admin/v1',observedAt:instant(m.observedAt),period:{from:null,to:null,timezone:'UTC'},sources:[{key:'verity',state:'available',asOf:s.asOf===null?null:instant(s.asOf)}],partial:boolean(m.partial)};
 let data:unknown;
 if(resource==='authority'){const d=object(v.data);data={uid:uid(d.uid),owner:boolean(d.owner),capabilities:caps(d.capabilities),reauthenticationRequired:boolean(d.reauthenticationRequired),mfaRequired:boolean(d.mfaRequired),writesAvailable:boolean(d.writesAvailable)};}
 else if(resource==='access')data=snapshot(v.data);
 else if(resource==='audit'){const d=object(v.data);if(!Array.isArray(d.items)||d.items.length>limit)throw new Error('Invalid audit page');const nextCursor=d.nextCursor===null?null:text(d.nextCursor,4096);if(nextCursor!==null&&!/^[a-zA-Z0-9_-]+$/.test(nextCursor))throw new Error('Invalid audit cursor');data={items:d.items.map(operation),nextCursor};}
 else data=operation(v.data);
 return{success:true,data,meta};
}
function origin():string { const raw=process.env.AI_USAGE_VERITY_API_URL??process.env.NEXT_PUBLIC_API_URL;if(!raw)throw new AccessProxyError(503,'IDENTITY_UNAVAILABLE');const u=new URL(raw);if(!['http:','https:'].includes(u.protocol)||u.username||u.password||u.search||u.hash||!['','/','/api','/api/'].includes(u.pathname))throw new AccessProxyError(503,'IDENTITY_UNAVAILABLE');return u.origin; }
export async function boundedJson(stream:ReadableStream<Uint8Array>|null,max:number):Promise<unknown> { const reader=stream?.getReader();if(!reader)throw new Error('Missing administrative response');const parts:Uint8Array[]=[];let size=0;try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>max){await reader.cancel();throw new Error('Administrative payload too large');}parts.push(value);}}finally{reader.releaseLock();}const joined=new Uint8Array(size);let offset=0;for(const part of parts){joined.set(part,offset);offset+=part.length;}return JSON.parse(new TextDecoder().decode(joined)); }
function validateBody(value:unknown,resource:Resource):Record<string,unknown> { const b=object(value),required=['expectedVersion','reason'],allowed=[...required,...(resource==='access'?['plan','deepAnalysis','startsAt','expiresAt']:resource==='status'?['disabled']:resource==='administration'?['admin','capabilities']:[])];if(Object.keys(b).some(k=>!allowed.includes(k)))throw new Error('Unexpected administrative field');const reason=text(b.reason,500).trim();if(reason.length<10 || privateReason(reason))throw new Error('Administrative reason required');const result:Record<string,unknown>={expectedVersion:version(b.expectedVersion),reason};
 if(resource==='access'){if(!('plan'in b)&&!('deepAnalysis'in b))throw new Error('Missing access change');if('plan'in b)result.plan=b.plan===null?null:plan(b.plan);if('deepAnalysis'in b)result.deepAnalysis=b.deepAnalysis===null?null:boolean(b.deepAnalysis);result.startsAt=instant(b.startsAt);result.expiresAt=b.expiresAt===null?null:instant(b.expiresAt);if(result.expiresAt!==null&&Date.parse(String(result.expiresAt))<=Date.parse(String(result.startsAt)))throw new Error('Invalid grant interval');}
 if(resource==='status')result.disabled=boolean(b.disabled);
 if(resource==='administration'){result.admin=boolean(b.admin);result.capabilities=caps(b.capabilities);if(result.admin===false&&(result.capabilities as string[]).length)throw new Error('Capabilities require administration');}
 return result;
}
/** Next normalizes loopback URLs to localhost; Host retains the browser's actual destination.
 * Do not trust forwarded-host or treat different loopback origins as interchangeable. */
export function matchesRequestOrigin(request:NextRequest,supplied:string):boolean {
 try {
  const expected=new URL(request.nextUrl.origin);
  if(!['http:','https:'].includes(expected.protocol))return false;
  const host=request.headers.get('host');
  if(host!==null){
   if(!host||/\s/.test(host)||['/','\\','?','#','@',','].some(character=>host.includes(character)))return false;
   const actual=new URL(expected.protocol+'//'+host);
   expected.host=actual.host;
  }
  return supplied===expected.origin;
 }catch{return false;}
}
export async function adminAccessProxy(request:NextRequest,resource:Resource,target?:string):Promise<NextResponse> {
 let dispatched=false, responseStarted=false;
 try {
  const authorization=await ensureAiUsageAuth(request);const mutation=request.method!=='GET';
  if(mutation&&!['access','status','revoke-sessions','administration'].includes(resource))throw new AccessProxyError(405,'VALIDATION_ERROR');
  if(mutation&&request.method!==(resource==='access'?'PATCH':'POST'))throw new AccessProxyError(405,'VALIDATION_ERROR');
  const params=request.nextUrl.searchParams;for(const key of params.keys())if(resource!=='audit'||!['limit','cursor'].includes(key)||params.getAll(key).length!==1)throw new AccessProxyError(400,'VALIDATION_ERROR');
  let limit=20;if(params.has('limit')){const raw=params.get('limit')!;if(!/^(?:[1-9]\d?|100)$/.test(raw))throw new AccessProxyError(400,'VALIDATION_ERROR');limit=Number(raw);}const cursor=params.get('cursor');if(cursor!==null&&!/^[A-Za-z0-9_-]{1,4096}$/.test(cursor))throw new AccessProxyError(400,'VALIDATION_ERROR');
  let route='/api/admin/'+resource;
  if(['access','status','revoke-sessions','administration'].includes(resource))route='/api/admin/users/'+encodeURIComponent(uid(target))+'/'+resource;
  if(resource==='operations'){if(!target||!UUID.test(target))throw new AccessProxyError(400,'VALIDATION_ERROR');route+='/'+target;}
  if(resource==='audit'&&params.size)route+='?'+params.toString();
  const headers:Record<string,string>={Authorization:authorization};let body:string|undefined;
  if(mutation){const suppliedOrigin=request.headers.get('origin');if(suppliedOrigin!==null&&!matchesRequestOrigin(request,suppliedOrigin))throw new AccessProxyError(403,'ORIGIN_MISMATCH');if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')??''))throw new AccessProxyError(400,'VALIDATION_ERROR');const key=request.headers.get('idempotency-key');if(!key||!UUID.test(key))throw new AccessProxyError(400,'VALIDATION_ERROR');headers['Idempotency-Key']=key;headers['Content-Type']='application/json';try{body=JSON.stringify(validateBody(await boundedJson(request.body,16_384),resource));}catch{throw new AccessProxyError(400,'VALIDATION_ERROR');}}
  const url=origin()+route;dispatched=mutation;
  const response=await fetch(url,{method:request.method,headers,body,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(mutation?30_000:15_000)});
  responseStarted=true;
  const raw=await boundedJson(response.body,1_048_576);
  if(!response.ok&&response.status===409&&raw&&typeof raw==='object'&&'success'in raw&&raw.success===true) {
   const failed=envelope(raw,'operations').data as ReturnType<typeof operation>;
   if(failed.status!=='FAILED')throw new Error('Invalid failed operation response');
   const code=failed.resultCode&&ERROR_CODES.has(failed.resultCode)?failed.resultCode:'VERSION_CONFLICT';
   return NextResponse.json({success:false,error:{code,message:message(code),operationId:failed.id}},{status:409,headers:{'Cache-Control':'no-store'}});
  }
  if(!response.ok){const rawObject=raw&&typeof raw==='object'&&!Array.isArray(raw)?raw as Record<string,unknown>:{};const e=rawObject.error&&typeof rawObject.error==='object'&&!Array.isArray(rawObject.error)?rawObject.error as Record<string,unknown>:rawObject,code=typeof e.code==='string'&&ERROR_CODES.has(e.code)?e.code:[401,403].includes(response.status)?response.status===401?'IDENTITY_INVALID':'CAPABILITY_REQUIRED':response.status===404?'NOT_FOUND':'SOURCE_UNAVAILABLE';const status=[400,401,403,404,409,429,503].includes(response.status)?response.status:503;return NextResponse.json({success:false,error:{code,message:message(code)}},{status,headers:{'Cache-Control':'no-store'}});}
  const output=envelope(raw,mutation?'operations':resource,limit);return NextResponse.json(output,{status:response.status===202?202:200,headers:{'Cache-Control':'no-store'}});
 } catch(error) {
  if(dispatched)return NextResponse.json({success:false,error:{code:'RECONCILIATION_REQUIRED',message:message('RECONCILIATION_REQUIRED')}},{status:503,headers:{'Cache-Control':'no-store'}});
  if(responseStarted)return NextResponse.json({success:false,error:{code:'SOURCE_UNAVAILABLE',message:message('SOURCE_UNAVAILABLE')}},{status:503,headers:{'Cache-Control':'no-store'}});
  const candidate=typeof error==='object'&&error!==null&&'status'in error?Number(error.status):503;const status=[400,401,403,404,405,409,429,503].includes(candidate)?candidate:503;const code=error instanceof AccessProxyError?error.code:status===401?'IDENTITY_INVALID':status===403?'CAPABILITY_REQUIRED':dispatched?'RECONCILIATION_REQUIRED':'SOURCE_UNAVAILABLE';return NextResponse.json({success:false,error:{code,message:message(code)}},{status,headers:{'Cache-Control':'no-store'}});
 }
}
function message(code:string):string { return ({ORIGIN_MISMATCH:'La dirección de esta página no coincide con la aplicación. Recarga desde su dirección local y vuelve a revisar el cambio.',IDENTITY_INVALID:'La sesión no es válida.',AUTH_REQUIRED:'Inicia sesión para continuar.',CAPABILITY_REQUIRED:'No tienes permiso para esta operación.',REAUTH_REQUIRED:'Vuelve a iniciar sesión para confirmar tu identidad.',MFA_REQUIRED:'Esta operación requiere segundo factor TOTP verificado.',VALIDATION_ERROR:'Revisa los campos y las fechas.',NOT_FOUND:'El recurso no está disponible.',VERSION_CONFLICT:'Los datos han cambiado. Consulta su versión actual antes de continuar.',IDEMPOTENCY_CONFLICT:'Este intento corresponde a otros cambios. Revisa el resultado anterior.',OWNER_PROTECTED:'La cuenta propietaria está protegida.',COORDINATION_UNAVAILABLE:'Los cambios están bloqueados hasta revisar una operación anterior.',AUDIT_UNAVAILABLE:'No se pudo registrar el cambio; consulta su estado antes de continuar.',RECONCILIATION_REQUIRED:'No se puede confirmar el resultado. Consulta la auditoría antes de intentar otro cambio.',CLAIMS_TOO_LARGE:'La cuenta contiene demasiados permisos registrados para admitir este cambio.',RATE_LIMITED:'Hay demasiadas operaciones. Espera antes de continuar.'} as Record<string,string>)[code]??'El servicio administrativo no está disponible. Si estabas confirmando un cambio, consulta primero su estado.'; }
