# Plan de despliegue de staging en VPS

Fecha: 2026-11-13; actualizado el 7 de diciembre de 2026. Estado: paquete local de staging preparado y probado estructuralmente, sin despliegue. El usuario confirma VPS IONOS con Ubuntu 24.04, 6 CPU, 8 GB de RAM, 240 GB y n8n existente. Dominio de staging y mecanismo de acceso todavía pendientes; estos datos proceden del usuario, sin inspección remota.

## Dependencia del cierre local y versión actual

David confirma que la versión anterior de Verity ya sirve https://verity.davlos.es/login en este VPS. El orden vigente es el [roadmap v2.0](roadmap-v2.0.md): revisión/correcciones/integración/UAT en local antes de ensayo o sustitución. Inventariar V1 y preservar datos, identidad Firebase productiva y recuperación; no asumir que main sea su imagen exacta. El proyecto Firebase de staging no sustituye al productivo. La web actual continúa durante el trabajo local; este documento solo prepara la entrega posterior.

## Destino confirmado y convivencia con n8n

Mantener un proyecto Compose, redes, volúmenes y nombres de servicio exclusivos de Verity staging. Antes de instalar o publicar, inventariar el proxy/TLS y los puertos ya usados por n8n; no reemplazar sus contenedores, certificados, reglas de red o archivos de configuración por inferencia. El dominio de staging debe tener enrutamiento propio. La RAM/CPU indicadas son inventario, no una prueba de capacidad: medir consumo y construir imágenes de forma secuencial o fuera del VPS si compiten con n8n.

El acceso al servidor, su arquitectura efectiva, espacio libre, estado de Docker/proxy y backups siguen sin verificar. No se ha conectado ni modificado el VPS. El login email/contraseña con Firebase real ya se ha comprobado localmente según [firebase-browser-validation.md](firebase-browser-validation.md); debe repetirse desde el dominio desplegado.

## Topología que se preparará

La experiencia principal es frontend Verity con `/medios`; requiere backend Verity y backend MBA, cada uno con su propia base y migraciones. El frontend MBA legado es un cuarto módulo que debe conservar build y pruebas, pero su publicación será opcional: D1 no obliga a exponer una segunda interfaz. Véanse [ADR-003](../../adrs/ADR-003-mba-reader-navigation.md) y [spec.md](spec.md).

| Servicio | Alcance de staging |
| --- | --- |
| Frontend Verity | Única entrada web principal y proxy servidor para MBA/AI Observer. |
| Backend Verity | API de noticias, sesión y administración; PostgreSQL con pgvector. |
| Backend MBA | Catálogo y perfiles calculados, con dominio y PostgreSQL propios. |
| Frontend MBA legado | Build y validación conservados; sin publicación pública por defecto. |
| Reverse proxy | Único servicio publicado mediante HTTPS; enrutamiento explícito hacia UI/API. |
| Bases de datos | Usuarios y volúmenes separados; sin puertos públicos ni datos del producto. |

Usar un proyecto/stack de staging independiente del compose de desarrollo. Las redes internas conectarán aplicaciones y bases; únicamente el proxy publicará puertos web. El nombre real de host, dominio y destino del proxy se concretará con la información del VPS. No se propone abrir PostgreSQL, Redis o Chroma a Internet.

## Construcción reproducible

Mantener Node 24.11.0 y npm 11.6.1, versiones utilizadas en [CI](../../../tools/ci/README.md). Instalar cada paquete desde su lockfile y generar cada cliente Prisma con su versión local: Verity Prisma7 y MBA Prisma5. La raíz no es un workspace npm; cualquier dependencia compartida necesaria debe quedar explícita en la receta de build.

El Dockerfile antiguo de Verity usa Node20, instala y migra al arrancar y define healthcheck3001, mientras el servidor usa3000 por defecto. El compose principal solo contiene infraestructura de desarrollo con puertos/credenciales fixture. No reutilizarlos como despliegue profesional sin adaptación. Las cuatro recetas locales de `deploy/v2/` fijan Node 24.11.0 y separan compilación/arranque. Verity frontend usa salida `standalone` desde el 7 de diciembre; MBA frontend conserva `next start`. Las tres imágenes usadas por `compose.staging.yml` se construyeron en local. El [expediente del paquete](../../../deploy/v2/README.md) describe sus secretos, preflight, perfiles de migración, controles y límites. Faltan imágenes publicadas con digest, configuración real, prueba de migraciones y cadena completa en staging.

Next incorpora las variables NEXT_PUBLIC al compilar: su cambio necesita nuevo build. No tratar `.env.staging.local` como archivo cargado automáticamente por Next. Las variables privadas se inyectarán en runtime mediante el mecanismo de secretos elegido para el VPS; nunca como argumentos públicos de build o archivos versionados.

