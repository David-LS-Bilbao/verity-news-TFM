import { NextResponse } from 'next/server';
import { MediaAtlasReadError, readMediaAtlas } from '@/lib/server/media-atlas-reader';

export const dynamic = 'force-dynamic';
export async function GET(request: Request, context: { params: Promise<{ segments: string[] }> }) {
  try {
    const { segments } = await context.params;
    return NextResponse.json(await readMediaAtlas(request, segments), { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const status = error instanceof MediaAtlasReadError ? error.status : 503;
    return NextResponse.json({ error: status === 404 ? 'Recurso no encontrado.' : 'Media Bias Atlas no está disponible temporalmente.' }, { status, headers: { 'Cache-Control': 'no-store' } });
  }
}
function methodNotAllowed() { return NextResponse.json({ error: 'Solo lectura.' }, { status: 405, headers: { Allow: 'GET', 'Cache-Control': 'no-store' } }); }
export const POST = methodNotAllowed;
export const PUT = methodNotAllowed;
export const PATCH = methodNotAllowed;
export const DELETE = methodNotAllowed;
