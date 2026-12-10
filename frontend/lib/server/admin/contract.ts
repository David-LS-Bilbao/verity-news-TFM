import type { AdminConfiguration, AdminEnvelope, AdminMeta, AdminMetric, AdminOverview, AdminPolicies, AdminSources, AdminUser, AdminUsers } from '@/lib/admin/types';

type ObjectValue = Record<string, unknown>;
const STATES = ['available','unavailable','stale','not_instrumented'];
const ENVIRONMENTS = ['local','staging','production','unknown'];
export const METRIC_KEYS = {
  verity:['articles','articlesWithImage','analyzedArticles','profiles','freeProfiles','premiumProfiles','activeUsers','firebaseIdentities','rssReferences','rssUniqueFeeds','pendingEmbeddingJobs','databaseBytes'],
  mba:['countries','outlets','feeds','activeFeeds','articles','completedAnalyses','pendingAnalyses','databaseBytes'],
} as const;
export function object(value: unknown): ObjectValue {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid administrative contract');
  return value as ObjectValue;
}
function text(value: unknown, max = 256): string { if(typeof value !== 'string'||value.length>max||/[\u0000-\u001f]/.test(value))throw new Error('Invalid administrative text');return value; }
function boolean(value: unknown): boolean { if(typeof value!=='boolean')throw new Error('Invalid administrative boolean');return value; }
function count(value: unknown): number { if(typeof value!=='number'||!Number.isSafeInteger(value)||value<0)throw new Error('Invalid administrative count');return value; }
function iso(value: unknown): string { const result=text(value,40);if(!Number.isFinite(Date.parse(result))||new Date(result).toISOString()!==result)throw new Error('Invalid administrative date');return result; }
function nullableText(value: unknown,max=256): string|null { return value===null?null:text(value,max); }
function sourceState(value: unknown): AdminMetric['state'] { if(typeof value!=='string'||!STATES.includes(value))throw new Error('Invalid administrative state');return value as AdminMetric['state']; }
function environment(value: unknown): AdminOverview['environment'] { if(typeof value!=='string'||!ENVIRONMENTS.includes(value))throw new Error('Invalid administrative environment');return value as AdminOverview['environment']; }
function metric(value: unknown, module: 'verity'|'mba'): AdminMetric {
  const m=object(value),state=sourceState(m.state),unit=text(m.unit,16);
  if(!['count','bytes','microEUR','datetime','status'].includes(unit))throw new Error('Invalid administrative unit');
  const source=text(m.source,40);if(![module+'.database',module+'.catalog',module+'.runtime','not_instrumented'].includes(source))throw new Error('Invalid administrative source');
  const asOf=m.asOf===null?null:iso(m.asOf);
  let parsed: AdminMetric['value']=null;
  if(state==='available'||state==='stale') {
    if(asOf===null)throw new Error('Missing observation date');
    parsed=unit==='count'||unit==='bytes'?count(m.value):unit==='datetime'?iso(m.value):text(m.value,80);
    if(unit==='microEUR'&&!/^\d{1,20}$/.test(String(parsed)))throw new Error('Invalid administrative currency');
  } else if(m.value!==null)throw new Error('Unavailable metric must be null');
  return{value:parsed,unit:unit as AdminMetric['unit'],state,source,asOf};
}
function meta(value: unknown,module:'verity'|'mba'): AdminMeta {
  const m=object(value),p=object(m.period);
  if(m.schemaVersion!=='verity-admin/v1'||p.from!==null||p.to!==null||p.timezone!=='UTC'||!Array.isArray(m.sources)||m.sources.length!==1)throw new Error('Invalid administrative envelope');
  const source=object(m.sources[0]);if(source.key!==module)throw new Error('Mismatched administrative source');
  return{schemaVersion:'verity-admin/v1',observedAt:iso(m.observedAt),period:{from:null,to:null,timezone:'UTC'},sources:[{key:module,state:sourceState(source.state),asOf:source.asOf===null?null:iso(source.asOf)}],partial:boolean(m.partial)};
}
function envelope<T>(value: unknown,module:'verity'|'mba',parse:(data:unknown)=>T):AdminEnvelope<T> {
  const v=object(value);if(v.success!==true)throw new Error('Administrative request failed');return{success:true,data:parse(v.data),meta:meta(v.meta,module)};
}
export function parseOverview(value:unknown,module:'verity'|'mba'):AdminEnvelope<AdminOverview> {
  return envelope(value,module,data=>{const d=object(data),raw=object(d.metrics);if(d.module!==module)throw new Error('Mismatched module');
    return{module,environment:environment(d.environment),metrics:Object.fromEntries(METRIC_KEYS[module].map(key=>{const parsed=metric(raw[key],module);if(parsed.unit!==(key==='databaseBytes'?'bytes':'count'))throw new Error('Metric unit mismatch');return[key,parsed];}))};});
}
function user(value:unknown):AdminUser {
  const u=object(value),uid=text(u.uid,128);if(!uid)throw new Error('Missing identity');
  if(!Array.isArray(u.providers)||u.providers.length>20)throw new Error('Invalid providers');
  const providers=u.providers.map(v=>{const provider=text(v,64);if(!/^[a-zA-Z0-9._-]+$/.test(provider))throw new Error('Invalid provider');return provider;});
  let profile:AdminUser['profile']=null;if(u.profile!==null){const p=object(u.profile);if(p.plan!=='FREE'&&p.plan!=='PREMIUM')throw new Error('Invalid plan');profile={plan:p.plan,deepAnalysis:boolean(p.deepAnalysis),createdAt:iso(p.createdAt)};}
  return{uid,email:nullableText(u.email,254),displayName:nullableText(u.displayName),providers,emailVerified:boolean(u.emailVerified),disabled:boolean(u.disabled),admin:boolean(u.admin),profile};
}
export function parseUsers(value:unknown,limit:number):AdminEnvelope<AdminUsers> {
  return envelope(value,'verity',data=>{const d=object(data);if(d.order!=='firebase-pagination'||!Array.isArray(d.items)||d.items.length>limit)throw new Error('Invalid users page');
    const items=d.items.map(user);if(new Set(items.map(x=>x.uid)).size!==items.length)throw new Error('Repeated users');const nextCursor=nullableText(d.nextCursor,4096);if(nextCursor!==null&&!/^[A-Za-z0-9_-]+$/.test(nextCursor))throw new Error('Invalid user cursor');return{items,nextCursor,order:'firebase-pagination'};});
}
export function parseUser(value:unknown):AdminEnvelope<AdminUser> {return envelope(value,'verity',user);}
export function parsePolicies(value:unknown):AdminEnvelope<AdminPolicies> {
  return envelope(value,'verity',data=>{const d=object(data);if(!Array.isArray(d.plans)||d.plans.length!==2)throw new Error('Invalid plan policies');
    const plans=d.plans.map(value=>{const p=object(value);if((p.key!=='FREE'&&p.key!=='PREMIUM')||p.chatRequiresEntitlement!==true)throw new Error('Invalid plan policy');return{key:p.key as 'FREE'|'PREMIUM',monthlyAnalysisLimit:count(p.monthlyAnalysisLimit),monthlyChatLimit:count(p.monthlyChatLimit),chatRequiresEntitlement:true as const};});if(new Set(plans.map(p=>p.key)).size!==2)throw new Error('Repeated plan policy');return{plans,version:text(d.version,100)};});
}
export function parseSources(value:unknown):AdminEnvelope<AdminSources> {
  return envelope(value,'verity',data=>{const d=object(data);if(d.historyAvailable!==false||!Array.isArray(d.items)||d.items.length>500)throw new Error('Invalid sources');const items=d.items.map(value=>{const s=object(value),url=text(s.url,2048),parsed=new URL(url);if(!['http:','https:'].includes(parsed.protocol)||parsed.username||parsed.password||parsed.hash)throw new Error('Invalid source URL');return{id:text(s.id,128),category:text(s.category,64),url,publisher:text(s.publisher,256)};});if(new Set(items.map(s=>s.id)).size!==items.length)throw new Error('Repeated source');return{items,historyAvailable:false};});
}
export function parseConfiguration(value:unknown):AdminEnvelope<AdminConfiguration> {
  return envelope(value,'verity',data=>{const d=object(data);if(typeof d.semanticMode!=='string'||!['off','parallel','legacy','unknown'].includes(d.semanticMode))throw new Error('Invalid semantic configuration');return{environment:environment(d.environment),aiEnabled:d.aiEnabled===null?null:boolean(d.aiEnabled),backgroundJobsEnabled:d.backgroundJobsEnabled===null?null:boolean(d.backgroundJobsEnabled),semanticMode:String(d.semanticMode)};});
}
