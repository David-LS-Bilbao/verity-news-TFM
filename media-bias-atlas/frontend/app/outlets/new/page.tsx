import { notFound } from 'next/navigation';

// Mantenimiento disponible exclusivamente por API administrativa autorizada.
export default function NewOutletPage() {
  notFound();
}
