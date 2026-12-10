/**
 * ArticleMapper (Infrastructure Layer)
 *
 * Mapeo bidireccional type-safe entre Prisma Article y NewsArticle domain entity.
 * Extraído de PrismaNewsArticleRepository para cumplir SRP.
 */

import type { Article as PrismaArticle, Prisma } from '@prisma/client';
import { NewsArticle, type NewsArticleProps } from '../../domain/entities/news-article.entity';
import { isAllowedFeedCategory } from '../../domain/services/feed-category-policy';

export class ArticleMapper {
  /**
   * Prisma Article → NewsArticle domain entity
   */
  toDomain(prismaArticle: PrismaArticle): NewsArticle {
    const props: NewsArticleProps = {
      id: prismaArticle.id,
      title: prismaArticle.title,
      description: prismaArticle.description,
      content: prismaArticle.content,
      url: prismaArticle.url,
      urlToImage: prismaArticle.urlToImage,
      source: prismaArticle.source,
      author: prismaArticle.author,
      publishedAt: prismaArticle.publishedAt,
      category: prismaArticle.category,
      topicId: prismaArticle.topicId, // Sprint 23: Topic relation
      language: prismaArticle.language,
      // embedding: Managed separately via PgVectorClient raw SQL (Unsupported type)
      embedding: null,
      summary: prismaArticle.summary,
      biasScore: prismaArticle.biasScore,
      analysis: prismaArticle.analysis,
      analyzedAt: prismaArticle.analyzedAt,
      internalReasoning: prismaArticle.internalReasoning,
      accessStatus:
        (prismaArticle as PrismaArticle & { accessStatus?: NewsArticleProps['accessStatus'] })
          .accessStatus ?? 'UNKNOWN',
      accessReason:
        (prismaArticle as PrismaArticle & { accessReason?: string | null }).accessReason ?? null,
      analysisBlocked:
        (prismaArticle as PrismaArticle & { analysisBlocked?: boolean }).analysisBlocked ?? false,
      isFavorite: prismaArticle.isFavorite ?? false,
      fetchedAt: prismaArticle.fetchedAt,
      updatedAt: prismaArticle.updatedAt,
    };

    return NewsArticle.reconstitute(props);
  }

  /**
   * NewsArticle domain entity → Prisma upsert data
   * Usa getters de la entidad (no toJSON) para incluir internalReasoning en persistencia.
   * 
   * ESTRATEGIA DE UPDATE (Sprint 16 - Fix Duplicados):
   * - Actualiza SOLO metadata que puede cambiar (category, urlToImage, description)
   * - Preserva análisis IA existente (summary, biasScore, analysis, analyzedAt)
   * - Esto evita re-analizar artículos que solo están en otra categoría
   */
  toUpsertData(article: NewsArticle): {
    where: Prisma.ArticleWhereUniqueInput;
    update: Prisma.ArticleUpdateInput;
    create: Prisma.ArticleCreateInput;
  } {
    const storedCategory = isAllowedFeedCategory(article.category, article.url) ? article.category : 'internacional';
    const category = storedCategory?.trim().toLowerCase();
    const membership = category ? {
      categoryMemberships: { createMany: { data: [{ category }], skipDuplicates: true } },
    } : {};
    return {
      where: { url: article.url },
      update: {
        // Actualizar metadata que puede cambiar con el tiempo
        title: article.title,
        source: article.source,
        description: article.description,
        content: article.content,
        urlToImage: article.urlToImage,
        author: article.author,
        category: storedCategory, // Explicit international sections cannot acquire a national membership.
        ...membership,
        // embedding: Managed separately via PgVectorClient raw SQL (Unsupported type)
        summary: article.summary,
        biasScore: article.biasScore,
        analysis: article.analysis,
        analyzedAt: article.analyzedAt,
        internalReasoning: article.internalReasoning,
        accessStatus: article.accessStatus,
        accessReason: article.accessReason,
        analysisBlocked: article.analysisBlocked,
        isFavorite: article.isFavorite,

        // Sprint 23: Update topic relation if provided
        ...(article.topicId ? { topic: { connect: { id: article.topicId } } } : {}),

        updatedAt: new Date(),
      },
      create: {
        id: article.id,
        title: article.title,
        description: article.description,
        content: article.content,
        url: article.url,
        urlToImage: article.urlToImage,
        source: article.source,
        author: article.author,
        publishedAt: article.publishedAt,
        category: storedCategory,
        ...membership,
        language: article.language,
        // embedding: Managed separately via PgVectorClient raw SQL (Unsupported type)
        summary: article.summary,
        biasScore: article.biasScore,
        analysis: article.analysis,
        analyzedAt: article.analyzedAt,
        internalReasoning: article.internalReasoning,
        accessStatus: article.accessStatus,
        accessReason: article.accessReason,
        analysisBlocked: article.analysisBlocked,
        isFavorite: article.isFavorite,
        fetchedAt: article.fetchedAt,
        updatedAt: new Date(),

        // Sprint 23: Connect to topic if provided
        ...(article.topicId ? { topic: { connect: { id: article.topicId } } } : {}),
      },
    };
  }
}
