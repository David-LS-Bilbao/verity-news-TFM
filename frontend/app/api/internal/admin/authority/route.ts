import { NextRequest } from 'next/server';
import { adminAccessProxy } from '@/lib/server/admin/access-proxy';
export const runtime='nodejs';
export function GET(request:NextRequest){return adminAccessProxy(request,'authority');}
