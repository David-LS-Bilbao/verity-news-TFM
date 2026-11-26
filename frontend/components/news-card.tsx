'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Heart, ExternalLink } from 'lucide-react';
import { isSafeUrl } from '@/lib/news-utils';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { toggleFavorite } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import type { NewsArticle } from '@/lib/api';

interface NewsCardProps {
  article: NewsArticle;
  onFavoriteToggle?: (articleId: string, isFavorite: boolean) => void;
}

/**
 * Get bias level label and color based on score
 */
function getBiasInfo(score: number): { label: string; variant: 'default' | 'secondary' | 'destructive' | 'outline' } {
  if (score <= 0.2) return { label: 'Neutral', variant: 'default' };
  if (score <= 0.4) return { label: 'Ligero sesgo', variant: 'secondary' };
  if (score <= 0.6) return { label: 'Sesgo moderado', variant: 'outline' };
  if (score <= 0.8) return { label: 'Sesgo alto', variant: 'destructive' };
  return { label: 'Muy sesgado', variant: 'destructive' };
}

/**
 * Format date to relative time or date string
 */
function formatDate(dateString: string): string {
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));

  if (diffHours < 1) return 'Hace menos de 1 hora';
  if (diffHours < 24) return `Hace ${diffHours} horas`;
  if (diffHours < 48) return 'Ayer';

  return date.toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/**
 * Check if URL is a video (not an image)
 * Prevents Next.js Image Optimization warnings for video URLs
 */
function isVideoUrl(url: string): boolean {
  const videoPatterns = [
    'youtube.com/embed',
    'youtu.be/',
    '.mp4',
    '.webm',
    '.ogg',
    '.mov',
    'vimeo.com',
    'dailymotion.com',
  ];

  return videoPatterns.some(pattern => url.includes(pattern));
}

