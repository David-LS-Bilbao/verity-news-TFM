import { EnsureNewsFreshnessUseCase } from '../../application/use-cases/ensure-news-freshness.usecase';
import { NewsRefreshController } from '../http/controllers/news-refresh.controller';
import type { INewsAPIClient } from '../../domain/services/news-api-client.interface';
import { createSemanticRuntime } from '../rag/semantic-runtime.factory';
import { DeferredArticleEmbeddingClient } from '../rag/deferred-article-embedding.client';
import { DisabledJinaClient } from '../external/disabled-jina.client';
import { DisabledGeminiClient } from '../external/disabled-gemini.client';
import type { IGeminiClient } from '../../domain/services/gemini-client.interface';
import { readRuntimePolicy } from './runtime-policy';
import { resolve } from 'node:path';
/**
 * Dependency Injection Container
 * Wires up all dependencies following Clean Architecture principles
 */

import { PrismaClient } from '@prisma/client';
import { getPrismaClient } from '../persistence/prisma.client';
import { NewsAPIClient } from '../external/newsapi.client';
import { GoogleNewsRssClient } from '../external/google-news-rss.client';
import { DirectSpanishRssClient } from '../external/direct-spanish-rss.client';
import { GeminiClient } from '../external/gemini.client';
import { JinaReaderClient } from '../external/jina-reader.client';
import { MetadataExtractor } from '../external/metadata-extractor';
import { ArticleImageEnricher } from '../external/article-image-enricher';
import { PgVectorClient } from '../external/pgvector.client';
import { TokenTaximeter } from '../monitoring/token-taximeter';
import { PrismaNewsArticleRepository } from '../persistence/prisma-news-article.repository';
import { PrismaTopicRepository } from '../persistence/prisma-topic.repository';
import { IngestionTrackerRepository } from '../persistence/ingestion-tracker.repository';
import { IngestNewsUseCase } from '../../application/use-cases/ingest-news.usecase';
import { AnalyzeArticleUseCase } from '../../application/use-cases/analyze-article.usecase';
import { ChatArticleUseCase } from '../../application/use-cases/chat-article.usecase';
import { ChatGeneralUseCase } from '../../application/use-cases/chat-general.usecase';
import { SearchNewsUseCase } from '../../application/use-cases/search-news.usecase';
import { ToggleFavoriteUseCase } from '../../application/use-cases/toggle-favorite.usecase';
import { QuotaService } from '../../domain/services/quota.service';
import { LocalSourceDiscoveryService } from '../../application/services/local-source-discovery.service';
import { IngestController } from '../http/controllers/ingest.controller';
import { AnalyzeController } from '../http/controllers/analyze.controller';
import { NewsController } from '../http/controllers/news.controller';
import { ChatController } from '../http/controllers/chat.controller';
import { SearchController } from '../http/controllers/search.controller';
import { SourcesController } from '../http/controllers/sources.controller';
import { UserController } from '../http/controllers/user.controller';
import { EntitlementsController } from '../http/controllers/entitlements.controller';
import { TopicController } from '../http/controllers/topic.controller';
import { HealthController } from '../http/controllers/health.controller';
import { SubscriptionController } from '../http/controllers/subscription.controller';
import { QuotaResetJob } from '../jobs/quota-reset.job';
import { CleanupNewsJob } from '../jobs/cleanup-news.job';
import { AIObservabilityService } from '../observability/ai-observability.service';
import { PromptRegistryService } from '../observability/prompt-registry.service';
import { TokenAndCostService } from '../observability/token-and-cost.service';
import { AdminAiUsageController } from '../http/controllers/admin-ai-usage.controller';

export class DependencyContainer {
  private static instance: DependencyContainer;

