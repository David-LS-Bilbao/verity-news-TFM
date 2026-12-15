export const policyUrl = '/api/internal/admin/operational-policy';
export const limits = {freeAnalysis:500,freeChat:20,premiumAnalysis:5000,premiumChat:200} as const;
export type Limits = Record<keyof typeof limits, number>;
export type Policy = Limits & {paused:boolean};
export const actions = {limits:'Cuotas mensuales',pause:'Pausa de IA',backup:'Copia verificada',preview:'Vista previa de retención'};
export const statuses = {INTENT:'Requiere revisión',PENDING:'Pendiente',RUNNING:'En curso',COMPLETED:'Completada',BUSY:'Otra copia en curso',REVIEW:'Requiere revisión',EXPIRED:'Caducada'};
export type Command = {expectedVersion:number;reason:string} & (
  {action:'limits'} & Limits | {action:'pause';paused:boolean} | {action:'backup'|'preview'}
);
export interface Operation {
  id:string; actorUid:string; action:keyof typeof actions; reason:string; version:number;
  before:Policy|null; after:Policy|null; startedAt:string; finishedAt:string|null; status:keyof typeof statuses;
}
export interface OperationalView {
  policy:Policy; defaults:Policy; version:number; changedAt:string|null; history:Operation[];
}
