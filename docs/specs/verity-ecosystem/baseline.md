# Línea base parcial del entorno - Verity Ecosystem

Fecha: 2026-11-12. Estado: **validación parcial ejecutada; no autoriza merge ni despliegue**.

Los apartados 1-7 conservan la evidencia histórica del lote 1A. El estado más reciente, incluida la corrección de B01, está en el apartado 8.

## 1. Referencia y alcance

- Repositorio local: `C:/Users/David/OneDrive/Desktop/GIT proyects/verity-news-TFM`.
- Rama: `integration/verity-ecosystem`; base funcional `3366e1b8b824ce0369d00905ee1c047d7cfd0a0b`.
- Commit documental: `ed92766032b1059f775fd2580aace852f8fb656c`, publicado y confirmado con `git ls-remote`.
- Los resultados siguientes se ejecutaron sobre ese commit con los ajustes locales de entorno enumerados abajo. No se cambió lógica funcional, tests, esquema ni lockfiles.
- La especificación y el plan iniciales sí están publicados. Este informe y los cambios de entorno permanecen locales, sin stage ni commit, para revisión.

Esta línea base cubre dependencias, generación local de clientes, tipos, unitarias aisladas y compilación. No cierra la fase 1 completa: no se arrancaron servicios ni contenedores, no se ejecutaron migraciones/seeds, integraciones, E2E o evaluaciones IA reales. No se leyó contenido de credenciales ni se crearon archivos con claves reales.

## 2. Herramientas y mapa canónico inicial

- Sistema: Windows; shell PowerShell. Node `v24.11.0`, npm `11.6.1`, Git `2.45.1.windows.1`.
- `.nvmrc` fija Node `24.11.0`; npm `11.6.1` es la versión observada de esta ejecución. No se actualizaron herramientas.
- Los 1.575 requisitos `engines.node` de los cinco lockfiles se comprobaron con semver: cero incompatibilidades. Las instalaciones usaron además `--engine-strict`.

| Servicio futuro | Puerto | Configuración de desarrollo |
| --- | --- | --- |
| Verity API | 3000 | `PORT` en proceso / ejemplo backend existente |
| Verity UI | 3001 | scripts `dev` y `dev:stable` existentes |
| MBA API | 3002 | `PORT` explícito en proceso; ejemplo corregido |
| MBA UI | 3004 | `dev` ajustado a `next dev -p 3004` |

Variables de enlace, sin secretos: `NEXT_PUBLIC_API_URL` apunta a Verity API; `NEXT_PUBLIC_MEDIA_BIAS_ATLAS_URL` a MBA UI; `AI_USAGE_VERITY_API_URL` a Verity API; `AI_USAGE_MBA_API_URL` a MBA API; `NEXT_PUBLIC_API_BASE_URL` de MBA UI a `http://localhost:3002/api`.

No se han comprobado puertos ocupados ni health checks porque no se arrancaron servicios. Las bases lógicas siguen separadas por módulo. Las configuraciones de tests declaran desarrollo Verity `verity_news` y MBA `media_bias_atlas_test`, pero **no se consideran destinos aislados verificados**. No se ejecutó ninguna prueba que dependiera de esas bases. La inspección de drift, recuperación y preparación de bases desechables sigue pendiente.

## 3. Instalación y generación

Se instalaron los cinco paquetes desde sus lockfiles, sin regenerarlos:

`npm.cmd ci --ignore-scripts --engine-strict --no-audit --no-fund --fetch-retries=0 --fetch-timeout=20000`

| Directorio | Resultado | Paquetes añadidos |
| --- | --- | --- |
| Raíz | PASS; necesaria para resolución del proveedor de cobertura de Verity | 133 |
| `backend` | PASS | 628 |
| `frontend` | PASS | 1140 |
| `media-bias-atlas/backend` | PASS | 371 |
| `media-bias-atlas/frontend` | PASS | 552 |

La raíz se intentó primero con `--offline`: falló por dependencia ausente en caché (`ENOTCACHED`) y emitió avisos de limpieza EPERM. La instalación posterior con red terminó correctamente. El primer push tuvo un fallo temporal de DNS; el reintento terminó correctamente y el commit remoto fue comprobado.

Se inspeccionaron manifiestos, marcas de hooks de los lockfiles y scripts instalados de Prisma, engines, esbuild y profiler Sentry. Se mantuvieron desactivados los hooks de instalación. Después se ejecutó explícitamente el binario local `prisma.cmd generate` en ambos backends: PASS, sin migraciones ni conexión a DB.

