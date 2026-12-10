# Frontend de Verity V2 local

Para el entorno integrado habitual usa [el perfil persistente](../docs/specs/v2-local-validation/local-persistence.md) desde la raíz; sirve la aplicación en `http://127.0.0.1:3164` con Firebase de staging, APIs y datos conservados. No lanzar otro Next ni compartir su build mientras el perfil esté activo.

Firebase requiere siempre las seis variables públicas `NEXT_PUBLIC_FIREBASE_*` de [la guía](../docs/specs/v2-local-validation/firebase-local-auth.md); no hay respaldo al proyecto de V1. El lanzador integrado inyecta la configuración pública contrastada del mismo staging. Para desarrollo independiente preparar esos valores explícitamente y reconstruir al cambiar el entorno; nunca incluir claves privadas Admin en el frontend. Google necesita proveedor activo y dominio autorizado. Verificación, recuperación y permisos tienen evidencias y límites en esa guía.

## Referencia Next.js

This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