  public readonly prisma: PrismaClient;
  public readonly vectorClient: PgVectorClient;
  public readonly geminiClient: IGeminiClient & Pick<GeminiClient, 'discoverLocalSources'>;
  public readonly aiObservabilityService: AIObservabilityService;
  public readonly promptRegistryService: PromptRegistryService;
  public readonly tokenAndCostService: TokenAndCostService;
  public readonly newsRepository: PrismaNewsArticleRepository;
  public readonly topicRepository: PrismaTopicRepository;
  public readonly ingestionTracker: IngestionTrackerRepository; // Sprint 35
  public readonly ingestNewsUseCase: IngestNewsUseCase; // Sprint 35: Exposed for auto-ingest middleware
  public readonly ingestController: IngestController;
  public readonly analyzeController: AnalyzeController;
  public readonly newsController: NewsController;
  public readonly newsRefreshController: NewsRefreshController;
  public readonly chatController: ChatController;
  public readonly searchController: SearchController;
  public readonly sourcesController: SourcesController;
  public readonly userController: UserController;
  public readonly entitlementsController: EntitlementsController;
  public readonly topicController: TopicController;
  public readonly healthController: HealthController;
  public readonly subscriptionController: SubscriptionController;
  public readonly adminAiUsageController: AdminAiUsageController;
  public readonly quotaResetJob: QuotaResetJob;
  public readonly cleanupNewsJob: CleanupNewsJob;

