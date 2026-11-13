import { Suspense } from 'react';
import { MediaAtlasReader } from '@/components/media-atlas/media-atlas-reader';
export default function MediaPage() {
  return <Suspense fallback={<p role="status">Cargando medios…</p>}><MediaAtlasReader /></Suspense>;
}
