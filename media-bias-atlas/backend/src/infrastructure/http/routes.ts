import { auditAdminOperation } from './middleware/admin-audit';
import { Application, Router } from 'express';
import { requireAdmin, requireAdministrativeCapability } from './middleware/require-admin';
import { createAdminOperationLimits } from './middleware/admin-operation-limits';
import { CountryController } from './controllers/CountryController';
import { OutletController } from './controllers/OutletController';
import { RssFeedController } from './controllers/RssFeedController';
import { createFeedRoutes, requireOnlineAi, retiredFeedWrite } from './routes/admin-feed.routes';
import { ArticleController } from './controllers/ArticleController';
import { BiasAnalysisController } from './controllers/BiasAnalysisController';
import { GetOutletByIdUseCase } from '../../application/useCases/GetOutletByIdUseCase';
import { AdminAiUsageController } from './controllers/AdminAiUsageController';
import { createAdminAiUsageRoutes } from './routes/admin-ai-usage.routes';
import { createAdminDashboardRoutes } from './routes/admin-dashboard.routes';

// Instanciar repositorios
import { PrismaCountryRepository } from '../repositories/PrismaCountryRepository';
import { PrismaOutletRepository } from '../repositories/PrismaOutletRepository';

// Instanciar Casos de Uso
import { ListCountriesUseCase } from '../../application/useCases/ListCountriesUseCase';
import { ListOutletsByCountryUseCase } from '../../application/useCases/ListOutletsByCountryUseCase';
import { CreateOutletUseCase } from '../../application/useCases/CreateOutletUseCase';
import { CalculateOutletBiasProfileUseCase } from '../../application/use-cases/bias-analysis/CalculateOutletBiasProfileUseCase';
import { PrismaArticleRepository } from '../database/PrismaArticleRepository';
import { prisma } from '../database/prismaClient';
import { aiObservabilityService } from '../observability';

export function setupRoutes(app: Application) {
  const apiRouter = Router();
  const limits = createAdminOperationLimits();

  // Dependencias
  const countryRepo = new PrismaCountryRepository();
  const outletRepo = new PrismaOutletRepository();
  const articleRepo = new PrismaArticleRepository(prisma);

  const listCountriesUC = new ListCountriesUseCase(countryRepo);
  const listOutletsByCountryUC = new ListOutletsByCountryUseCase(outletRepo, countryRepo, articleRepo);
  const createOutletUC = new CreateOutletUseCase(outletRepo, countryRepo);
  const getOutletByIdUC = new GetOutletByIdUseCase(outletRepo);
  const calculateOutletBiasProfileUC = new CalculateOutletBiasProfileUseCase(articleRepo, outletRepo);

  // Controladores
  const countryController = new CountryController(listCountriesUC, listOutletsByCountryUC);
  const outletController = new OutletController(getOutletByIdUC, createOutletUC, calculateOutletBiasProfileUC);
  const adminAiUsageController = new AdminAiUsageController(aiObservabilityService);

  // Rutas - Countries
  apiRouter.get('/countries', (req, res, next) => countryController.list(req, res, next));
  apiRouter.get('/countries/:code/outlets', (req, res, next) => countryController.listOutlets(req, res, next));

  // Rutas - Outlets
  apiRouter.get('/outlets/:id', (req, res, next) => outletController.getById(req, res, next));
  apiRouter.post('/outlets', auditAdminOperation, requireAdmin, requireAdministrativeCapability('mba.write'), limits.rate, retiredFeedWrite);
  apiRouter.get('/outlets/:outletId/bias-profile', (req, res, next) => outletController.getBiasProfile(req, res, next));
  apiRouter.get('/outlets/:outletId/feeds', RssFeedController.listFeeds);
  apiRouter.post('/outlets/:outletId/feeds', auditAdminOperation, requireAdmin, requireAdministrativeCapability('mba.write'), limits.rate, retiredFeedWrite);

  // Rutas - Feeds (Sincronización Manual, Lectura y Clasificación)
  apiRouter.get('/feeds/:feedId/articles', ArticleController.listByFeed);
  apiRouter.get('/feeds/:feedId/bias-summary', BiasAnalysisController.getFeedBiasSummary);
  apiRouter.post('/feeds/:feedId/sync', auditAdminOperation, requireAdmin, requireAdministrativeCapability('sources.sync'), limits.rate, retiredFeedWrite);
  apiRouter.post('/feeds/:feedId/classify-political', auditAdminOperation, requireAdmin, requireAdministrativeCapability('mba.ai.request'), requireOnlineAi, limits.rate, limits.heavy(RssFeedController.classifyFeed));
  apiRouter.post('/feeds/:feedId/analyze-bias', auditAdminOperation, requireAdmin, requireAdministrativeCapability('mba.ai.request'), requireOnlineAi, limits.rate, limits.heavy(BiasAnalysisController.analyzeFeed));

  // Rutas - Articles
  apiRouter.post('/articles/:articleId/classify-political', auditAdminOperation, requireAdmin, requireAdministrativeCapability('mba.ai.request'), requireOnlineAi, limits.rate, limits.heavy(ArticleController.classifyArticle));
  apiRouter.post('/articles/:articleId/analyze-bias', auditAdminOperation, requireAdmin, requireAdministrativeCapability('mba.ai.request'), requireOnlineAi, limits.rate, limits.heavy(BiasAnalysisController.analyzeArticle));
  apiRouter.get('/articles/:articleId/bias-analysis', BiasAnalysisController.getArticleBiasAnalysis);

  app.use('/api', apiRouter);
  app.use('/api/admin/ai-usage', createAdminAiUsageRoutes(adminAiUsageController));
  app.use('/api/admin', createAdminDashboardRoutes());
  app.use('/api/admin', createFeedRoutes(limits));
}
