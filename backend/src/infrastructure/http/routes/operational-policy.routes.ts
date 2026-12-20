import { Router, type RequestHandler, type Response } from 'express';
import { z } from 'zod';
import { isSafeReason } from '../../../../../tools/admin/reason.cjs';
import { inspectAuthority, hasCapability } from '../../../../../tools/admin/permissions.cjs';
import { active, type Operations } from '../../../../../tools/local/admin-operations.cjs';
import { requireAdministrator } from '../middleware/admin-auth.middleware';
import { guardAdminOperation } from '../middleware/admin-operation.middleware';

const base = {
  reason: z.string().trim().min(10).max(500).regex(/^[^\x00-\x1f\x7f]+$/u).refine(isSafeReason),
  expectedVersion: z.number().int().nonnegative(),
};
const limit = (max:number) => z.number().int().min(1).max(max);
const command = z.discriminatedUnion('action', [
  z.strictObject({...base,action:z.literal('limits'), freeAnalysis:limit(500), freeChat:limit(20),
    premiumAnalysis:limit(5000), premiumChat:limit(200)}),
  z.strictObject({...base,action:z.literal('pause'),paused:z.boolean()}),
  z.strictObject({...base,action:z.literal('backup')}),
  z.strictObject({...base,action:z.literal('preview')}),
]);
function envelope(data:unknown) {
  const observedAt=new Date().toISOString();
  return {success:true,data,meta:{schemaVersion:'verity-admin/v1',observedAt,partial:false,
    period:{from:null,to:null,timezone:'UTC'}, sources:[{key:'local',state:'available',asOf:observedAt}]}};
}
const errors:Record<string,number> = {VALIDATION_ERROR:400, NO_CHANGE:409, VERSION_CONFLICT:409,
  OPERATION_IN_PROGRESS:409, IDEMPOTENCY_CONFLICT:409, RATE_LIMITED:429, COORDINATION_UNAVAILABLE:503,
  AUDIT_UNAVAILABLE:503, REAUTH_REQUIRED:403, CAPABILITY_REQUIRED:403};
function fail(res:Response, error:unknown) {
  const raw = error && typeof error==='object' && 'code' in error ? error.code : null;
  const code = typeof raw==='string' && Object.hasOwn(errors,raw) ? raw : 'COORDINATION_UNAVAILABLE';
  res.status(errors[code]!).json({success:false,error:{code,message:'Operación local no disponible.'}});
}

export function operationalRoutes(ready:()=>Promise<boolean>, open:()=>Operations=active,
  auth:RequestHandler=requireAdministrator) {
  const router=Router();
  router.use((_req,res,next)=>{res.setHeader('Cache-Control','private, no-store'); next();});
  router.get('/',auth,(req,res)=>{
    try {
      if (Object.keys(req.query).length) return fail(res,{code:'VALIDATION_ERROR'});
      res.json(envelope(open().view()));
    } catch (error) { fail(res,error); }
  });
  const permission:RequestHandler=(req,res,next)=>{
    const identity=res.locals.adminIdentity;
    const actor=inspectAuthority(identity?.token,identity?.account);
    const global=req.body?.action!=='backup';
    if (!actor.uid || actor.uid!==res.locals.adminActor?.uid ||
        (global ? !actor.owner : !hasCapability(actor,'operations.backup.request'))) return fail(res,{code:'CAPABILITY_REQUIRED'});
    if (global && actor.reauthenticationRequired) return fail(res,{code:'REAUTH_REQUIRED'});
    next();
  };
  router.post('/',auth,permission,guardAdminOperation(async(req,res)=>{
    try {
      const key=z.uuid().safeParse(req.header('Idempotency-Key'));
      const input=command.safeParse(req.body);
      if (!req.is('application/json') || Object.keys(req.query).length || !key.success || !input.success)
        return fail(res,{code:'VALIDATION_ERROR'});
      if (!await ready()) return fail(res,{code:'COORDINATION_UNAVAILABLE'});
      const store=open();
      const event=store.submit(res.locals.adminActor.uid,key.data.toLowerCase(),input.data,process.env.VERITY_UAT_SESSION!);
      res.status(['PENDING','RUNNING'].includes(event.status)?202:200).json(envelope(event));
    } catch (error) { fail(res,error); }
  }));
  return router;
}
