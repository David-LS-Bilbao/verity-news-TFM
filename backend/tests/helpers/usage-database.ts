import { vi } from 'vitest';
import type { PrismaClient } from '@prisma/client';
/** In-memory transaction fixture; real PostgreSQL locking is tested separately in integration. */
export function usageDatabase(initial:Record<string,unknown>) {
 const rows=new Map<string,any>(Object.entries(initial));let tail=Promise.resolve();
 const query=vi.fn(async(sql:any)=>{const row=rows.get(sql.values[0]);return row?[structuredClone(row)]:[];});
 const update=vi.fn(async({where,data}:any)=>{Object.assign(rows.get(where.id),structuredClone(data));return rows.get(where.id);});
 const transaction=vi.fn(async(callback:any)=>{const previous=tail;let release!:()=>void;tail=new Promise<void>(resolve=>release=resolve);await previous;const snapshot=structuredClone(rows);try{return await callback({$queryRaw:query,user:{update}});}catch(error){rows.clear();for(const[k,v]of snapshot)rows.set(k,v);throw error;}finally{release();}});
 const client={$transaction:transaction,user:{findMany:vi.fn(async()=>[...rows.values()].map(({id})=>({id})))}}as unknown as PrismaClient;
 return{rows,query,update,transaction,client};
}
export const usageUser=(id:string,stats:Record<string,unknown>={})=>({id,subscriptionPlan:'FREE',preferences:{entitlements:{deepAnalysis:true}},usageStats:stats});
