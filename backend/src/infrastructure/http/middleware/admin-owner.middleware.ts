import type { RequestHandler } from 'express';
import { inspectAuthority } from '../../../../../tools/admin/permissions.cjs';
/** The legacy Verity AI batch has no delegated capability in the approved policy. */
export const requireAdministrativeOwnership: RequestHandler = (_request, response, next) => {
 const identity = response.locals.adminIdentity;
 if (!identity || !inspectAuthority(identity.token,identity.account).owner) {
  response.status(403).json({success:false,error:{code:'CAPABILITY_REQUIRED',message:'Esta operación global requiere propiedad administrativa.'}});
  return;
 }
 next();
};
