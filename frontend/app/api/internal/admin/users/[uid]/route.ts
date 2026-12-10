import { NextRequest } from 'next/server';
import { adminRead } from '@/lib/server/admin/proxy';
export const runtime = 'nodejs';
export async function GET(request: NextRequest, context: { params: Promise<{ uid: string }> }) { const { uid } = await context.params; return adminRead(request, 'users', uid); }
