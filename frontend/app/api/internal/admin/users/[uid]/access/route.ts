import { NextRequest } from 'next/server';
import { adminAccessProxy } from '@/lib/server/admin/access-proxy';
export const runtime='nodejs';
export async function GET(request:NextRequest,context:{params:Promise<{uid:string}>}){return adminAccessProxy(request,'access',(await context.params).uid);}
export async function PATCH(request:NextRequest,context:{params:Promise<{uid:string}>}){return adminAccessProxy(request,'access',(await context.params).uid);}
