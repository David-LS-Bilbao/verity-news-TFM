/**
 * AdSense Script Loader - Global Script Injection
 *
 * Carga el script de Google AdSense de forma condicional:
 * - NO carga si AdSense está deshabilitado en variables de entorno
 * - NO carga si el usuario tiene plan PREMIUM
 * - Solo carga para usuarios FREE o no autenticados
 *
 * Este componente debe incluirse una sola vez en el layout principal.
 *
 * @module components/ads/adsense-script
 */

'use client';

import Script from 'next/script';
import { useAuth } from '@/context/AuthContext';
import { useProfile } from '@/hooks/useProfile';

/**
 * AdSense Script Loader Component
 *
 * Características:
 * - Carga el script de AdSense solo cuando es necesario
 * - Respeta el flag NEXT_PUBLIC_ENABLE_ADSENSE
 * - No carga para usuarios PREMIUM
 * - Usa next/script con strategy="afterInteractive" para optimizar el rendimiento
 *
 * @returns Script de AdSense o null si no debe cargarse
 */
export function AdSenseScript() {
  // Variables de entorno
  const adsenseEnabled = process.env.NEXT_PUBLIC_ENABLE_ADSENSE === 'true';
  const clientId = process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID;

  // Estado de autenticación
  const { user, loading: authLoading, getToken } = useAuth();

  // Estado del perfil (solo se carga si hay usuario autenticado)
  const { profile, loading: profileLoading } = useProfile(user, authLoading, getToken);

  // Eligibility is derived from the current session, never retained from a previous plan.
  const shouldLoadScript = adsenseEnabled && Boolean(clientId) &&
    clientId !== 'ca-pub-xxxxxxxxxxxxxxxx' && !authLoading &&
    (!user || (!profileLoading && Boolean(profile) && profile?.plan !== 'PREMIUM'));

  // No renderizar nada si no se debe cargar el script
  if (!shouldLoadScript) {
    return null;
  }

  const scriptSrc = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${clientId}`;

  console.log('📢 AdSense: Cargando script:', scriptSrc);

  return (
    <Script
      id="google-adsense"
      src={scriptSrc}
      crossOrigin="anonymous"
      strategy="afterInteractive"
      onLoad={() => {
        console.log('✅ AdSense: Script cargado correctamente');
      }}
      onError={(e) => {
        console.error('❌ AdSense: Error al cargar script:', e);
      }}
    />
  );
}
