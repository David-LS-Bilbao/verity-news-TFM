import { NextRequest, NextResponse } from 'next/server';
import {
  ensureAiUsageAuth,
  getMergedPrompts,
  toApiErrorResponse,
} from '@/lib/server/ai-usage-admin';

export async function GET(request: NextRequest) {
  try {
    const authorization = await ensureAiUsageAuth(request);
    const data = await getMergedPrompts(request.nextUrl.searchParams, authorization);

    return NextResponse.json({
      success: true,
      ...data,
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}
