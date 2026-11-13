# Harness de pruebas aisladas

Estado: validado con bases desechables y HTTP real. Los proveedores externos permanecen simulados; no es una evaluación de IA real ni de autorización de producción.

## Comandos ordinarios

Desde la raíz: `npm.cmd run test:harness` prueba el guard y su aplicación real al cargar las configuraciones. Requiere dependencias de los dos backends instaladas; no necesita DB ni credenciales. En otros shells usa `npm`.

Desde cada backend: `npm.cmd run test:unit`. La configuración predeterminada excluye `tests/integration/**`, incluso si se solicita un archivo de esa carpeta. Las unitarias usan una URL inerte en loopback:1, nunca la DB de desarrollo ni una URL heredada. Los repositorios y proveedores deben seguir simulados; una URL inerte no convierte por sí sola una prueba en unitaria.

Desde frontend Verity: `npm.cmd run test:run` y `node_modules/.bin/tsc.cmd --noEmit`. No basta con un build exitoso para sustituir el chequeo de tipos independiente.

## Integraciones: destino explícito antes de importar pruebas

Cada backend dispone de `npm.cmd run test:integration` y `vitest.integration.config.ts`. El guard se ejecuta al evaluar configuración y se repite en setup antes de los imports de suites que crean Prisma. No se carga dotenv para inferir el destino. `DATABASE_URL` no es un fallback admitido.

| Módulo | Variable obligatoria | Host | Puerto | Base exacta |
| --- | --- | --- | --- | --- |
| Verity | `VERITY_TEST_DATABASE_URL` | loopback literal | 55432 | `verity_news_integration_test` |
| MBA | `MBA_TEST_DATABASE_URL` | loopback literal | 55433 | `media_bias_atlas_integration_test` |

Además se exige `INTEGRATION_DATABASE_DISPOSABLE=1`. Solo se admiten postgres/postgresql, localhost/127.0.0.1/[::1] y el parámetro opcional único `schema=public`. Se rechazan host/hostaddr/options adicionales, fragmentos, otros esquemas y destinos del otro módulo. Los errores no contienen URL ni contraseña. La ejecución es serial por archivo.

Es una comprobación de configuración: no acredita que el contenido real de una DB sea desechable. Usa exclusivamente los contenedores del compose separado y prepara sus esquemas en un lote autorizado. No reutilices el compose de desarrollo ni apuntes a bases existentes.

## Entorno desechable validado

`compose.integration.yml` declara dos servicios independientes, sin volúmenes persistentes, con datos en tmpfs y puertos publicados solo en 127.0.0.1. Las credenciales del archivo son fixtures públicos exclusivos de pruebas locales, no secretos de despliegue. No se modifica el compose principal.

Se puede validar sintaxis sin arrancar nada:

```powershell
docker compose -p verity-integration-tests -f tests/harness/compose.integration.yml config --quiet
```

Para repetir la validación local autorizada:

```powershell
docker compose -p verity-integration-tests -f tests/harness/compose.integration.yml up -d --wait
```

Después de definir las variables siguientes, `node tests/harness/prepare-databases.cjs verity` y `node tests/harness/prepare-databases.cjs mba` verifican destino y propietario antes de aplicar migrate deploy con el Prisma local de cada módulo. No hacen reset, seeds ni limpieza global. No usar db:migrate de MBA: ejecuta migrate dev.

Ejemplos de variables únicamente para esos contenedores:

```powershell
$env:INTEGRATION_DATABASE_DISPOSABLE = '1'
$env:VERITY_TEST_DATABASE_URL = 'postgresql://verity_integration:integration_only@127.0.0.1:55432/verity_news_integration_test?schema=public'
$env:MBA_TEST_DATABASE_URL = 'postgresql://mba_integration:integration_only@127.0.0.1:55433/media_bias_atlas_integration_test?schema=public'
```

El borrado posterior se limita al proyecto de pruebas con el mismo archivo y `down`; sus datos tmpfs se descartan. No hay que borrar volúmenes ni usar comandos contra el proyecto de desarrollo.

## Ejecución y aislamiento externo