- Verity: Prisma Client `7.3.0` dentro de node_modules.
- MBA: Prisma Client `5.22.0` en node_modules y cliente observabilidad en `src/generated/observability-prisma/`.
- Este último directorio queda excluido mediante una regla específica en el nuevo `.gitignore` de MBA backend; no se publican clientes generados.

Las pruebas y compilaciones ejecutadas no necesitaron reconstruir hooks adicionales. Esto no certifica los módulos nativos o hooks requeridos para un arranque completo. npm emitió avisos de dependencias obsoletas; no se realizó auditoría de vulnerabilidades ni actualización de paquetes en este lote.

## 4. Resultados ejecutados

Los comandos siguientes se ejecutaron desde el directorio de su fila. Se usaron binarios locales, sin descargas imprevistas de npx. Los builds existentes resuelven Prisma desde node_modules.

| Directorio | Comando | Resultado real | Duración |
| --- | --- | --- | --- |
| backend | `node_modules/.bin/tsc.cmd --noEmit` | PASS | 4.81 s |
| backend | `node_modules/.bin/vitest.cmd run tests/application tests/domain tests/config src/application/use-cases src/infrastructure/observability/ai-observability.service.spec.ts src/infrastructure/observability/token-and-cost.service.spec.ts` | PASS - 209 pruebas | 4.74 s |
| backend | `npm.cmd run build` | PASS | 25.24 s |
| frontend | `node_modules/.bin/tsc.cmd --noEmit` | FAIL (exit 2; 5 errores TypeScript) | 10.08 s |
| frontend | `npm.cmd run test:run` | PASS - 230 pruebas | 47.57 s |
| frontend | `npm.cmd run build` | PASS | 40.65 s |
| media-bias-atlas/backend | `node_modules/.bin/tsc.cmd --noEmit` | PASS | 2.07 s |
| media-bias-atlas/backend | `node_modules/.bin/vitest.cmd run tests/unit __tests__/domain/use-cases` | PASS - 41 pruebas | 9.8 s |
| media-bias-atlas/backend | `npm.cmd run build` | PASS | 13.07 s |
| media-bias-atlas/frontend | `node_modules/.bin/tsc.cmd --noEmit` | PASS | 3.1 s |
| media-bias-atlas/frontend | `node_modules/.bin/vitest.cmd run __tests__` | PASS - 24 pruebas | 19.38 s |
| media-bias-atlas/frontend | `npm.cmd run build` | PASS | 24.67 s |

Total de las suites seleccionadas: **504 pruebas superadas, 73 archivos**. Es un recuento de este subconjunto, no de la suite completa ni de cobertura global.

Detalle de unitarias:

- Verity backend: 209 pruebas / 16 archivos. Selección explícita de application/domain/config, casos de uso y dos servicios de observabilidad. Repositorios, IA, DNS y fetch simulados según corresponda; sin singleton de DB operativo.
- Verity frontend: 230 pruebas / 36 archivos. Vitest excluye E2E; componentes, hooks, Firebase y APIs con simulaciones en los flujos revisados.
- MBA backend: 41 pruebas / 13 archivos. `tests/unit` y `__tests__/domain/use-cases`; SDK Gemini, fetch OpenAI y lector RSS simulados; repositorios/observabilidad inyectados.
- MBA frontend: 24 pruebas / 8 archivos, con fixtures y API simulada.

Las configuraciones globales de backend también incluyen integraciones que mutan DB. Por eso **no** se ejecutaron `vitest run` sin filtros ni coverage global. No se ejecutaron lint, Playwright ni tests con proveedores reales.

Los logs y resultados JSON saneados se conservaron localmente en `tmp/baseline/`, ignorado por Git. El runner temporal registra código de salida del proceso, duración y salida; omite variables de credenciales del entorno heredado y redacta patrones de claves/URLs de DB. Un problema inicial de codificación de consola afectó la impresión del runner tras finalizar dos suites con exit 0; sus logs y JSON completos ya estaban guardados. Se corrigió solo el runner temporal, sin repetir pruebas innecesariamente.

## 5. Fallos y límites observados

### B01. TypeScript del frontend Verity: FAIL

`tsc --noEmit` devuelve cinco errores preexistentes en `frontend/tests/lib/firebase.spec.ts`:

