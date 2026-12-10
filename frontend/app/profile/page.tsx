'use client';

import { useAdminAccess } from '@/hooks/useAdminAccess';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useProfileAuth } from '@/hooks/useProfileAuth';
import { useProfile } from '@/hooks/useProfile';
import { useProfileFormStore } from '@/stores/profile-form.store';
import { ArrowLeft, Loader2, Save } from 'lucide-react';

import {
  ProfileHeader,
  UsageStatsCard,
  AccountLevelCard,
  CategoryPreferences,
} from '@/components/profile';
import { PricingModal } from '@/components/subscription/pricing-modal';
import { SourceSyncCard } from '@/components/profile/source-sync-card';

const AVAILABLE_CATEGORIES = [
  'Política',
  'Economía',
  'Tecnología',
  'Deportes',
  'Cultura',
  'Ciencia',
  'Mundo',
];

export default function ProfilePage() {
  const { user, authLoading, getToken } = useProfileAuth();
  const { isAdmin } = useAdminAccess();
  const router = useRouter();
  const { profile, loading, saving, save, error, reload } = useProfile(user, authLoading, getToken);
  const [isPricingOpen, setIsPricingOpen] = useState(false);

  // Zustand Store - Gestión global de estado del formulario
  const {
    name,
    location, // Sprint 20: Geolocalización
    selectedCategories,
    setName,
    setLocation, // Sprint 20: Setter para location
    toggleCategory,
    setInitialState,
    getSavePayload,
  } = useProfileFormStore();

  // Sincronizar store con datos del backend cuando el perfil carga
  useEffect(() => {
    if (profile) {
      setInitialState({
        name: profile.name,
        location: profile.location, // Sprint 20: Sincronizar location
        preferences: profile.preferences,
      });
    }
  }, [profile, setInitialState]);

  const handleSave = async () => {
    const payload = getSavePayload();
    await save({
      ...payload,
      preferences: {
        ...profile?.preferences,
        ...payload.preferences,
      },
    });
  };

  const handleOpenAiObserver = () => {
    router.push('/admin/ai-usage');
  };

  // Loading state
  if (authLoading || loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-zinc-50 dark:bg-zinc-950">
        <div className="text-center">
          <Loader2 className="h-16 w-16 animate-spin text-blue-600 mx-auto mb-4" />
          <p className="text-xl font-semibold text-zinc-900 dark:text-white">Cargando perfil...</p>
        </div>
      </div>
    );
  }

  if (!user) return null;
  if (error || !profile) {
    return (
      <main className="min-h-screen flex items-center justify-center p-6">
        <section role="alert" className="max-w-md space-y-4 text-center">
          <h1 className="text-xl font-semibold">No se pudo cargar el perfil</h1>
          <p>Tu sesión sigue abierta. Puedes volver a intentarlo.</p>
          <Button onClick={() => { void reload(); }}>Reintentar</Button>
          <Button variant="outline" onClick={() => router.push('/')}>Volver al inicio</Button>
        </section>
      </main>
    );
  }

  return (
    <div className="flex h-screen bg-zinc-50 dark:bg-zinc-950">
      
      <main className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <header className="sticky top-0 z-30 border-b border-zinc-200 bg-white/80 backdrop-blur-sm dark:border-zinc-800 dark:bg-zinc-900/80">
          <div className="px-4 sm:px-6 py-4">
            <div className="flex items-center gap-4">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => router.push('/')}
                className="shrink-0"
              >
                <ArrowLeft className="h-5 w-5" />
              </Button>
              <div className="flex-1">
                <h1 className="text-2xl font-bold text-zinc-900 dark:text-white">
                  Mi Perfil
                </h1>
                <p className="text-sm text-muted-foreground">
                  Gestiona tu cuenta y preferencias
                </p>
              </div>
              <Button
                onClick={handleSave}
                disabled={saving}
                className="gap-2"
              >
                {saving ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Guardando...
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4" />
                    Guardar Cambios
                  </>
                )}
              </Button>
            </div>
          </div>
        </header>

        {/* Content */}
        <div className="flex-1 overflow-y-auto">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
            <Card className="mb-6">
              <CardContent className="pt-6">
                <ProfileHeader
                  name={name}
                  email={profile.email}
                  location={location} // Sprint 20: Geolocalización
                  photoURL={user.photoURL}
                  displayName={user.displayName}
                  emailVerified={user.emailVerified}
                  plan={profile.plan}
                  onManagePlan={() => setIsPricingOpen(true)}
                  onNameChange={setName}
                  onLocationChange={setLocation} // Sprint 20: Handler para location
                />
              </CardContent>
            </Card>

            <div className="grid md:grid-cols-2 gap-6 mb-6">
              <UsageStatsCard
                articlesAnalyzed={profile.usageStats.articlesAnalyzed}
                searchesPerformed={profile.usageStats.searchesPerformed}
                chatMessages={profile.usageStats.chatMessages}
                favorites={profile.counts.favorites}
              />

              <AccountLevelCard
                articlesAnalyzed={profile.usageStats.articlesAnalyzed}
                plan={profile.plan}
                createdAt={profile.createdAt}
                userId={profile.id}
                onOpenAiObserver={isAdmin ? handleOpenAiObserver : undefined}
              />
            </div>

            {isAdmin && <SourceSyncCard />}

            <CategoryPreferences
              availableCategories={AVAILABLE_CATEGORIES}
              selectedCategories={selectedCategories}
              onToggle={toggleCategory}
            />
          </div>
        </div>

        <PricingModal
          isOpen={isPricingOpen}
          onOpenChange={setIsPricingOpen}
          currentPlan={profile.plan}
          onPlanUpdated={() => {
            if (typeof router.refresh === 'function') {
              router.refresh();
            }
            if (typeof window !== 'undefined') {
              window.location.reload();
            }
          }}
        />
      </main>
    </div>
  );
}
