import 'server-only';
import { privateReason, visibleReason } from '@/lib/admin/reason';
import { NextRequest, NextResponse } from 'next/server';
import { actions, statuses, limits, type Operation, type Command, type OperationalView, type Limits } from '@/lib/admin/operational-policy';
import { ensureAiUsageAuth } from '@/lib/server/ai-usage-admin';
import { boundedJson, matchesRequestOrigin } from './access-proxy';
import { adminOrigin } from './proxy';

const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const headers={'Cache-Control':'private, no-store'};
const refuse=(status:number,code:string)=>NextResponse.json({success:false,error:{code,message:'Operación no disponible.'}},{status,headers});
const errors=['VALIDATION_ERROR','RATE_LIMITED','VERSION_CONFLICT','NO_CHANGE','IDEMPOTENCY_CONFLICT',
  'REAUTH_REQUIRED','CAPABILITY_REQUIRED','OPERATION_IN_PROGRESS','AUDIT_UNAVAILABLE','COORDINATION_UNAVAILABLE'];
function invalid():never {throw Error('Invalid operational data');}
function record(v:unknown) {return v && typeof v==='object' && !Array.isArray(v)?v as Record<string,unknown>:invalid();}
function text(v:unknown,n=128) {return typeof v==='string' && v.trim() && v.length<=n && !/[\x00-\x1f\x7f]/.test(v)?v:invalid();}
function date(v:unknown) {const s=text(v,32);return new Date(s).toISOString()===s?s:invalid();}
function bool(v:unknown) {return typeof v==='boolean'?v:invalid();}
function number(v:unknown) {return typeof v==='number' && Number.isSafeInteger(v) && v>=0?v:invalid();}
function quota(v:Record<string,unknown>):Limits {
  const values={freeAnalysis:number(v.freeAnalysis),freeChat:number(v.freeChat),premiumAnalysis:number(v.premiumAnalysis),premiumChat:number(v.premiumChat)};
  if (values.freeAnalysis>values.premiumAnalysis || values.freeChat>values.premiumChat) invalid();
  for(const key of Object.keys(limits) as (keyof Limits)[]) if (values[key]<1 || values[key]>limits[key]) invalid();
  return values;
}
function policy(v:unknown) {const p=record(v);return {...quota(p),paused:bool(p.paused)};}
function action(v:unknown) {return typeof v==='string' && Object.hasOwn(actions,v)?v as keyof typeof actions:invalid();}
function command(v:unknown):Command {
  const d=record(v),kind=action(d.action);
  const base={reason:text(d.reason,500).trim(),expectedVersion:number(d.expectedVersion)};
  const result=kind==='limits'?{...base,action:kind,...quota(d)} as const:kind==='pause'?{...base,action:kind,paused:bool(d.paused)} as const:{...base,action:kind} as const;
  if([...base.reason].length<10 || privateReason(base.reason) || Object.keys(d).some(k=>!Object.hasOwn(result,k))) invalid();
  return result;
}
function operation(v:unknown):Operation {
  const d=record(v);
  if(!uuid.test(text(d.id)) || !Object.hasOwn(statuses,text(d.status)))invalid();
  return {id:text(d.id),action:action(d.action),actorUid:text(d.actorUid),reason:visibleReason(text(d.reason,500)),
    version:number(d.version),status:d.status as Operation['status'],startedAt:date(d.startedAt),
    finishedAt:d.finishedAt===null?null:date(d.finishedAt),before:d.before===null?null:policy(d.before),after:d.after===null?null:policy(d.after)};
}
function view(v:unknown):OperationalView {
  const d=record(v);
  if(!Array.isArray(d.history)||d.history.length>50)invalid();
  return {policy:policy(d.policy),defaults:policy(d.defaults),version:number(d.version),
    changedAt:d.changedAt===null?null:date(d.changedAt),history:d.history.map(operation)};
}
export async function operationsProxy(req:NextRequest) {
  let sent=false;
  try {
    const authorization=await ensureAiUsageAuth(req);
    if(req.nextUrl.search || !['POST','GET'].includes(req.method))return refuse(400,'VALIDATION_ERROR');
    const write=req.method==='POST';
    const upstream:Record<string,string>={Authorization:authorization};
    let body;
    if(write){
      const origin=req.headers.get('origin'), key=req.headers.get('idempotency-key');
      if(!origin || !matchesRequestOrigin(req,origin))return refuse(403,'ORIGIN_MISMATCH');
      if(!key || !uuid.test(key) || !/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type')??''))return refuse(400,'VALIDATION_ERROR');
      try {body=JSON.stringify(command(await boundedJson(req.body,8192)));}catch{return refuse(400,'VALIDATION_ERROR');}
      upstream['Idempotency-Key']=key;upstream['Content-Type']='application/json';
    }
    const url=adminOrigin('verity')+'/api/admin/operational-policy';
    sent=write;
    const response=await fetch(url,{method:req.method,body,headers:upstream,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)});
    if(response.status===401)return refuse(401,'IDENTITY_INVALID');
    if(response.status===429)return refuse(429,'RATE_LIMITED');
    const raw=record(await boundedJson(response.body,262144));
    if(!response.ok){
      const code=typeof raw.error==='object' && raw.error!==null?record(raw.error).code:null;
      if(typeof code==='string' && errors.includes(code) && [400,403,409,503].includes(response.status))return refuse(response.status,code);
      if(response.status===403)return refuse(403,'CAPABILITY_REQUIRED');
      invalid();
    }
    const meta=record(raw.meta);
    if(raw.success!==true || meta.schemaVersion!=='verity-admin/v1')invalid();
    const data=write?operation(raw.data):view(raw.data);
    if(response.status===202 && (!('status' in data)||!['RUNNING','PENDING'].includes(data.status)))invalid();
    return NextResponse.json({success:true,data,meta:{schemaVersion:'verity-admin/v1',observedAt:date(meta.observedAt),
      partial:false,period:{from:null,to:null,timezone:'UTC'},sources:[{key:'local',state:'available',asOf:date(meta.observedAt)}]}},{headers,status:response.status});
  }catch(error){
    if(sent)return refuse(503,'RECONCILIATION_REQUIRED');
    const status=error && typeof error==='object' && 'status' in error?error.status:0;
    return status===401||status===403?refuse(status,'IDENTITY_INVALID'):refuse(503,'SOURCE_UNAVAILABLE');
  }
}
