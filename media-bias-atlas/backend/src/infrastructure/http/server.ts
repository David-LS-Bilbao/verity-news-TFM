import { UnsafeFeedUrlError } from '../network/safe-feed-reader';
import express from 'express';
import cors from 'cors';
import { setupRoutes } from './routes';
import { prisma } from '../database/prismaClient';

export function createServer(checkDatabase: () => Promise<unknown> = () => prisma.$queryRaw`SELECT 1`): express.Application {
  const app = express();

  // Middleware básicos
  app.use(express.json());
  app.use(cors());

  // Healthcheck endpoint
  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'media-bias-atlas' });
  });
  app.get('/health/readiness', async (_req, res) => {
    try {
      await checkDatabase();
      res.json({ status: 'ready', service: 'media-bias-atlas', database: 'connected' });
    } catch {
      res.status(503).json({ status: 'not_ready', service: 'media-bias-atlas', database: 'disconnected' });
    }
  });

  // Configuración de rutas de dominio
  setupRoutes(app);

  // Error handler básico (Atrapando validaciones de Zod o errores controlados)
  app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction): void => {
    if (err instanceof UnsafeFeedUrlError) {
      res.status(400).json({ error: 'Unsafe feed URL' });
      return;
    }
    if (err.name === 'ZodError') {
      res.status(400).json({ error: 'Validation Error', details: err.issues });
      return;
    }
    
    // Errores controlados por dominio/casos de uso (ej. País no existe o Duplicado Prisma)
    let statusCode = 500;
    let publicMessage = 'No se pudo completar la operación.';

    if (err.message?.includes('not found') || err.message?.includes('no encontrado')) {
      statusCode = 404;
      publicMessage = 'Recurso no encontrado.';
    }
    // P2002 es Unique Constraint Failed en Prisma
    if (err.code === 'P2002') { 
      statusCode = 409; // Conflicto
      publicMessage = 'El registro ya existe (violación de clave única).';
    }

    const databaseUnavailable = err.code === 'P1001'
      || err.name === 'PrismaClientInitializationError'
      || err.message?.includes("Can't reach database server");

    if (databaseUnavailable) {
      statusCode = 503;
      publicMessage = 'El servicio de datos no está disponible temporalmente.';
    }

    res.status(statusCode).json({
      error: statusCode === 500 ? 'Internal Server Error' : statusCode === 503 ? 'Service Unavailable' : 'Domain Error',
      message: publicMessage,
    });
  });

  return app;
}
