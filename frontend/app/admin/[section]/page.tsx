import { notFound } from 'next/navigation';
import { AdminSection } from '@/components/admin/admin-section';
import { isAdminSection } from '@/components/admin/admin-sections';

export default async function AdministrationSectionPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  if (!isAdminSection(section)) notFound();
  return <AdminSection section={section} />;
}
