import { NextRequest } from 'next/server';
import { adminAccessProxy } from '@/lib/server/admin/access-proxy';
export const runtime='nodejs';
export async function POST(request:NextRequest,context:{params:Promise<{uid:string}>}){return adminAccessProxy(request,'revoke-sessions',(await context.params).uid);}
