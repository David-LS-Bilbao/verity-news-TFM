import type { NextRequest } from 'next/server';
import { feedProxy } from '@/lib/server/admin/feed-proxy';

export const runtime = 'nodejs';
type Context = { params: Promise<{ domain: string }> };
async function handle(request: NextRequest, context: Context) {
  return feedProxy(request, (await context.params).domain);
}
export { handle as GET, handle as POST };
