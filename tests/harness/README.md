# Harness de pruebas aisladas

Estado: validado con bases desechables y HTTP real. Los proveedores externos permanecen simulados; no es una evaluaciÃ³n de IA real ni de autorizaciÃ³n de producciÃ³n.

## Comandos ordinarios

Desde la raÃ­z: `npm.cmd run test:harness` prueba el guard y su aplicaciÃ³n real al cargar las configuraciones. Requiere dependencias de los dos backends instaladas; no necesita DB ni credenciales. En otros shells usa `npm`.

Desde cada backend: `npm.cmd run test:unit`. La configuraciÃ³n predeterminada excluye `tests/integration/**`, incluso si se solicita un archivo de esa carpeta. Las unitarias usan una URL inerte en loopback:1, nunca la DB de desarrollo ni una URL heredada. Los repositorios y proveedores deben seguir simulados; una URL inerte no convierte por sÃ­ sola una prueba en unitaria.

Desde frontend Verity: `npm.cmd run test:run` y `node_modules/.bin/tsc.cmd --noEmit`. No basta con un build exitoso para sustituir el chequeo de tipos independiente.

## Integraciones: destino explÃ­cito antes de importar pruebas

Cada backend dispone de `npm.cmd run test:integration` y `vitest.integration.config.ts`. El guard se ejecuta al evaluar configuraciÃ³n y se repite en setup antes de los imports de suites que crean Prisma. No se carga dotenv para inferir el destino. `DATABASE_URL` no es un fallback admitido.

| MÃ³dulo | Variable obligatoria | Host | Puerto | Base exacta |
| --- | --- | --- | --- | --- |
| Verity | `VERITY_TEST_DATABASE_URL` | loopback literal | 55432 | `verity_news_integration_test` |
| MBA | `MBA_TEST_DATABASE_URL` | loopback literal | 55433 | `media_bias_atlas_integration_test` |

AdemÃ¡s se exige `INTEGRATION_DATABASE_DISPOSABLE=1`. Solo se admiten postgres/postgresql, localhost/127.0.0.1/[::1] y el parÃ¡metro opcional Ãºnico `schema=public`. Se rechazan host/hostaddr/options adicionales, fragmentos, otros esquemas y destinos del otro mÃ³dulo. Los errores no contienen URL ni contraseÃ±a. La ejecuciÃ³n es serial por archivo.

Es una comprobaciÃ³n de configuraciÃ³n: no acredita que el contenido real de una DB sea desechable. Usa exclusivamente los contenedores del compose separado y prepara sus esquemas en un lote autorizado. No reutilices el compose de desarrollo ni apuntes a bases existentes.

## Entorno desechable validado

`compose.integration.yml` declara dos servicios independientes, sin volÃºmenes persistentes, con datos en tmpfs y puertos publicados solo en 127.0.0.1. Las credenciales del archivo son fixtures pÃºblicos exclusivos de pruebas locales, no secretos de despliegue. No se modifica el compose principal.

Se puede validar sintaxis sin arrancar nada:

```powershell
docker compose -p verity-integration-tests -f tests/harness/compose.integration.yml config --quiet
```

Para repetir la validaciÃ³n local autorizada:

```powershell
docker compose -p verity-integration-tests -f tests/harness/compose.integration.yml up -d --wait
```

DespuÃ©s de definir las variables siguientes, `node tests/harness/prepare-databases.cjs verity` y `node tests/harness/prepare-databases.cjs mba` verifican destino y propietario antes de aplicar migrate deploy con el Prisma local de cada mÃ³dulo. No hacen reset, seeds ni limpieza global. No usar db:migrate de MBA: ejecuta migrate dev.

Ejemplos de variables Ãºnicamente para esos contenedores:

```powershell
$env:INTEGRATION_DATABASE_DISPOSABLE = '1'
$env:VERITY_TEST_DATABASE_URL = 'postgresql://verity_integration:integration_only@127.0.0.1:55432/verity_news_integration_test?schema=public'
$env:MBA_TEST_DATABASE_URL = 'postgresql://mba_integration:integration_only@127.0.0.1:55433/media_bias_atlas_integration_test?schema=public'
```

El borrado posterior se limita al proyecto de pruebas con el mismo archivo y `down`; sus datos tmpfs se descartan. No hay que borrar volÃºmenes ni usar comandos contra el proyecto de desarrollo.

## EjecuciÃ³n y aislamiento externo

Tras preparar los esquemas con el script guardado, ejecuta `npm run test:integration` desde cada backend. La configuraciÃ³n Verity simula autoingesta, ingesta reactiva, Gemini, Jina y metadata; fetch externo falla de forma explÃ­cita. Los tests SSRF utilizan DNS determinista, sin resolver dominios en Internet. MBA fija BIAS_AI_PROVIDER=disabled y elimina claves de proveedor heredadas en esta configuraciÃ³n.

La DB y las rutas HTTP son reales. Verity incluye una smoke con aserciones exactas para health, readiness con consulta SQL y detalle de un artÃ­culo persistido. Los fixtures locales tienen muestra suficiente y categorÃ­a local coherente con el fallback actual. MBA valida catÃ¡logo, altas y perfiles insuficientes. No se interpreta este verde como validaciÃ³n de inferencia IA real ni de administraciÃ³n segura.

