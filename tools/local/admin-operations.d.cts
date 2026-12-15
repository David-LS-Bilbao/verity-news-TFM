export type Limits = { freeAnalysis:number; freeChat:number; premiumAnalysis:number; premiumChat:number };
export type Policy = Limits & {paused:boolean};
export type Command = {expectedVersion:number; reason:string} & (
  {action:'limits'} & Limits | {action:'pause';paused:boolean} | {action:'backup'|'preview'}
);
export interface Operation {
  id:string; actorUid:string; action:Command['action']; reason:string; version:number;
  before:Policy|null; after:Policy|null; startedAt:string; finishedAt:string|null;
  status:'PENDING'|'RUNNING'|'COMPLETED'|'REVIEW'|'EXPIRED'|'BUSY'|'INTENT';
}
export interface Operations {
  view(): {policy:Policy; defaults:Policy; version:number; changedAt:string|null; history:Operation[]};
  submit(actorUid:string,key:string,input:Command,session:string):Operation;
}
export function active(): Operations;