## Matriz de configuración

Los nombres siguientes expresan requisitos, sin valores de credenciales o dominios inventados.

| Variable / grupo | Destino | Momento y condición |
| --- | --- | --- |
| NODE_ENV, PORT | Cada aplicación | Runtime production y puertos internos explícitos, coherentes con proxy y healthchecks. |
| DATABASE_URL | Cada backend | Runtime; destino de staging propio del módulo, usuario y base separados. |
| DIRECT_URL / DATABASE_URL_UNPOOLED | Verity migraciones | Conexión directa cuando exista pooler; nunca cambiar silenciosamente de base. |
| FIREBASE_PROJECT_ID | Ambos backends | Runtime; mismo proyecto de staging confirmado verity-news-staging-768c7. |
| FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY | Ambos backends | Secretos servidor de staging, fuera del repositorio; sin prefijo NEXT_PUBLIC. |
| NEXT_PUBLIC_FIREBASE_API_KEY, NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN, NEXT_PUBLIC_FIREBASE_PROJECT_ID | Frontend Verity | Build; configuración pública del mismo proyecto de staging. |
| NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET, NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID, NEXT_PUBLIC_FIREBASE_APP_ID | Frontend Verity | Build; el cliente actual requiere los seis campos, aunque el ensayo Admin previo no los necesitara todos. |
| NEXT_PUBLIC_API_URL | Frontend Verity | Build; URL pública HTTPS de Verity API resuelta desde el navegador. |
| MBA_API_BASE_URL | Servidor Next Verity | Runtime; destino interno MBA terminado en `/api`, obligatorio en producción para `/medios`. |
| AI_USAGE_VERITY_API_URL, AI_USAGE_MBA_API_URL | Servidor Next Verity | Runtime; direcciones internas explícitas de las dos fuentes administrativas. |
| ADMIN_API_SECRET | Next Verity y ambos backends | Secreto servidor coincidente; no concede identidad/rol de usuario. |
| CORS_ORIGIN | Backend Verity | Runtime; origen HTTPS exacto del frontend, sin heredar localhost de desarrollo. |
| NEXT_PUBLIC_API_BASE_URL | Frontend MBA legado | Build solo si se publica; URL pública HTTPS MBA terminada en `/api`. |
| VERITY_ADMIN_WRITES_PER_MINUTE, VERITY_ADMIN_MAX_CONCURRENT_OPERATIONS | Backend Verity | Runtime; preservar límites aprobados y una instancia inicial. |
| MBA_ADMIN_WRITES_PER_MINUTE, MBA_ADMIN_MAX_CONCURRENT_OPERATIONS | Backend MBA | Runtime; controles por proceso, sin promesa de coordinación entre réplicas. |
| VERITY_AI_RUN_RETENTION_DAYS, VERITY_AI_DEBUG_RETENTION_DAYS | Backend Verity | Runtime; configuración y preview según ADR-005, sin job de limpieza nuevo. |
| MBA_AI_RUN_RETENTION_DAYS, MBA_AI_DEBUG_RETENTION_DAYS | Backend MBA | Runtime; mismo alcance, independiente de noticias y backups. |
| BIAS_AI_PROVIDER | Backend MBA | Runtime; mantener deshabilitado en el staging inicial sin ensayos IA aprobados. |
| GEMINI_API_KEY, GOOGLE_API_KEY, JINA_API_KEY y otras claves externas | Servicios que las utilicen | Ausentes en el arranque de validación salvo plan/autorización específica; no reutilizar presupuestos cerrados. |
| SENTRY_DSN / NEXT_PUBLIC_SENTRY_DSN y configuración asociada | Servicios correspondientes | Opcional y explícita por entorno; no heredar destino de producción ni token de subida en imágenes runtime. |

La configuración existente de Firebase del ensayo local no es todavía un manifiesto completo de despliegue. Auth real y roles ya se comprobaron en [Firebase staging](firebase-staging-validation.md). El flujo visual email/contraseña está en validación separada; habilitar ese proveedor no acredita Google OAuth. El dominio público final deberá registrarse en la configuración autorizada de Firebase antes del recorrido de navegador desplegado.

## Migraciones y efectos de arranque

1. Confirmar destino/propietario de ambas bases nuevas y registrar versiones y backup inicial cuando corresponda.
2. Ejecutar cada `migrate deploy` como paso explícito y separado, con el binario Prisma local y esquema del módulo; no usar migrate dev, reset o seeds como parte del arranque normal.
3. Arrancar procesos solamente después de confirmar migraciones y configuración. Las recetas nuevas no deben ejecutar migraciones implícitas por cada reinicio o réplica.
4. Mantener los efectos de arranque bajo control: el paquete fija `VERITY_BACKGROUND_JOBS_ENABLED`, `VERITY_VECTOR_BOOTSTRAP_ENABLED`, `VERITY_PRICING_BOOTSTRAP_ENABLED` y `MBA_PRICING_BOOTSTRAP_ENABLED` a `false`; la envoltura rechaza arrancar si se alteran. No activar jobs o bootstrap por defecto durante el ensayo.
5. Definir activación, propietario y zona horaria de cada job. Los comentarios que dicen UTC no sustituyen timezone explícita. No habilitar limpieza sobre datos reales por disponer del método.