- líneas 9, 14 y 15: TS2556, argumentos spread sin tupla/rest compatible;
- líneas 40 y 57: TS2540, asignación a `NODE_ENV` de solo lectura.

El archivo no fue modificado. Vitest ejecutó 230 pruebas correctamente y `next build` terminó con exit 0; son comprobaciones distintas y no sustituyen el fallo independiente de tsc. No se desactivó ninguna validación ni se excluyeron tests para conseguir PASS. Siguiente lote recomendado: corregir el tipado de estas pruebas y volver a comprobar tipos y las pruebas afectadas.

### B02. Carga de entorno MBA inconsistente

`media-bias-atlas/backend/src/index.ts` resuelve dotenv desde `../../.env` respecto a src/dist: apunta a `media-bias-atlas/.env`, mientras la plantilla está en `media-bias-atlas/backend/.env.example`. El default de API sigue siendo 3001; el fallback de API del frontend también. En este lote se ajustaron ejemplos y el script de UI, sin cambiar lógica. Un arranque posterior debe usar PORT y URL API explícitos en el proceso hasta resolver esa carga en un lote autorizado.

### B03. Configuración Firebase de respaldo

La inspección identificó configuración Firebase Web real hardcodeada en `frontend/lib/firebase.ts`, dentro de `LOCAL_FIREBASE_PUBLIC_CONFIG`. No se copia su valor. El saneamiento histórico del example no demuestra la eliminación de esa configuración. Revisar fallback y las acciones de restricciones/rotación antes de cerrar configuración de seguridad. No se hicieron pruebas de autenticación real.

### B04. Advertencias y red de compilación

- Los builds Next usan next/font/google y pueden descargar fuentes: no son builds offline.
- Verity se compiló sin variables Firebase/Sentry de credenciales heredadas. El log confirma Firebase deshabilitado por falta de configuración, y ausencia de token para creación de release/subida de sourcemaps. La integración Sentry anunció telemetría de build; no se considera una ejecución sin red. No se hicieron llamadas IA reales.
- MBA build advierte de inferencia de raíz por múltiples lockfiles. No bloqueó la compilación; no se borraron lockfiles para silenciarlo.
- Vitest frontend emite avisos de dimensiones de gráficos y accesibilidad de diálogos; no hubo fallos en esas suites.

### B05. Comprobaciones pendientes

Aún no verificados: arranque de los cuatro servicios, autenticación funcional, autorización administrativa, rutas MBA protegidas, embeddings/RAG real, DB de pruebas con destino validado, migraciones, recuperación, E2E, cobertura global, lint, CI y reproducción en un checkout limpio. No hay evidencia para publicar el producto con estos puntos pendientes.

## 6. Cambios locales de entorno para revisión

- `.nvmrc`: Node 24.11.0.
- `frontend/.env.local.example`: API MBA del agregador corregida de 3001 a 3002.
- `media-bias-atlas/backend/.env.example`: PORT 3002.
- `media-bias-atlas/backend/.gitignore`: exclusión específica del cliente Prisma generado.
- `media-bias-atlas/frontend/package.json`: dev en 3004.
- `media-bias-atlas/frontend/.gitignore`: permite versionar solo la plantilla `.env.local.example`, mantiene ignorados los entornos reales.
- `media-bias-atlas/frontend/.env.local.example`: URL pública de API MBA 3002, sin credenciales.
- Este informe.

Los cinco lockfiles permanecen sin cambios; no se tocó código de aplicación, configuración de producción ni main. No hay stage pendiente de estos ajustes. Los artefactos de instalación, builds y runner están locales e ignorados.

## 7. Próximo lote recomendado

1. Revisar y consolidar estos ajustes de entorno en un commit separado cuando se autorice.
2. Corregir B01 como lote pequeño de pruebas, con reproducción del fallo y validación dirigida.
3. Resolver B02 y diseñar el harness de integración con bases desechables verificadas antes de cualquier prueba que modifique DB.
4. Concretar D2 para autorización administrativa y operaciones MBA; no confundir tener tests unitarios en verde con tener permisos implementados.

La fase 1 queda **parcial**, con un fallo conocido en tipos de Verity UI y sin validación de ejecución integrada. Ninguna fase funcional posterior se inició por completar esta línea base.

Revisión final independiente: tabla contrastada con los 12 JSON/logs; exclusiones de artefactos comprobadas. `git diff --check` sin errores; índice vacío; commit remoto confirmado.