  private constructor() {
    const startupPolicy = readRuntimePolicy();
    // Use singleton Prisma instance
    this.prisma = getPrismaClient();
    this.aiObservabilityService = new AIObservabilityService(this.prisma);
    this.promptRegistryService = new PromptRegistryService(this.prisma);
    this.tokenAndCostService = new TokenAndCostService(this.prisma);

    if (startupPolicy.pricingBootstrapEnabled) void this.tokenAndCostService.ensureDefaultPricingCatalog().catch(() => {
      console.warn('Default AI pricing catalog initialization unavailable');
    });

    // Use Direct Spanish RSS as primary client (clean URLs, no Google obfuscation)
    // This allows MetadataExtractor to work properly with direct media links
    // Fallback options: 'google-news' or 'newsapi'
    const newsAPIClient =
      process.env.NEWS_CLIENT === 'newsapi'
        ? new NewsAPIClient()
        : process.env.NEWS_CLIENT === 'google-news'
        ? new GoogleNewsRssClient()
        : new DirectSpanishRssClient(); // Default: Direct Spanish RSS

    // Sprint 24: Dedicated Google News client for local city-based ingestion
    const googleNewsClient = new GoogleNewsRssClient();

    // BLOQUEANTE #2: TokenTaximeter ahora se inyecta (DI Pattern)
    const tokenTaximeter = new TokenTaximeter();
    this.geminiClient = startupPolicy.aiEnabled ? new GeminiClient(process.env.GEMINI_API_KEY || '', tokenTaximeter, {
      aiObservabilityService: this.aiObservabilityService,
      promptRegistryService: this.promptRegistryService,
      tokenAndCostService: this.tokenAndCostService,
      paidAiBudget: {
        dispatchVerityFlash: (input, request) => {
          let budget;
          try { budget = require(resolve(__dirname, '../../../../tools/ops/lifetime-ai-budget.cjs')); }
          catch { throw Object.assign(new Error('IA no disponible por presupuesto global'), { code: 'AI_BUDGET_UNAVAILABLE' }); }
          return budget.dispatchVerityFlash(input, request);
        },
      },
    }) : new DisabledGeminiClient();
    const jinaReaderClient = startupPolicy.aiEnabled ? new JinaReaderClient(process.env.JINA_API_KEY || '') : new DisabledJinaClient();
    const metadataExtractor = new MetadataExtractor();
    this.vectorClient = new PgVectorClient(this.prisma);
    this.newsRepository = new PrismaNewsArticleRepository(this.prisma);
    this.topicRepository = new PrismaTopicRepository(this.prisma);
    this.ingestionTracker = new IngestionTrackerRepository(this.prisma); // Sprint 35

    const semantic = createSemanticRuntime(this.prisma, startupPolicy.aiEnabled);

    // Domain Services
    const quotaService = new QuotaService();

    // Sprint 24: Local Source Discovery Service (AI-powered RSS discovery)
    const localSourceDiscoveryService = new LocalSourceDiscoveryService(
      this.prisma,
      this.geminiClient
    );

    // Application Layer
    this.ingestNewsUseCase = new IngestNewsUseCase(
      newsAPIClient,
      this.newsRepository,
      this.prisma,
      googleNewsClient, // Sprint 24: Google News RSS for local city-based ingestion
      localSourceDiscoveryService, // Sprint 24: AI-powered local source discovery
      new ArticleImageEnricher()
    );

    const analyzeArticleUseCase = new AnalyzeArticleUseCase(
      this.newsRepository,
      new DeferredArticleEmbeddingClient(this.geminiClient),
      jinaReaderClient,
      metadataExtractor,
      this.vectorClient,
      quotaService,
      startupPolicy.aiEnabled
    );

    const chatArticleUseCase = new ChatArticleUseCase(
      this.newsRepository,
      this.geminiClient,
      this.vectorClient, // Legacy retained for isolated regression only.
      semantic
    );

    const chatGeneralUseCase = new ChatGeneralUseCase(
      this.geminiClient // Sprint 27.4: Chat general usa conocimiento completo de Gemini (sin RAG)
    );

    const searchNewsUseCase = new SearchNewsUseCase(
      this.newsRepository,
      this.geminiClient,
      this.vectorClient,
      semantic
    );

    const toggleFavoriteUseCase = new ToggleFavoriteUseCase(this.newsRepository);

    // Presentation Layer
    this.ingestController = new IngestController(this.ingestNewsUseCase);
    // Reader refresh is direct RSS metadata only, independently of NEWS_CLIENT or AI settings.
    const directReaderRss = new DirectSpanishRssClient();
    const readerRss: INewsAPIClient = {
      async fetchTopHeadlines(params) {
        const result = await directReaderRss.fetchTopHeadlines(params);
        return { ...result, articles: result.articles.map(article => ({ ...article, content: null, description: null })) };
      },
      async fetchEverything(params) { return this.fetchTopHeadlines(params); },
    };
    const readerIngest = new IngestNewsUseCase(readerRss, this.newsRepository, this.prisma, undefined, undefined, new ArticleImageEnricher());
    this.newsRefreshController = new NewsRefreshController(new EnsureNewsFreshnessUseCase(
      process.env.VERITY_READER_RSS_ENABLED === 'false' ? null : category => readerIngest.execute({ category, pageSize: 100 })
    ));

    this.analyzeController = new AnalyzeController(analyzeArticleUseCase);
    this.newsController = new NewsController(
      this.newsRepository,
      toggleFavoriteUseCase
    );
    this.chatController = new ChatController(chatArticleUseCase, chatGeneralUseCase, quotaService);
    this.searchController = new SearchController(searchNewsUseCase, this.newsRepository);
    this.userController = new UserController(this.geminiClient);
    this.entitlementsController = new EntitlementsController();
    this.topicController = new TopicController(this.topicRepository);
    this.sourcesController = new SourcesController(this.geminiClient);
    this.healthController = new HealthController(this.prisma);
    this.subscriptionController = new SubscriptionController();
    this.adminAiUsageController = new AdminAiUsageController(this.aiObservabilityService);

    // Infrastructure Jobs (Sprint 14 - Paso 2: Automatización de Reset de Cuotas)
    this.quotaResetJob = new QuotaResetJob(this.prisma);

    // News Cleanup Job (Sprint 19.5 - Tarea 1: Limpieza Automática)
    this.cleanupNewsJob = new CleanupNewsJob(this.prisma);
  }

  static getInstance(): DependencyContainer {
    if (!DependencyContainer.instance) {
      DependencyContainer.instance = new DependencyContainer();
    }
    return DependencyContainer.instance;
  }

  async close(): Promise<void> {
    await this.prisma.$disconnect();
  }
}
