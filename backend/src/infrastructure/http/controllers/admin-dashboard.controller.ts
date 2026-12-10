import type { Request, Response } from 'express';
import type { AdminDashboardService } from '../../../application/admin/admin-dashboard.service';
import { AdminReadError } from '../../../application/admin/admin-dashboard.types';

export class AdminDashboardController {
  constructor(private readonly service: AdminDashboardService) {}
  private async respond(res: Response, read: () => unknown | Promise<unknown>) {
    res.setHeader('Cache-Control', 'no-store');
    try { res.json(await read()); }
    catch (error) { const status = error instanceof AdminReadError ? error.status : 503;
      const code = error instanceof AdminReadError ? error.code : 'DATA_UNAVAILABLE';
      res.status(status).json({ success: false, error: { code, message: status === 400 ? 'Parámetros de consulta inválidos.' : status === 404 ? 'Cuenta no encontrada.' : 'La consulta administrativa no está disponible.' } }); }
  }
  private noQuery(req: Request): void { if (Object.keys(req.query).length) throw new AdminReadError(400, 'VALIDATION_ERROR'); }
  overview = (req: Request, res: Response) => this.respond(res, () => { this.noQuery(req); return this.service.overview(); });
  users = (req: Request, res: Response) => this.respond(res, () => {
    if (Object.keys(req.query).some(key => key !== 'limit' && key !== 'cursor') || (req.query.limit !== undefined && (typeof req.query.limit !== 'string' || !/^[1-9]\d{0,2}$/.test(req.query.limit) || Number(req.query.limit) > 100)) || (req.query.cursor !== undefined && typeof req.query.cursor !== 'string')) throw new AdminReadError(400, 'VALIDATION_ERROR');
    return this.service.users(req.query.limit === undefined ? 20 : Number(req.query.limit), req.query.cursor as string | undefined);
  });
  user = (req: Request, res: Response) => this.respond(res, () => { this.noQuery(req); return this.service.userById(String(req.params.uid)); });
  policies = (req: Request, res: Response) => this.respond(res, () => { this.noQuery(req); return this.service.accessPolicies(); });
  sources = (req: Request, res: Response) => this.respond(res, () => { this.noQuery(req); return this.service.sources(); });
  configuration = (req: Request, res: Response) => this.respond(res, () => { this.noQuery(req); return this.service.configurationRead(); });
}