## 8. Seguimiento 1B - Firebase corregido y harness preparado

Fecha: 2026-11-12. Cambios exclusivamente locales, sin commit ni push. Se conservaron los cambios de entorno del lote anterior.

### B01 cerrado localmente

Se reprodujeron los cinco diagnósticos con `tsc --noEmit` antes de corregir. El cambio se limita a `frontend/tests/lib/firebase.spec.ts`: mocks directos en lugar de wrappers spread incompatibles, parámetro config tipado, `vi.stubEnv`/`vi.unstubAllEnvs` para NODE_ENV y un caso nuevo de configuración explícita en producción. Se comprueba persistencia y que la configuración ausente en producción no inicia Auth. No se cambió el código Firebase de aplicación ni se desactivaron reglas de tipos.

| Comprobación ejecutada | Resultado |
| --- | --- |
| Firebase dirigida: `vitest run tests/lib/firebase.spec.ts` | PASS - 3 pruebas |
| Tipos frontend Verity: `tsc --noEmit` | PASS, cero diagnósticos |
| Frontend Verity completo: `npm run test:run` | PASS - 231 pruebas / 36 archivos |
| Subconjunto aislado backend Verity del lote 1A | PASS - 209 pruebas / 16 archivos |
| MBA backend: nuevo `npm run test:unit` | PASS - 41 pruebas / 13 archivos |
| Raíz: `npm run test:harness` | PASS - 26 pruebas, sin DB |
| `docker compose -p verity-integration-tests -f tests/harness/compose.integration.yml config --quiet` | PASS, solo validación de configuración |

La prueba Firebase dirigida está incluida en las 231; no sumarla dos veces. Las 26 pruebas del harness incluyen validación de URL y cuatro ejecuciones de las configuraciones reales que deben rechazarse antes de recoger suites. Se conservan logs saneados en `tmp/baseline/` con prefijos `firebase-` y `phase1b-`. No se repitieron builds ni suites de módulos no afectados; sus resultados históricos están arriba.

### Preparación de integración

- Defaults Vitest de ambos backends excluyen `tests/integration/**` y usan destino inerte loopback:1 en lugar de desarrollo.
- Nuevos scripts separados `test:unit` / `test:integration`. La integración exige configuración propia, no un filtro sobre la configuración predeterminada.
- El guard compartido valida variables explícitas, confirmación de datos desechables, protocolo, loopback, puertos 55432/55433, nombre exacto de base por módulo y query limitada a schema=public. Rechaza desarrollo, destinos cruzados y parámetros que alteran conexión; no revela URLs o contraseñas.
- Validación al cargar config y nuevamente en setup antes de importar suites Prisma. Las 26 pruebas verifican rechazos y ausencia de fallback de DATABASE_URL, sin abrir conexión.
- Compose de pruebas separado y sin volúmenes persistentes. Solo se validó sintaxis; no se arrancaron contenedores ni se aplicaron esquemas.
- Guía canónica: `tests/harness/README.md`. Se actualizó el README antiguo de integración y CALIDAD.md para mantener un gate separado: unitarias verdes no equivalen a integración completa.

### Pendientes que permanecen

B02 (carga dotenv MBA) y B03 (configuración pública Firebase hardcodeada) siguen abiertos y no se repararon dentro de una corrección de pruebas. Las suites legacy de integración Verity necesitan aislar IA/RSS/DNS/autoingesta; tener una URL válida no acredita ese aislamiento. No se ejecutó ninguna suite de integración real, migración, seed, E2E, llamada IA o servicio persistente.

Revisión independiente del lote: rutas y preflight correctos, sin hallazgos bloqueantes nuevos; se aclararon comentarios históricos de setup. Los cinco lockfiles continúan sin cambios. No se considera lista una publicación del producto por cerrar B01.

## 9. Seguimiento 1C y estado vigente

El usuario autorizó consolidación y cierre de entorno en commits separados. B01 y B02 están corregidos y validados; el frontend MBA también usa 3002 por defecto. Las integraciones reales sobre DB desechable y los tipos/builds de los cuatro módulos pasan. La referencia de cierre actual está en [phase1-closeout.md](phase1-closeout.md); los apartados anteriores conservan el diagnóstico histórico y no describen pendientes ya resueltos. Reproducción limpia completada y fase 1 cerrada localmente; detalle y límites en phase1-closeout.md.
