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

## Paquete de staging preparado, 7 de diciembre de 2026

`compose.staging.yml` define un proyecto Docker propio: API y web Verity, API MBA, dos PostgreSQL privados, volúmenes y redes separados. No publica las bases ni MBA; la UI y la API Verity solo escuchan en puertos **loopback del host**. El proxy HTTPS del VPS deberá apuntar expresamente a esos puertos, después de inventariar V1 y n8n. La interfaz MBA legada no se publica. No hay `build`, ingesta, seed, migración ni llamadas IA implícitas al arrancar los servicios normales.

Las tres imágenes de aplicación arrancan mediante `run-with-secrets.cjs`: admiten exclusivamente los modos de API/web/migración enumerados, cargan los secretos desde `/run/secrets`, rechazan valores privados inline y comprueban proyecto Firebase, destino de cada base y política de arranque. Verity arranca con jobs, bootstrap de vector/precios e IA apagados; MBA con bootstrap de precios y proveedor IA apagados. Se retiraron el endpoint de prueba que lanzaba errores Sentry y la página pública `/test-error`, marcada como solo para desarrollo. Ambos backends tienen ahora una sonda `/health/readiness` que consulta su base; esta sonda **no** demuestra que las migraciones o datos de negocio estén correctos.

El operador debe preparar **fuera del repositorio** seis archivos privados: `verity_db_password`, `mba_db_password`, `verity_db_url`, `mba_db_url`, `firebase_private_key` y `admin_api_secret`. Las URL de base deben apuntar respectivamente a `verity-db/verity_v2` con usuario `verity_v2` y a `mba-db/mba_v2` con usuario `mba_v2`; sus contraseñas deben coincidir con los archivos de PostgreSQL. La clave y el correo de la cuenta de servicio deben pertenecer a `verity-news-staging-768c7`. El secreto administrativo ha de ser el mismo para web y ambas API. Los archivos no deben ser enlaces simbólicos ni estar dentro del repositorio; en Linux, permiso solo del propietario. El proyecto de Compose se configura mediante las variables `VERITY_V2_*` de `compose.staging.yml`, sin versionar sus valores. Las cinco referencias de imagen deben incluir digest SHA-256 real. La web debe haberse **compilado** con los seis `NEXT_PUBLIC_FIREBASE_*`, `NEXT_PUBLIC_API_URL` y `NEXT_PUBLIC_MBA_API_URL` públicos del mismo staging; su `NEXT_PUBLIC_API_URL` debe coincidir con el valor runtime y el proxy.

Comprobaciones previas, sin arrancar servicios ni leer el contenido de los secretos:

```text
node deploy/v2/preflight.cjs plan
node deploy/v2/preflight.cjs check
docker compose --env-file <configuracion-privada> -f deploy/v2/compose.staging.yml --profile migrate config --quiet
```

`check` devuelve `ready_for_review`, **no una aprobación de despliegue**. Tras revisar destino, DNS/TLS, capacidad, coexistencia con V1/n8n y backup/restauración, el ensayo operativo seguirá este orden: comprobar identidad de imágenes y configuración pública congelada, crear bases privadas nuevas, ejecutar `verity-migrate` y `mba-migrate` separadamente con el perfil `migrate`, verificar el historial de Prisma, iniciar ambas API y la web, comprobar salud y recorridos por rol desde el dominio, y ensayar retorno. No ejecutar el perfil de migración sobre una base existente sin copia y destino comprobados. No reutilizar el archivo canónico del presupuesto ni claves de IA en este arranque: el techo de 4 € es acumulado para pruebas y V2, con 0,803659 € prudentes restantes según el registro anterior, pendiente de conciliación posterior.

Evidencia local de este paquete: `docker compose config --quiet` y el modelo resultante se comprobaron con referencias y rutas ficticias; las tres imágenes se construyeron; sin secretos se negaron a arrancar; la web con secreto ficticio montado sirvió `/`, `/medios` y `/login` en un contenedor sin red. Las pruebas de la envoltura, preflight y readiness MBA pasaron. **No** hay aún imágenes publicadas por digest, secretos/configuración de VPS, DB o migraciones de staging, proxy/TLS, restauración ni login desde el dominio. V1 y n8n siguen sin tocarse. El [plan de staging](../../docs/specs/verity-ecosystem/staging-deployment-plan.md) y el [contrato del presupuesto](../../docs/specs/verity-ecosystem/hito5-global-ai-budget.md) delimitan las puertas.
