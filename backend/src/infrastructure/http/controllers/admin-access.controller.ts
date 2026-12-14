import type { Request, Response } from 'express';
import type { AdminAccessService } from '../../../application/admin/admin-access.service';
import type { AdminAccessAction, AdminIdentity } from '../../../application/admin/admin-access.types';
import { AdminAccessError } from '../../../application/admin/admin-access.types';

export class AdminAccessController {
  constructor(private readonly service: AdminAccessService) {}
  private identity(res: Response): AdminIdentity { const value = res.locals.adminIdentity as AdminIdentity | undefined; if (!value) throw new AdminAccessError(401, 'IDENTITY_INVALID'); return value; }
  private noQuery(req: Request) { if (Object.keys(req.query).length) throw new AdminAccessError(400, 'VALIDATION_ERROR'); }
  private async respond(res: Response, action: () => Promise<unknown>) {
    res.setHeader('Cache-Control', 'no-store');
    try { res.json(await action()); }
    catch (error) { const status = error instanceof AdminAccessError ? error.status : 503; const code = error instanceof AdminAccessError ? error.code : 'AUDIT_UNAVAILABLE'; res.status(status).json({ success: false, error: { code, message: status === 401 ? 'La sesión no es válida.' : status === 403 ? 'La operación requiere un permiso o una autenticación adicional.' : status === 400 ? 'Los datos de la operación no son válidos.' : status === 404 ? 'El recurso no está disponible.' : status === 409 ? 'El recurso o la operación han cambiado. Consulta su estado.' : 'La operación administrativa no está disponible de forma segura.' } }); }
  }
  authority = (req: Request, res: Response) => this.respond(res, () => { const identity = this.identity(res); this.noQuery(req); return this.service.authority(identity); });
  access = (req: Request, res: Response) => this.respond(res, () => { const identity = this.identity(res); this.noQuery(req); return this.service.access(identity, String(req.params.uid)); });
  operation = (req: Request, res: Response) => this.respond(res, () => { const identity = this.identity(res); this.noQuery(req); return this.service.operation(identity, String(req.params.id)); });
  audit = (req: Request, res: Response) => this.respond(res, () => {
    const identity = this.identity(res);
    if (Object.keys(req.query).some(key => key !== 'limit' && key !== 'cursor') || (req.query.limit !== undefined && (typeof req.query.limit !== 'string' || !/^(?:[1-9]\d?|100)$/.test(req.query.limit))) || (req.query.cursor !== undefined && typeof req.query.cursor !== 'string')) throw new AdminAccessError(400, 'VALIDATION_ERROR');
    return this.service.audit(identity, req.query.limit === undefined ? 20 : Number(req.query.limit), req.query.cursor as string | undefined);
  });
  mutation = (action: AdminAccessAction) => (req: Request, res: Response) => this.respond(res, async () => {
    const identity = this.identity(res); this.noQuery(req);
    const key = req.get('Idempotency-Key'); if (!key) throw new AdminAccessError(400, 'VALIDATION_ERROR');
    const result = await this.service.mutate(identity, action, String(req.params.uid), key, req.body);
    res.status(result.data.status === 'COMPLETED' ? 200 : result.data.status === 'FAILED' ? 409 : 202);
    return result;
  });
}
