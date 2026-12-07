# Imágenes locales de Verity V2

Las cuatro recetas se construyen desde la raíz del repositorio. Fijan la imagen base `node:24.11.0-bookworm-slim` por digest y usan npm 11.6.1, igual que CI. Cada contexto está acotado por su propio `.dockerignore`; los archivos `.env*`, dependencias y salidas locales no entran en la compilación. Los backends no migran bases ni inicializan el presupuesto al arrancar.

| Receta | Servicio | Puerto interno |
| --- | --- | ---: |
| `Dockerfile.verity-backend` | API Verity | 3000 por defecto; fijar `PORT` en la entrega |
| `Dockerfile.mba-backend` | API MBA | 3002 por defecto; fijar `PORT` en la entrega |
| `Dockerfile.verity-frontend` | Interfaz principal | 3001 |
| `Dockerfile.mba-frontend` | Interfaz MBA legada, publicación opcional | 3004 |

Los dos frontends separan la compilación de la ejecución. Verity genera salida `standalone` y arranca con `node server.js`, sin instalar todo el árbol npm en la imagen final; MBA conserva `next start`. En Verity se exigen ocho argumentos **públicos** de build: los seis `NEXT_PUBLIC_FIREBASE_*` del cliente, `NEXT_PUBLIC_API_URL` y `NEXT_PUBLIC_MBA_API_URL`. En MBA se exige `NEXT_PUBLIC_API_BASE_URL`. Next congela esos valores en los archivos compilados; no pasar claves privadas como argumentos ni reutilizar una imagen de prueba con direcciones ficticias en staging. Las variables privadas, como `DATABASE_URL`, credenciales Firebase Admin y `ADMIN_API_SECRET`, se suministran solo al proceso en ejecución mediante el mecanismo de secretos del destino.

## Evidencia local, 1 de diciembre de 2026

- Las cuatro imágenes se construyeron con la base fijada. Las dos interfaces instalaron sus dependencias en Linux desde los lockfiles y completaron `next build`.
- En contenedores sin red externa, Verity sirvió `/`, `/medios` y `/login` con HTTP 200; la interfaz MBA sirvió `/` con HTTP 200. Las URL y el cliente Firebase de esas imágenes eran valores ficticios: esto acredita arranque y rutas iniciales, no login, API ni experiencia completa.
- Las imágenes backend de presupuesto se probaron previamente con un registro **ficticio** compartido: ambas leyeron 803.659 microEUR disponibles. Tres reservas sucesivas de 200.000, 250.000 y 250.000 microEUR dejaron 103.659; una cuarta fue rechazada antes del callback. Sin registro, ambas devolvieron `AI_BUDGET_UNAVAILABLE`. Los probes no tenían red ni claves y el registro canónico nunca se montó.
- Las instalaciones de producción informaron cero avisos críticos. El frontend Verity conserva un aviso **alto** transitivo en gRPC, registrado como TD-DEP-001. Los demás avisos informados fueron moderados o bajos; el recuento debe repetirse sobre el SHA final. Una imagen compilada no equivale a aprobación de seguridad.

## Exclusión comprobada en la imagen Verity, 7 de diciembre de 2026

El lockfile de Verity frontend sigue incluyendo `@grpc/grpc-js` por Firestore y `npm audit --omit=dev` sigue siendo una señal de deuda. La nueva imagen de ejecución se genera a partir del trazado `standalone` de Next: la búsqueda de rutas `@grpc/grpc-js` y Firestore, y de referencias JavaScript a `@grpc/grpc-js`, no encontró esos módulos en el artefacto. También se excluyen los directorios de `websocket-driver` y DOMPurify; este último se integra en el código de cliente y se actualizó a 3.5.1. El lock actualiza `websocket-driver` a 0.8.3 y su dependencia `websocket-extensions` a 0.3.0. La auditoría de producción del lock pasó de 1 crítico/2 altos a 0 críticos/1 alto (gRPC), sin afirmar que el resto de avisos haya desaparecido.

La imagen reconstruida pasó de 2.181.339.250 a 548.948.179 bytes en el ensayo local. Arranca como usuario `node` y, sin red externa, sirvió `/`, `/medios`, `/login` y un archivo JavaScript estático con HTTP 200. Las 477 pruebas de interfaz pasaron con el lock corregido. La imagen Docker se construyó con parámetros públicos **ficticios**. Por separado, el ejecutor local compiló la misma salida `standalone` con Firebase staging real, copió los mismos archivos estáticos y superó formulario, contraseña incorrecta, login, persistencia, redirección y logout; la identidad temporal se eliminó. No se ha probado aún el login dentro de un contenedor ni desde un dominio desplegado. TD-DEP-001 conserva la revisión del artefacto final antes de cerrar candidata.

`compose.budget-smoke.yml` solo comprueba la lectura de un registro ficticio montado en `/root/.codex/project-state/verity-news`. Requiere `VERITY_BUDGET_PROBE_DIR` apuntando a un directorio temporal con `test-budget-2026-11-13-eur4.json` y su marcador `.initialized`. Nunca usar el directorio real de `~/.codex/project-state/verity-news` en el ensayo. La evidencia de procesos, reinicio, saldo agotado y traslado ficticio se ejecuta con `node --test tools/ops/budget-package.test.cjs tools/ops/lifetime-ai-budget.test.cjs`.

Estas imágenes son material local de V2-05/QA-03-entrega. Antes de staging faltan Compose propio, configuración real y secretos fuera de Git, migraciones separadas, control de jobs al arrancar, salud/DB, proxy/TLS y backup/restauración. El [plan de staging](../../docs/specs/verity-ecosystem/staging-deployment-plan.md) y el [contrato del presupuesto](../../docs/specs/verity-ecosystem/hito5-global-ai-budget.md) describen las puertas. No se ha desplegado V2 ni se ha sustituido V1.
