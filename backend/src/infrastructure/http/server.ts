import express, { Application, Request, Response, NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import * as Sentry from '@sentry/node'; // Sprint 15: Sentry integration (v8+ API)
import { DependencyContainer } from '../config/dependencies';
import { operationalRoutes } from './routes/operational-policy.routes';
import { createFeedRoutes } from './routes/feed-management.routes';
import { FeedStore, type Dispatch } from '../admin/feeds.store';
import { createIngestRoutes } from './routes/ingest.routes';
import { createAnalyzeRoutes } from './routes/analyze.routes';
import { createNewsRoutes } from './routes/news.routes';
import { createChatRoutes } from './routes/chat.routes';
import { createSearchRoutes } from './routes/search.routes';
import { createSourcesRoutes } from './routes/sources.routes';
import { createUserRoutes } from './routes/user.routes';
import { createEntitlementsRoutes } from './routes/entitlements.routes';
import { createTopicRoutes } from './routes/topic.routes';
import { createHealthRoutes } from './routes/health.routes';
import { createSubscriptionRoutes } from './routes/subscription.routes';
import { createAdminAiUsageRoutes } from './routes/admin-ai-usage.routes';
import { requireAdministrator } from './middleware/admin-auth.middleware';
import { createAdminDashboardRoutes } from './routes/admin-dashboard.routes';
import { createAdminDashboardController } from '../admin/admin-dashboard.factory';
import type { AdminDashboardController } from './controllers/admin-dashboard.controller';
import type { AdminAccessController } from './controllers/admin-access.controller';
import { createAdminAccessController } from '../admin/admin-access.factory';
import { createAdminAccessRoutes } from './routes/admin-access.routes';
import { firebaseAuth } from '../external/firebase.admin';
import { errorHandler } from './middleware/error.handler';
import { privateHttpError, protectPrivateHttp } from './middleware/private-http';
import { requestLogger } from './middleware/request.logger';
import { EntityNotFoundError } from '../../domain/errors/domain.error';

export function createServer(overrides: Partial<Pick<DependencyContainer, 'searchController' | 'chatController' | 'ingestController' | 'newsRefreshController'>> & { syncFeed?: Dispatch; adminDashboardController?: AdminDashboardController; adminAccessController?: AdminAccessController } = {}): Application {
  const app = express();
  app.set('trust proxy', 1);

  // Initialize dependencies
  const container = { ...DependencyContainer.getInstance(), ...overrides };

  // Request Logger - PRIMERO para capturar todas las peticiones desde el inicio
  app.use(protectPrivateHttp);
  app.use(requestLogger);

  // Security middleware
  app.use(helmet());

  // CORS configuration - ANTES del rate limiter para que las respuestas 429 incluyan headers CORS
  const defaultOrigins = [
    'http://localhost:3001',
    'http://localhost:3002',
    'http://localhost:5173',
  ];
  const envOrigins = process.env.CORS_ORIGIN
    ? process.env.CORS_ORIGIN.split(',').map((origin) => origin.trim()).filter(Boolean)
    : defaultOrigins;
  const allowedOrigins = envOrigins.length > 0 ? envOrigins : defaultOrigins;

  app.use(cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      if (allowedOrigins.includes(origin)) return callback(null, true);
      return callback(new Error('Not allowed by CORS'));
    },
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    credentials: true,
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'sentry-trace',
      'baggage',
      'x-cron-secret',
      'x-admin-secret',
      'x-correlation-id',
      'Idempotency-Key',
    ],
    exposedHeaders: ['sentry-trace'],
  }));

  // Rate limiting - prevent abuse (DESPUÉS de CORS para que 429 tenga headers CORS)
  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: process.env.NODE_ENV === 'production' ? 300 : 10000, // 300 en prod, 10k en dev
    message: { error: 'Too many requests, please try again later.' },
    standardHeaders: true,
    legacyHeaders: false,
  });
  app.use('/api/', limiter);

  // Body parser
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  // Administration is checked before middleware that may trigger background work.
  app.get('/api/admin/session', requireAdministrator, (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ success: true, data: { admin: true, uid: res.locals.adminActor.uid } });
  });
  app.use('/api/admin/ai-usage', createAdminAiUsageRoutes(container.adminAiUsageController));
  app.use('/api/admin', createAdminAccessRoutes(overrides.adminAccessController ?? createAdminAccessController(firebaseAuth)));
  app.use('/api/admin/operational-policy', operationalRoutes(async () => {
    const rows = await container.prisma.$queryRaw<{ ready:boolean }[]>`SELECT active_operation_id IS NULL AS ready FROM admin_authority_state WHERE id='global'`;
    return rows.length === 1 && rows[0]?.ready === true;
  }));
  app.use('/api/admin/feed-management', createFeedRoutes(new FeedStore(container.prisma, overrides.syncFeed)));
  app.use('/api/admin', createAdminDashboardRoutes(overrides.adminDashboardController ?? createAdminDashboardController(container.prisma)));
  app.use('/api/analyze', createAnalyzeRoutes(container.analyzeController));

  // Reads remain side-effect free; readers check bounded RSS freshness through POST /api/news/refresh.

  // Health Routes - basic health check and readiness probe
  app.use('/health', createHealthRoutes(container.healthController));

  // Root route for platform health checks (e.g. Render)
  app.get('/', (_req: Request, res: Response) => {
    res.status(200).json({
      name: 'verity-news-api',
      status: 'ok',
      health: '/health',
    });
  });

  // API Routes
  console.log('📚 Registrando rutas...');

  app.use('/api/news', createNewsRoutes(container.newsController, container.newsRefreshController));
  app.use('/api/ingest', createIngestRoutes(container.ingestController));
  app.use('/api/chat', createChatRoutes(container.chatController));
  app.use('/api/search', createSearchRoutes(container.searchController));
  app.use('/api/sources', createSourcesRoutes(container.sourcesController));
  app.use('/api/user', createUserRoutes(container.userController));
  app.use('/api/entitlements', createEntitlementsRoutes(container.entitlementsController));
  app.use('/api/topics', createTopicRoutes(container.topicController));
  app.use('/api/subscription', createSubscriptionRoutes(container.subscriptionController));

  // 404 handler - Lanza error en lugar de enviar respuesta directa
  app.use((req: Request, _res: Response, next: NextFunction) => {
    next(new EntityNotFoundError('Route', req.path));
  });

  // 🔍 Sprint 15: Sentry error handler (v10+ API)
  // This captures errors and sends them to Sentry, also handles distributed tracing
  app.use(privateHttpError);
  Sentry.setupExpressErrorHandler(app);

  // Global Error Handler - DEBE IR AL FINAL de todos los middlewares y rutas
  app.use(errorHandler);

  return app;
}