Tras preparar los esquemas con el script guardado, ejecuta `npm run test:integration` desde cada backend. La configuración Verity simula autoingesta, ingesta reactiva, Gemini, Jina y metadata; fetch externo falla de forma explícita. Los tests SSRF utilizan DNS determinista, sin resolver dominios en Internet. MBA fija BIAS_AI_PROVIDER=disabled y elimina claves de proveedor heredadas en esta configuración.

La DB y las rutas HTTP son reales. Verity incluye una smoke con aserciones exactas para health, readiness con consulta SQL y detalle de un artículo persistido. Los fixtures locales tienen muestra suficiente y categoría local coherente con el fallback actual. MBA valida catálogo, altas y perfiles insuficientes. No se interpreta este verde como validación de inferencia IA real ni de administración segura.

Algunos contratos legacy siguen teniendo aserciones permisivas; se conservan como deuda identificada para QA posterior. El cierre de esta fase se apoya también en la smoke exacta y las pruebas de comportamiento existentes, no solo en el recuento global.

Resultados y limitaciones vigentes: [cierre de fase](../../docs/specs/verity-ecosystem/phase1-closeout.md).

## Recorrido lector MBA con backend y DB reales

Validado sin mocks API y sin proveedores. Preparar únicamente `mba-test-db` con el compose de pruebas, destino MBA y flag desechable anteriores; aplicar `node tests/harness/prepare-databases.cjs mba`. Debe ser una base nueva: el fixture rehúsa tablas públicas de aplicación no vacías y no las limpia.

Desde raíz, con MBA_TEST_DATABASE_URL e INTEGRATION_DATABASE_DISPOSABLE definidos:

```powershell
node tests/harness/mba-reader-fixture.cjs seed
$before = node tests/harness/mba-reader-fixture.cjs snapshot | ConvertFrom-Json
node tests/harness/mba-reader-server.cjs
```

La última orden mantiene la API en loopback 3142. En otra terminal con el mismo destino, desde frontend y con build ya preparado: `node_modules/.bin/playwright.cmd test --config=playwright.media-atlas.integration.config.ts`. La configuración inicia y retira Next3144, con su proxy apuntando a MBA3142. No usar el test de fixtures de navegador para certificar esta cadena.

Después, antes de retirar MBA, guardar otro snapshot y comparar `sha256` y tablas con el anterior; consultar `http://127.0.0.1:3142/__harness/network` y exigir los tres contadores cero. Se pueden guardar las respuestas JSON saneadas; no copiar entornos privados. En la terminal del servidor introducir `stop` y Enter para cerrar de forma controlada (también admite SIGINT/SIGTERM). Retirar únicamente el proyecto compose desechable como se indica arriba. No ejecutar suites que borran tablas mientras se usa este fixture.

El servidor importa la aplicación real sin index/dotenv, limpia credenciales, desactiva proveedor y bloquea fetch/http/https. El fixture incluye precios sintéticos para que bootstrap no inserte filas. El snapshot cubre todas las tablas públicas de aplicación excepto el historial de migraciones. [Resultados y límites](../../docs/specs/verity-ecosystem/phase4-integrated-validation.md).

## Preview de retención D5

En una base nueva del compose de pruebas, con destino explícito VERITY_TEST_DATABASE_URL o MBA_TEST_DATABASE_URL e INTEGRATION_DATABASE_DISPOSABLE=true, preparar las migraciones mediante el guard anterior y ejecutar desde raíz node tests/harness/retention-preview.cjs verity (o mba). Se verifica destino y propietario y se rechazan tablas de aplicación no vacías; el fixture añade cuatro ejecuciones ficticias y llama exclusivamente a previewRetentionPolicies. No invoca enforceRetentionPolicies ni importa el arranque del servidor. Exige recuentos temporales esperados, hash de todas las tablas sin cambios y cero intentos de red. Retirar después únicamente el proyecto compose desechable. No es una herramienta para inspeccionar o limpiar datos reales. [Evidencia D5](../../docs/specs/verity-ecosystem/phase5-operational-quality.md).
