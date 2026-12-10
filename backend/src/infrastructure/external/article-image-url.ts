import { isIP } from 'node:net';

export function normalizeArticleImageUrl(value: string, articleUrl: string): string | null {
  try {
    if (!value.trim() || value.length > 2048) return null;
    const url = new URL(value.trim(), articleUrl);
    const videoHost = /(?:^|\.)(?:youtube\.com|youtu\.be|vimeo\.com|dailymotion\.com)$/i.test(url.hostname);
    const localHost = !url.hostname.includes('.') || /(?:^|\.)(?:localhost|local|internal)$/i.test(url.hostname) || isIP(url.hostname.replace(/^\[|\]$/g, '')) !== 0;
    if (url.protocol !== 'https:' || url.username || url.password || localHost || videoHost || /\.(?:mp4|webm|mov|ogg)$/i.test(url.pathname)) return null;
    return url.href;
  } catch { return null; }
}
