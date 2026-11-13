import { NextRequest, NextResponse } from 'next/server';
import { ensureAiUsageAuth, toApiErrorResponse } from '@/lib/server/ai-usage-admin';

export async function GET(request: NextRequest) {
  try {
    await ensureAiUsageAuth(request);
    return NextResponse.json({ success: true, data: { admin: true } }, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}