export function NewsCard({ article, onFavoriteToggle }: NewsCardProps) {
  const { user, getToken } = useAuth();
  const router = useRouter();
  const uid = user?.uid ?? null;
  const sourceUrl = !user && isSafeUrl(article.url) ? article.url : null;
  const readHref = sourceUrl ?? `/news/${article.id}`;
  const sourceLinkProps = sourceUrl ? {
    target: '_blank', rel: 'noopener noreferrer',
    title: `Leer en ${article.source} (se abre en otra pestaña)`, prefetch: false as const,
  } : {};

  const activeIdentity = useRef<{ uid: string | null; articleId: string } | null>(null);
  const [favoriteState, setFavoriteState] = useState<{
    uid: string;
    articleId: string;
    favorite: boolean;
    pending: boolean;
  } | null>(null);
  const ownFavoriteState = favoriteState?.uid === uid && favoriteState?.articleId === article.id
    ? favoriteState : null;
  // Discard optimistic state when the account or article changes, including a guest transition.
  if (favoriteState && !ownFavoriteState) setFavoriteState(null);
  const isFavorite = Boolean(uid && (ownFavoriteState?.favorite ?? article.isFavorite));
  const isTogglingFavorite = Boolean(ownFavoriteState?.pending);

  useEffect(() => {
    const identity = { uid, articleId: article.id };
    activeIdentity.current = identity;
    return () => { activeIdentity.current = null; };
  }, [uid, article.id]);

  const isAnalyzed = article.analyzedAt !== null;
  // Per-user: user has this in favorites = already analyzed/viewed by them
  const userHasAnalyzed = article.isFavorite && isAnalyzed;
  const biasInfo = article.biasScore !== null ? getBiasInfo(article.biasScore) : null;

  // PRIVACY: Check if analysis exists globally (cached) but user hasn't favorited yet
  const hasGlobalCache = article.hasAnalysis === true && !article.isFavorite;

  /**
   * Navigate to article detail page with auto-analyze flag.
   * The detail page will auto-trigger analysis when ?analyze=true is present.
   */
  const handleAnalyze = () => {
    if (!user) { router.push('/login'); return; }
    console.log(`[news-card] 🔵 handleAnalyze clicked for article: ${article.id.substring(0, 8)}...`);
    console.log(`[news-card]    isAnalyzed: ${isAnalyzed}, isFavorite: ${article.isFavorite}`);
    console.log(`[news-card]    Navigating to: /news/${article.id}?analyze=true`);
    router.push(`/news/${article.id}?analyze=true`);
  };

  const handleToggleFavorite = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!user) {
      router.push('/login');
      return;
    }

    const identity = activeIdentity.current;
    if (!identity || identity.uid !== uid || identity.articleId !== article.id || !uid || isTogglingFavorite) return;
    const current = () => activeIdentity.current === identity;
    const previousState = isFavorite;
    const snapshot = { uid, articleId: article.id };
    setFavoriteState({ ...snapshot, favorite: previousState, pending: true });

    try {
      const token = await getToken();
      if (!current() || !token) return;

      setFavoriteState({ ...snapshot, favorite: !previousState, pending: true });
      const response = await toggleFavorite(article.id, token);
      if (!current()) return;
      setFavoriteState({ ...snapshot, favorite: response.data.isFavorite, pending: false });
      onFavoriteToggle?.(article.id, response.data.isFavorite);
    } catch (error) {
      if (!current()) return;
      setFavoriteState({ ...snapshot, favorite: previousState, pending: false });
      console.error('Failed to toggle favorite:', error);
    } finally {
      if (current()) setFavoriteState(state => state?.uid === uid && state.articleId === article.id
        ? { ...state, pending: false } : state);
    }
  };

  return (
    <Card className="overflow-hidden hover:shadow-lg transition-shadow group relative">
      {/* Favorite Button - Positioned in top-right */}
      <Button
        variant="ghost"
        size="icon"
        className="absolute top-2 right-2 z-10 bg-white/90 hover:bg-white dark:bg-black/90 dark:hover:bg-black shadow-sm"
        onClick={handleToggleFavorite}
        disabled={isTogglingFavorite}
        aria-label={!user ? 'Inicia sesión para guardar favoritos' : isFavorite ? 'Quitar de favoritos' : 'Marcar como favorito'}
        title={!user ? 'Inicia sesión para guardar favoritos' : isFavorite ? 'Quitar de favoritos' : 'Marcar como favorito'}
      >
        <Heart
          className={`h-5 w-5 transition-colors ${
            user && isFavorite
              ? 'fill-red-500 text-red-500'
              : 'fill-none text-gray-600 dark:text-gray-300'
          }`}
        />
      </Button>

      {/* Clickable Image (skip videos to prevent Next.js optimization warnings) */}
      {article.urlToImage && !isVideoUrl(article.urlToImage) && (
        <Link href={readHref} {...sourceLinkProps} className="block relative h-48 w-full overflow-hidden">
          <Image
            src={article.urlToImage}
            alt={article.title}
            fill
            className="object-cover transition-transform group-hover:scale-105"
            sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
            onError={(e) => {
              (e.target as HTMLImageElement).style.display = 'none';
            }}
          />
        </Link>
      )}

      <CardHeader>
        <div className="flex items-center gap-2 text-sm text-muted-foreground mb-2">
          <span className="font-medium">{article.source}</span>
          <span>•</span>
          <span>{formatDate(article.publishedAt)}</span>
        </div>
        <Link href={readHref} {...sourceLinkProps} className="hover:underline">
          <CardTitle className="line-clamp-2 text-lg">{article.title}</CardTitle>
        </Link>
        {article.description && (
          <CardDescription className="line-clamp-2">
            {article.description}
          </CardDescription>
        )}
      </CardHeader>

      {/* =========================================================================
          SPRINT 18.3: UX IMPROVEMENT - Hide Analysis Preview in Card
          =========================================================================
          PROBLEMA: Showing analysis directly in cards eliminates perceived AI value
          and creates "instant gratification" that reduces engagement with detail page.

          SOLUCIÓN: Hide analysis in card view. Show only action buttons.
          Users must click to reveal analysis, triggering artificial delay in detail page.

          BENEFICIO: Maintains perception of AI processing value, creates anticipation,
          and ensures consistent UX whether analysis is cached or fresh.
          ========================================================================= */}
      <CardContent className="space-y-4">
        {!user && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
            {sourceUrl && <Link href={sourceUrl} {...sourceLinkProps} className="inline-flex items-center gap-1 font-medium underline">
              Leer en el medio <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </Link>}
            <Link href="/login" className="font-medium text-blue-700 underline dark:text-blue-300">Analizar con IA</Link>
          </div>
        )}
      </CardContent>

      {/* CardFooter eliminado para una tarjeta más limpia */}
    </Card>
  );
}