Los jobs de noticias/cuotas existentes son diferentes de la retención de observabilidad de D5. [TD-OPS-001/002](technical-debt.md) siguen pendientes; no se presenta rate limiting como presupuesto monetario global ni se activan procesos de ingesta/IA por el hecho de desplegar. Los fixtures de [integración](../../../tests/harness/README.md) pertenecen a bases desechables y no son seeds autorizados de staging.

## Salud, red y acceso

- Alinear los puertos configurados con proceso y proxy; no usar el healthcheck3001 del Dockerfile actual sin corregir su contrato.
- Verity y MBA tienen `/health` y `/health/readiness`; las sondas readiness consultan sus respectivas DB. No prueban historial de migraciones, contenido ni recorrido de usuario.
- Comprobar HTTPS, CORS y cadena Next/proxy/API desde el dominio real. MBA mantiene cors() global; el proxy y política de exposición deben concretarse, sin considerar CORS una frontera de autorización.
- Mantener AI Observer privado y exigir Firebase más secreto servidor en cada fuente. Una identidad lectora no puede operar por disponer de sesión o plan comercial.
- Arrancar inicialmente una instancia por backend mientras los límites sean por proceso. Escalar exige coordinación compartida y revisión operativa.

## Backup y rollback

Antes de aplicar cambios a un staging que ya tenga datos, guardar backups separados de ambas bases, versión de migraciones y referencia inmutable de las imágenes/commit. Probar restauración en un destino nuevo; no considerar la existencia de un archivo como prueba de recuperación.

Rollback de aplicación: conservar la imagen anterior y la configuración compatible, retirar tráfico o sustituir el servicio de forma controlada y comprobar salud/auth. Rollback de datos: no asumir migraciones reversibles ni ejecutar resets; decidir entre corrección hacia delante o restauración revisada según la migración y el backup. Definir también retención, acceso y destino de los backups sin mezclarlos con el preview de observabilidad.

## Puertas antes de desplegar

| Puerta | Evidencia necesaria |
| --- | --- |
| Destino VPS | IONOS/Ubuntu 24.04/6 CPU/8 GB/240 GB confirmados por el usuario; acceso, arquitectura efectiva, proxy/n8n y mecanismo de entrega aún por verificar. |
| Dominios | Dominio/subdominios elegidos, DNS dirigido al staging y responsable del certificado TLS. |
| Configuración privada | Valores por módulo almacenados fuera de Git, mismo proyecto Firebase y URLs coherentes build/runtime. |
| Paquete | Dockerfiles/compose específicos preparados y revisados, build limpio, migraciones separadas y efectos de bootstrap controlados. |
| Calidad | Controles locales y primera ejecución remota de CI tras publicación autorizada; no confundir workflow preparado con Actions verde. |
| Datos y operación | Bases/usuarios/volúmenes separados, prueba de backup/restauración y política de jobs explícita. |
| Acceso real | Login visual desde el dominio desplegado, persistencia/logout y denegación de administración para lectores; permisos/revocación ya probados se volverán a comprobar en la cadena desplegada. |
| Aprobación final | Revisión del paquete/destino concreto antes de publicar o desplegar. |

Actualmente bloquean el despliegue el acceso e inventario del VPS, dominio/DNS, proxy/TLS, configuración privada, imágenes finales publicadas por digest y ensayo de backup/restauración. El Compose y las comprobaciones locales no acreditan migraciones, bases, Firebase desde el dominio ni recuperación en staging. No se ha ejecutado ningún paso de infraestructura, migración, seed o despliegue como consecuencia de este documento. El recorrido visual local ya está comprobado. El siguiente trabajo es revisar el destino real y preparar la configuración privada sin alterar V1 ni n8n.

## Dependencias de la revisión2 del roadmap

QA-03-local se adelanta aV2-02D antes de arrancar la cadena estándar: destinos explícitos, tareas automáticas controladas y bootstrap conocido. La preparación de imágenes/migraciones/readiness de entrega sigue en QA-03-entrega antes de V2-07. Este documento no autoriza adelantarse a las correcciones, integración y aceptación local; RAG/consumo y los P1 aplicables deben estar cerrados para candidata. CI puede dar feedback antes cuando se publique dentro del alcance autorizado, sin implicar un despliegue.