Algunos contratos legacy siguen teniendo aserciones permisivas; se conservan como deuda identificada para QA posterior. El cierre de esta fase se apoya tambiÃ©n en la smoke exacta y las pruebas de comportamiento existentes, no solo en el recuento global.

Resultados y limitaciones vigentes: [cierre de fase](../../docs/specs/verity-ecosystem/phase1-closeout.md).

## Recorrido lector MBA con backend y DB reales

Validado sin mocks API y sin proveedores. Preparar Ãºnicamente `mba-test-db` con el compose de pruebas, destino MBA y flag desechable anteriores; aplicar `node tests/harness/prepare-databases.cjs mba`. Debe ser una base nueva: el fixture rehÃºsa tablas pÃºblicas de aplicaciÃ³n no vacÃ­as y no las limpia.

Desde raÃ­z, con MBA_TEST_DATABASE_URL e INTEGRATION_DATABASE_DISPOSABLE definidos:

```powershell
node tests/harness/mba-reader-fixture.cjs seed
$before = node tests/harness/mba-reader-fixture.cjs snapshot | ConvertFrom-Json
node tests/harness/mba-reader-server.cjs
```

La Ãºltima orden mantiene la API en loopback 3142. En otra terminal con el mismo destino, desde frontend y con build ya preparado: `node_modules/.bin/playwright.cmd test --config=playwright.media-atlas.integration.config.ts`. La configuraciÃ³n inicia y retira Next3144, con su proxy apuntando a MBA3142. No usar el test de fixtures de navegador para certificar esta cadena.

DespuÃ©s, antes de retirar MBA, guardar otro snapshot y comparar `sha256` y tablas con el anterior; consultar `http://127.0.0.1:3142/__harness/network` y exigir los tres contadores cero. Se pueden guardar las respuestas JSON saneadas; no copiar entornos privados. En la terminal del servidor introducir `stop` y Enter para cerrar de forma controlada (tambiÃ©n admite SIGINT/SIGTERM). Retirar Ãºnicamente el proyecto compose desechable como se indica arriba. No ejecutar suites que borran tablas mientras se usa este fixture.

El servidor importa la aplicaciÃ³n real sin index/dotenv, limpia credenciales, desactiva proveedor y bloquea fetch/http/https. El fixture incluye precios sintÃ©ticos para que bootstrap no inserte filas. El snapshot cubre todas las tablas pÃºblicas de aplicaciÃ³n excepto el historial de migraciones. [Resultados y lÃ­mites](../../docs/specs/verity-ecosystem/phase4-integrated-validation.md).

## Preview de retenciÃ³n D5

En una base nueva del compose de pruebas, con destino explÃ­cito VERITY_TEST_DATABASE_URL o MBA_TEST_DATABASE_URL e INTEGRATION_DATABASE_DISPOSABLE=1, preparar las migraciones mediante el guard anterior y ejecutar desde raÃ­z node tests/harness/retention-preview.cjs verity (o mba). Se verifica destino y propietario y se rechazan tablas de aplicaciÃ³n no vacÃ­as; el fixture aÃ±ade cuatro ejecuciones ficticias y llama exclusivamente a previewRetentionPolicies. No invoca enforceRetentionPolicies ni importa el arranque del servidor. Exige recuentos temporales esperados, hash de todas las tablas sin cambios y cero intentos de red. Retirar despuÃ©s Ãºnicamente el proyecto compose desechable. No es una herramienta para inspeccionar o limpiar datos reales. [Evidencia D5](../../docs/specs/verity-ecosystem/phase5-operational-quality.md).

## Integración automatizada desde CI o local

Desde raíz, `node tools/ci/integration.cjs` muestra el plan sin iniciar servicios. `node tools/ci/integration.cjs run verity` y `node tools/ci/integration.cjs run mba` ejecutan todo el ciclo con una base nueva por módulo: preflight de Docker local, exclusión mutua y puerto libre, generación Prisma, arranque, migraciones guardadas, suite y retirada. No hace falta definir URLs; usa exclusivamente los destinos públicos del compose de pruebas y no hereda credenciales. No se mezcla con los fixtures reader o preview: esas comprobaciones requieren otras bases nuevas.

El workflow añade la matriz database-integration, sin secretos ni inferencia real. Sus resultados locales no equivalen a una ejecución remota. El recorrido lector real de MBA permanece separado. [Detalles de operación y fallos](../../tools/ci/README.md).

## Recorrido lector automatizado

`node tools/ci/reader.cjs run` desde raíz automatiza el recorrido antes manual con proyecto separado, fixture nuevo, build, servidor real, cinco pruebas de navegador, snapshots completos, contadores de proveedor y retirada. Su plan por defecto no inicia nada. Está incorporado en el job reader-integration. No compartir simultáneamente la DB/puertos o el build frontend con otra ejecución; no sustituye Firebase real. [Guía CI](../../tools/ci/README.md).
