import Link from 'next/link';

export function GuestAccessPrompt({ reason = 'Guarda favoritos y utiliza las funciones de IA con tu cuenta gratuita.' }: { reason?: string }) {
  return (
    <section className="mx-auto max-w-2xl rounded-xl border border-blue-200 bg-blue-50 p-6 dark:border-blue-900 dark:bg-blue-950" aria-label="Acceso con cuenta">
      <h2 className="text-xl font-semibold">Inicia sesión para continuar</h2>
      <p className="mt-2 text-sm">{reason}</p>
      <p className="mt-2 text-sm">Puedes seguir consultando noticias y explorando medios sin registrarte.</p>
      <div className="mt-4 flex flex-wrap gap-4 text-sm">
        <Link href="/login" className="rounded-lg bg-blue-700 px-4 py-2 font-medium text-white">Iniciar sesión o registrarse</Link>
        <Link href="/" className="px-2 py-2 underline">Seguir leyendo noticias</Link>
      </div>
    </section>
  );
}
