import { Suspense } from 'react';
import { MediaAtlasReader } from '@/components/media-atlas/media-atlas-reader';
export default async function MediaDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Suspense fallback={<p role="status">Cargando medio…</p>}><MediaAtlasReader outletId={id} /></Suspense>;
}
