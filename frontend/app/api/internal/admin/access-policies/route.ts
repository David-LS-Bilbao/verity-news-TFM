import { NextRequest } from 'next/server';
import { adminRead } from '@/lib/server/admin/proxy';
export const runtime = 'nodejs';
export async function GET(request: NextRequest) { return adminRead(request, 'access-policies'); }
