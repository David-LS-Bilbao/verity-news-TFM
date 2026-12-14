import 'server-only';
import { NextRequest, NextResponse } from 'next/server';
import type { AdminDashboard, AdminEnvelope, AdminMeta, AdminOverview } from '@/lib/admin/types';
import { ensureAiUsageAuth } from '@/lib/server/ai-usage-admin';
import { readLocalAdminStatus } from './local-status';
import { parseConfiguration, parseOverview, parsePolicies, parseSources, parseUser, parseUsers } from './contract';

type Resource='overview'|'users'|'access-policies'|'sources'|'configuration';
class AdminReadError extends Error {constructor(readonly status:number,readonly code:string){super('Administrative read unavailable');}}
export function adminOrigin(module:'verity'|'mba'):string {
  const raw=module==='verity'?process.env.AI_USAGE_VERITY_API_URL??process.env.NEXT_PUBLIC_API_URL:process.env.AI_USAGE_MBA_API_URL??process.env.MBA_API_BASE_URL??process.env.NEXT_PUBLIC_MBA_API_URL;
  if(!raw)throw new AdminReadError(503,'SOURCE_UNAVAILABLE');const url=new URL(raw);
  if(!['http:','https:'].includes(url.protocol)||url.username||url.password||url.search||url.hash||!['','/','/api','/api/'].includes(url.pathname))throw new AdminReadError(503,'SOURCE_UNAVAILABLE');return url.origin;
}
async function boundedJson(response:Response):Promise<unknown>{
  const max=1_048_576,length=response.headers.get('content-length');if(length!==null&&Number(length)>max)throw new Error('Oversized administrative response');
  const reader=response.body?.getReader();if(!reader)throw new Error('Missing administrative response');const chunks:Uint8Array[]=[];let total=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>max){await reader.cancel();throw new Error('Oversized administrative response');}chunks.push(value);}}
  finally{reader.releaseLock();}
  const bytes=new Uint8Array(total);let offset=0;for(const value of chunks){bytes.set(value,offset);offset+=value.byteLength;}return JSON.parse(new TextDecoder().decode(bytes));
}
async function requestSource(module:'verity'|'mba',route:string,authorization:string):Promise<unknown>{
  const response=await fetch(adminOrigin(module)+route,{method:'GET',headers:{Authorization:authorization},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10_000)});
  if(response.status===401||response.status===403)throw new AdminReadError(response.status,response.status===401?'IDENTITY_INVALID':'CAPABILITY_REQUIRED');
  if(!response.ok)throw new AdminReadError(response.status===400?400:response.status===404?404:503,response.status===400?'VALIDATION_ERROR':response.status===404?'NOT_FOUND':'SOURCE_UNAVAILABLE');return boundedJson(response);
}
function queries(request:NextRequest,resource:Resource,uid?:string):{suffix:string;limit:number}{
  const p=request.nextUrl.searchParams,allowed=resource==='users'&&!uid?['limit','cursor']:[];
  for(const key of p.keys())if(!allowed.includes(key)||p.getAll(key).length!==1)throw new AdminReadError(400,'VALIDATION_ERROR');
  let limit=20;if(p.has('limit')){const raw=p.get('limit')!;if(!/^(?:[1-9]\d?|100)$/.test(raw))throw new AdminReadError(400,'VALIDATION_ERROR');limit=Number(raw);}
  const cursor=p.get('cursor');if(cursor!==null&&(!/^[A-Za-z0-9_-]{1,4096}$/.test(cursor)))throw new AdminReadError(400,'VALIDATION_ERROR');
  if(uid!==undefined&&(!uid||uid.length>128||/[\u0000-\u001f\u007f]/.test(uid)||uid==='.'||uid==='..'))throw new AdminReadError(400,'VALIDATION_ERROR');
  return{suffix:p.size?'?'+p.toString():'',limit};
}
async function dashboard(authorization:string):Promise<AdminEnvelope<AdminDashboard>>{
  const values=await Promise.allSettled((['verity','mba'] as const).map(async module=>parseOverview(await requestSource(module,'/api/admin/overview',authorization),module)));
  for(const value of values)if(value.status==='rejected'&&value.reason instanceof AdminReadError&&[401,403].includes(value.reason.status))throw value.reason;
  const verity:AdminEnvelope<AdminOverview>|null=values[0].status==='fulfilled'?values[0].value:null,mba:AdminEnvelope<AdminOverview>|null=values[1].status==='fulfilled'?values[1].value:null;
  const local=await readLocalAdminStatus(),observedAt=new Date().toISOString();
  const sources:AdminMeta['sources']=(['verity','mba'] as const).map((key,i)=>{const value=values[i];return value.status==='fulfilled'?value.value.meta.sources[0]:{key,state:'unavailable',asOf:null};});
  const localMetrics=Object.values(local.metrics),localMeasured=localMetrics.some(m=>m.state==='available'),localStale=localMetrics.some(m=>m.state==='stale');const localTimes=localMetrics.map(m=>m.asOf).filter((value):value is string=>value!==null).sort();sources.push({key:'local',state:localMeasured?'available':localStale?'stale':'unavailable',asOf:localTimes.at(-1)??null});
  return{success:true,data:{verity:verity?.data??null,mba:mba?.data??null,local},meta:{schemaVersion:'verity-admin/v1',observedAt,period:{from:null,to:null,timezone:'UTC'},sources,partial:!verity||!mba||verity.meta.partial||mba.meta.partial||Object.values(local.metrics).some(m=>m.state!=='available')}};
}
export async function adminRead(request:NextRequest,resource:Resource,uid?:string):Promise<NextResponse>{
  try{
    // Reuses D2's live role check; supplied credentials cannot bypass it or synchronize a profile.
    const authorization=await ensureAiUsageAuth(request);const {suffix,limit}=queries(request,resource,uid);
    let body:unknown;
    if(resource==='overview')body=await dashboard(authorization);
    else{const raw=await requestSource('verity','/api/admin/'+resource+(uid?'/'+encodeURIComponent(uid):'')+suffix,authorization);
      body=resource==='users'?(uid?parseUser(raw):parseUsers(raw,limit)):resource==='access-policies'?parsePolicies(raw):resource==='sources'?parseSources(raw):parseConfiguration(raw);}
    return NextResponse.json(body,{headers:{'Cache-Control':'no-store'}});
  }catch(error){
    const status=error instanceof AdminReadError?error.status:typeof error==='object'&&error!==null&&'status' in error&&[401,403].includes(Number(error.status))?Number(error.status):503;
    const code=error instanceof AdminReadError?error.code:status===401?'IDENTITY_INVALID':status===403?'CAPABILITY_REQUIRED':'SOURCE_UNAVAILABLE';
    return NextResponse.json({success:false,error:{code,message:status===401?'La sesión no es válida.':status===403?'Acceso exclusivo de administración.':status===400?'Los filtros no son válidos.':status===404?'Recurso no encontrado.':'Los datos administrativos no están disponibles temporalmente.'}},{status,headers:{'Cache-Control':'no-store'}});
  }
}
