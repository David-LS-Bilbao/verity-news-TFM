# Verity Ecosystem: plan inicial de integración

Estado vigente 2026-11-26: V2-03 cerrado técnicamente y V2-04 cerrado en alcance de uso local y versionado integrado. Sigue V2-05, preparación de candidata; la revisión editorial pendiente se conserva como deuda explícita. [Expediente de cierre Hito 3](hito3-closure.md), [interfaz Hito 4](hito4-ui-validation.md) y [roadmap v2.0](roadmap-v2.0.md). Las fases originales siguientes conservan su trazabilidad; no autorizan producción ni repetir ensayos consumidos.

Estado vigente (2026-11-13): el itinerario hasta entrega pasa a [roadmap-v2.0.md](roadmap-v2.0.md). Primero revisión, correcciones, integración y aceptación de uso en local; después candidata, CI, ensayo y sustitución controlada de la V1 existente en IONOS. Firebase real y login email local ya tienen evidencia; La cadena conjunta ya tiene67 checkpoints locales correctos con Firebase real; RAG/operación y los gates restantes mantienen pendientes según el [informe vigente](v2-local-validation.md). Las fases y notas siguientes son el registro histórico, no una autorización de despliegue.
Requisitos y decisiones: [spec.md](spec.md). Instrucciones: [AGENTS.md](../../../AGENTS.md).

## 1. Preparación realizada y alcance autorizado

- `integration/verity-ecosystem` creada y publicada desde `3366e1b8b824ce0369d00905ee1c047d7cfd0a0b`, con seguimiento de origin. `main` conserva `f081f4c`; no hubo merges.
- La fase documental inicial autorizó solo `AGENTS.md`, `spec.md` y `plan.md`, sin instalaciones ni código. Terminó con esos documentos locales para revisión; esas restricciones son históricas, no reglas permanentes del repositorio.
- Tras la revisión, el usuario autoriza consolidar y publicar un commit exclusivamente con los tres documentos iniciales y ejecutar el lote 1A directamente desde este chat.

### Lote 1A. Preparación y línea base parcial

Autorizado:

- conservar Node 24.11.0/npm 11.6.1 si son compatibles, registrar versiones y fijar puertos: Verity API 3000/UI 3001; MBA API 3002/UI 3004;
- ajustar solo scripts de desarrollo, ejemplos y documentación necesarios para ese mapa;
- inspeccionar hooks, instalar con lockfiles existentes y generar clientes Prisma locales sin operaciones de datos;
- comprobar tipos, unitarias aisladas y compilaciones sin servicios, bases de datos ni llamadas reales a IA;
- registrar comandos y resultados en `baseline.md`. Dejar los cambios de entorno y baseline locales sin commit.

Excluido: cambios funcionales, reparación de errores preexistentes, integración/E2E, servidores, contenedores, migraciones, seeds, reindexación, credenciales reales y despliegues. No regenerar lockfiles ni desactivar controles para obtener PASS. Los fallos se documentan.

Este lote no cierra toda la fase 1: arranque, DB aisladas, integración y reproducción limpia requieren un lote posterior. D1-D4 siguen pendientes; D5 solo queda acordada para herramientas, puertos y aislamiento inicial. Ningún resultado histórico cuenta como comprobación actual.

## 2. Fuentes y reglas de ejecución posterior

Conservar [CALIDAD.md](../../CALIDAD.md), el [playbook Prisma/Render](../../incidents/PRE_MERGE_PLAYBOOK_RENDER_PRISMA.md), el [plan de observabilidad](../../../media-bias-atlas/docs/PLAN_FEATURE_AI_OBSERVABILITY_AUDIT.md) y sus fases en `docs/architecture/`.

Cada lote futuro debe indicar archivos, responsable, criterios AC afectados, comprobaciones y evidencia de cierre. Separar cambios de configuración, permisos, datos y UI; evitar un parche global. Un fallo o comando no ejecutable se registra como bloqueo, nunca como prueba superada. D1/D3/D4 y la parte de consumo/retención de D5 siguen abiertas; D2 se resuelve en la fase 2. Los lotes iniciales se conservan como antecedentes con su autorización de entonces.

Dependencias: fase 1 antes de verificaciones que usen entorno; fase 2 antes de exponer herramientas u operaciones; fase 3 antes de certificar recuperación semántica; D1 antes de la fase 4. La fase 4 puede diseñarse mientras se evalúa D3. Las pruebas se desarrollan con cada lote; la fase 5 consolida evidencia de todas las fases, no pospone el testing al final. La fase 6 depende del cierre de las anteriores.

## 3. Catálogo de comandos contrastados documentalmente

**Catálogo inicial; resultados actuales en phase1-closeout.md.** Ejecutar desde el directorio indicado, con dependencias locales preparadas. En PowerShell usar `npm.cmd`/`npx.cmd` si `npm.ps1` está bloqueado; en otros shells, `npm`/`npx`. `npx` no debe descargar herramientas imprevistas para suplir dependencias ausentes.

Fuentes: los cuatro `package.json` de módulos, sus lockfiles, `tsconfig.json`, configuraciones Vitest y `frontend/playwright.config.ts`. La raíz no es workspace; ahora incluye test:harness. Los comandos por paquete y el harness de DB se documentan en tests/harness/README.md.

| Directorio | Scripts existentes: desarrollo/compilación | Comprobaciones previstas |
| --- | --- | --- |
| `backend` | `npm run dev`; `npm run build`; `npm start` | `npm run typecheck`; `npx vitest run`; `npm run test:coverage`. `npm run lint` existe, pero su ESLint/configuración local deben resolverse antes de exigirlo. |
| `frontend` | `npm run dev` o `npm run dev:stable` (3001); `npm run build`; `npm start` | `npx tsc --noEmit`; `npm run test:run`; `npm run lint`; `npm run test:e2e:smoke`; suite completa `npm run test:e2e` para cambios de UI/routing/auth. |
| `media-bias-atlas/backend` | `npm run dev`; `npm run build`; `npm start` | `npx tsc --noEmit`; `npx vitest run`. No hay script `typecheck`, `lint` ni `test:coverage`; no inventarlos. |
| `media-bias-atlas/frontend` | `npm run dev`; `npm run build`; `npm start` | `npx tsc --noEmit`; `npm run lint`; `npx vitest run` con su configuración existente. No hay script `test` ni Playwright propio. |

Distinciones y precondiciones:

- Los scripts backend de build generan Prisma Client, borran `dist` y compilan; `next build` genera artefactos. No son comprobaciones de solo lectura.
- Los lockfiles fijan Prisma 7.3.0/Vitest 4.0.18 en Verity backend y Prisma 5.22.0/Vitest 1.6.1 en MBA backend; no unificar versiones incidentalmente. Ambos frontends usan Next 16.1.6/React 19.2.3.
- Node `>=20` declarado en Verity no basta para todos los paquetes: Prisma 7.3 requiere `^20.19 || ^22.12 || >=24.0`; jsdom 29 de MBA requiere `^20.19.0 || ^22.13.0 || >=24.0.0`. Proponer Node 24 con versión fijada y comprobar los demás engines antes de elegir entorno.
- Hay lockfiles por paquete y en raíz. `npm ci` es candidato para instalación reproducible posterior; decidir qué necesita la raíz y verificar hooks antes de ejecutarlo. Verity backend tiene `postinstall` que genera Prisma Client.
- Verity coverage necesita `@vitest/coverage-v8`, declarado en raíz; comprobar resolución local. MBA configura coverage, pero no declara proveedor propio compatible: comando y preparación de coverage MBA **pendientes**.
- La base original de Verity fijaba DATABASE_URL de desarrollo; el lote 1B la sustituyó por URL inerte para unitarias y una configuración guardada separada para integración. No volver a introducir fallbacks hacia desarrollo.
- MBA exige MBA_TEST_DATABASE_URL explícita y guardada para integración, con ejecución serial; las unitarias usan URL inerte. Las integraciones ejecutan deleteMany solo en la base desechable validada.
- Playwright puede iniciar `npm run dev`; no ejecutarlo dentro de una tarea que prohíba servicios. Las pruebas de dos procesos necesitan configuración de puertos y disponibilidad acordadas.
- No hay workflows versionados en `.github/workflows` en esta base. `render.yaml` es configuración de despliegue y no certifica CI. No utilizarlo para desplegar como parte de una validación ordinaria.

Operaciones de datos identificadas inicialmente (su autorización vigente para bases desechables se limita al lote 1C):

- Verity: `npx prisma migrate deploy`, documentado y usado por el Dockerfile; revisar `backend/prisma.config.ts`, conexión directa y destino. El contenedor aplica migraciones en su arranque.
- MBA: scripts reales `db:setup`, `db:migrate`, `db:seed`, `db:seed:manual` y seeds por país. `db:migrate` ejecuta `prisma migrate dev`, no una migración de producción. Revisar efectos antes de reutilizar.
- Reindexación pgvector: **comando por definir**. `backend/scripts/backfill-embeddings.ts` existe, pero importa `ChromaClient` y escribe en Chroma; no usarlo como backfill pgvector validado.
- Evaluaciones IA, nueva CI y E2E del ecosistema: **comandos por definir** tras diseñar el harness y acordar presupuestos. No hay resultado actual que los valide.

## 4. Fases y condiciones de cierre

### Fase 1. Entorno reproducible y comprobaciones iniciales

**Estado:** cerrada localmente; lotes 1A-1C y reproducción limpia documentados en phase1-closeout.md. D5 de puertos/herramientas/aislamiento resuelta; costes y retención se concretan en su fase dependiente.

**Alcance en lotes pequeños:**

1. Inventariar Node/npm, lockfiles, hooks, puertos, variables necesarias y servicios realmente utilizados; no asumir que Chroma/Redis son necesarios por aparecer en Compose.
2. Acordar mapa único. Recomendación pendiente: Verity API 3000/UI 3001 y MBA API 3002/UI 3004, según la memoria posterior. Registrar overrides explícitos de MBA y URLs de frontend/proxy.
3. Separar bases lógicas y credenciales por módulo/entorno; verificar destinos de tests. Revisar historial de migraciones, drift y copia/recuperación antes de aplicar cambios en una fase autorizada.
4. Preparar dependencias y establecer una línea base mediante los comandos aplicables del catálogo; no reparar fallos ajenos silenciosamente.

**Comprobaciones previstas:** manifiestos frente a lockfiles; resolución de herramientas; cliente Prisma de cada versión; pruebas unitarias con externos simulados; integraciones solo sobre bases desechables. Tras autorización de servicios: health checks existentes `/health/check` de Verity y `/health` de MBA y disponibilidad de ambas UIs.

**Evidencia de cierre:** versión exacta de herramientas, mapa de puertos/variables sin valores secretos, destinos de DB identificados sin credenciales, informe de drift y plan de recuperación, comandos y resultados reales por paquete. Si falla la línea base, registrar incidencia y criterio de desbloqueo. No declarar reproducible sin repetir el procedimiento en un entorno limpio y aislado. AC14.

### Fase 2. Autorización de AI Observer y operaciones de MBA

**Estado:** lote local implementado y validado en [phase2-closeout.md](phase2-closeout.md). D2 resuelta según [ADR D2](../../adrs/ADR-001-firebase-administrative-identity.md); límites operativos iniciales implementados, presupuesto/retención de D5 pendientes. Firebase real/staging no se ha configurado en esta ejecución.

**Dependencias:** D2 y límites operativos D5; entorno de pruebas de fase 1.

**Alcance en lotes pequeños:**

1. Elegir verificación administrativa en servidor, provisión/revocación y credenciales de servicio. Inventariar rutas directas, proxies y jobs; revisar también rutas operativas de Verity como `/api/analyze/batch` para no crear una vía alternativa de consumo sin política explícita.
2. Proteger página, cuatro endpoints agregados y acceso interno a fuentes; separar fallo de identidad de fallo de una fuente. Revisar bypasses de desarrollo y ausencia de secretos en cliente.
3. Proteger cada POST MBA enumerado en spec; retirar controles de mantenimiento de vistas lectoras. Aplicar validación de URL/SSRF, concurrencia, límites y trazabilidad sin ampliar lectura pública a datos privados.

**Comprobaciones previstas:** tests de permisos con visitante/token inválido/usuario/admin, llamadas directas y vía proxy, revocación, bypass en producción, abuso por repetición y URLs peligrosas. Afirmar cero escrituras, jobs y llamadas IA tras denegación. Simular servicio de identidad caído y fuentes caídas por separado. Usar suites backend y frontend del catálogo, con tests nuevos específicos según los archivos modificados.

**Evidencia de cierre:** matriz endpoint/actor/status/efectos, pruebas 401/403 y positivas de todos los accesos, política de altas/revocación y servicio, límites medidos y revisión de redacción. Ninguna operación protegida se autoriza solo por ocultar su botón. AC03-AC06, AC09-AC10 y AC14.

### Fase 3. Embeddings y estrategia de reindexación

**Estado:** diagnóstico y preparación 3A completados en [phase3-readiness.md](phase3-readiness.md). Hay defensas pgvector, abstención corregida y evaluación reproducible sin red; D3 permanece abierta. El piloto real posterior se completó con 72/72 respuestas HTTP 200 y autorización consumida; véase [phase3-pilot-results.md](phase3-pilot-results.md). No se ha cambiado el modelo activo ni reindexado.

**Dependencias:** fase 1; D3 resuelta antes de cambiar modelo, dimensión o datos. Las ejecuciones reales necesitan presupuesto y entorno acordados.

**Alcance en lotes pequeños:**

1. Reproducir o descartar el antecedente 404 con una comprobación acotada y autorizada del proveedor. Medir corpus indexado, dimensiones, versión, ausencias y dependencia de búsqueda/chat.
2. Comparar opciones D3 con un conjunto fijo de consultas/artículos y coste medido. Acordar calidad mínima, latencia, presupuesto y tolerancia de datos sin índice; no elegir modelo solo por devolver un vector.
3. Diseñar identificación de espacio vectorial, índice paralelo o estrategia compatible, migración si procede, backfill reanudable/idempotente, límites, verificación, corte y retorno. Mantener el índice anterior hasta validar el nuevo.
4. Implementar después por lotes separados configuración, escritura/lectura, herramienta de backfill y eventual corte; no ejecutar una reindexación global como prueba.

**Comprobaciones previstas:** mocks del proveedor, dimensión y formato; indexación y consultas contra DB aislada; fallo/timeout y recuperación; continuidad tras interrupción; incompatibilidad entre espacios; evaluación de recuperación y respuestas sustentadas. Los comandos nuevos de backfill/evaluación son **pendientes**, no sustitutos del script legacy Chroma.

**Evidencia de cierre:** decisión de modelo/versión/dimensión, dataset y métricas con umbrales aprobados, coste real de muestra, conteos antes/después, trazas sin contenido sensible y ensayo de retorno en entorno aislado. El cierre funcional exige recuperación semántica validada, no solo ausencia de error. AC01 y AC12.

### Fase 4. Navegación e integración de la experiencia MBA

**Dependencias:** D1 decidida; D4 para frescura/transparencia; fase 2 antes de exponer la nueva experiencia. No requiere fusionar bases de datos.

**Alcance en lotes pequeños:**

1. Acordar rutas, contexto compartido, retorno a noticias, enlaces existentes y accesibilidad; registrar por qué se elige una alternativa D1.
2. Integrar catálogo y detalle de medios; después filtros y comparación. Consumir contratos MBA manteniendo su dominio separado; no cambiar reglas de análisis incidentalmente.
3. Presentar muestra, periodo/fecha disponible, entrada realmente usada y metodología. Añadir estados vacíos, insuficientes, antiguos y fallos parciales, sin controles de operación para lectores.

**Comprobaciones previstas:** suites de componentes y filtros MBA existentes, contratos de lectura sin efectos, móvil/teclado, enlaces directos, selección conservada y fallos MBA con Verity disponible. Adaptar Playwright o definir harness conjunto según D1; no suponer que ya existe un comando E2E de MBA.

**Evidencia de cierre:** decisión D1, contratos y mapa de rutas, pruebas de componentes/contrato y capturas o recorrido revisable con los estados anteriores; verificación de los distintos actores. AC02, AC07-AC08, AC11 y AC13.

### Fase 5. Pruebas, evaluaciones IA y CI

**Dependencias:** fase 1 y lotes de fases 2-4 para la validación integrada. El diseño de pruebas puede comenzar antes.

**Alcance en lotes pequeños:**

1. Consolidar comandos por paquete y resolver los huecos identificados sin añadir dependencias por comodidad. Separar unitarias, integraciones con DB aislada y E2E con servicios.
2. Añadir CI reproducible con versiones fijadas, herramientas locales, validación de tipos, compilación, lint donde exista soporte, tests y cobertura pertinente. Conservar gates Verity de `CALIDAD.md` y umbrales existentes; justificar y acordar gates MBA, sin atribuirle umbrales no configurados.
3. Definir evaluaciones IA versionadas para recuperación y sesgo: entradas conocidas, corpus y etiquetas de referencia revisadas, muestras insuficientes, JSON inválido, abstención, idioma/país y límites del análisis de metadatos. Separar regresión determinista con mocks de evaluación real presupuestada.
4. Consolidar pruebas de permisos, aislamiento, no exposición de secretos y degradación parcial de todo el ecosistema.

**Comprobaciones previstas:** catálogo de la sección 3, smoke/E2E ampliado por UI/auth y evaluación IA cuyo comando queda pendiente. Cualquier ejecución real registra proveedor/modelo, versión de prompts, entradas permitidas, coste, latencia y fecha. `openai-compatible` solo se declara validado si se ejecuta o se excluye explícitamente del alcance de entrega.

**Evidencia de cierre:** informe por AC con comando/commit/entorno/resultado, coverage de zonas críticas, umbrales acordados antes de medir, artifacts saneados y CI ejecutada en la rama de integración. Ningún resultado histórico se reutiliza como aprobación actual; no declarar PASS si existe fallo crítico o comprobación obligatoria sin ejecutar. AC01-AC14.

### Fase 6. Documentación y preparación de entrega

**Dependencias:** fases anteriores cerradas con evidencias y decisiones registradas.

**Alcance en lotes pequeños:**

1. Actualizar especificación/plan, manual lector, manual admin y runbook canónico; referenciar documentos históricos como antecedentes y retirar instrucciones contradictorias del recorrido operativo.
2. Preparar lista de migraciones y orden por base, copias y retorno; distinguir cambio de frontend, backend, datos e índice vectorial. No convertir un build o arranque de contenedor en una migración accidental.
3. Preparar descripción revisable de entrega/PR hacia main con alcance final, decisiones y evidencia. Detectar cambios nuevos de main y proponer reconciliación en una tarea posterior autorizada; no ejecutar merge o despliegue por cerrar documentación.

**Comprobaciones previstas:** procedimiento limpio reproducible, revisión de enlaces y comandos, `git diff --check`, cobertura de todos los AC, riesgos residuales y separación de resultados locales/CI/evaluación real.

**Evidencia de cierre:** paquete documental coherente, matriz AC completa, decisiones D1-D5 resueltas o exclusiones explícitas compatibles con el alcance, plan de migración/retorno ensayado y entrega lista para revisión. Publicación, merge y despliegue requieren la autorización aplicable a esa fase.

## 5. Estado actual y siguiente decisión

Entorno local cerrado; D2 implementada y núcleo de autorización validado frente a Firebase real de staging; login visual email/contraseña local ya validado; despliegue completo sigue pendiente según [firebase-staging-validation.md](firebase-staging-validation.md). D1 integra lectura MBA bajo /medios con backend separado, validada con DB desechable real; D4 adopta fechas observadas y cobertura sin caducidad automática, también validada. Véase [phase4-sample-dates.md](phase4-sample-dates.md). D3 sigue abierta y [TD-RAG-001/002](technical-debt.md) bloquean certificar RAG para producción. D5 dispone ya de configuración y preview validados y CI preparada, según [phase5-operational-quality.md](phase5-operational-quality.md); cumplimiento de retención, presupuesto global y entrega remota siguen pendientes. Sin publicación o despliegue autorizado.

## 6. Lote 1B - corrección local y preparación de pruebas

Autorizado por el usuario el 12/11/2026: corregir errores locales de tipos y preparar las pruebas necesarias. Sin autorización de commit, push, migraciones o arranque de servicios.

- Corregir únicamente mocks y gestión del entorno en `frontend/tests/lib/firebase.spec.ts`; añadir caso de configuración explícita en producción.
- Separar suites unitarias/integración de ambos backends; retirar el destino de desarrollo de las unitarias y exigir URLs explícitas/puertos exclusivos/bases exactas antes de importar integraciones.
- Añadir guard compartido sin dependencias, pruebas deterministas y comprobación de rechazo en las configuraciones reales.
- Preparar compose de pruebas separado, sin volúmenes persistentes, validando sintaxis pero sin arrancarlo.
- Actualizar guía de ejecución y gates para no confundir unitarias con integración completa.

Resultados en `baseline.md`, apartado de seguimiento 1B. Las integraciones reales siguen pendientes de aislamiento de proveedores/autoingesta, esquema de DB desechable y ejecución autorizada. D1-D4 no se resuelven mediante estos cambios; no cambia funcionalidad de producto.

## 7. Lote 1C - consolidación y cierre del entorno

Autorización del usuario: consolidar ajustes en commits separados, cerrar B01/B02 y realizar los ajustes necesarios para culminar esta fase. Se autoriza preparación/ejecución local sobre contenedores y bases nuevas del harness; no acceso a datos de desarrollo/producción, IA real, push, merge ni despliegue.

Resultados actuales y límites en [phase1-closeout.md](phase1-closeout.md). Los defaults MBA se alinearon en API 3002/UI 3004 y B02 carga backend/.env antes de importar dependencias. Se validaron las suites completas unitarias, integración aislada y los cuatro tipos/builds. Reproducción limpia completada sobre c566c85 y disponibilidad de los cuatro servicios verificada; fase 1 cerrada localmente. El resto de D5 (consumo/retención) y D1-D4 pertenecen a sus fases dependientes.

## 8. Fase 2 — autorización confirmada y lote local

El usuario confirma las reglas D2 y decide conservar Firebase Auth, autorizando continuar el plan. Se implementan permisos, revocación, protección de operaciones y lecturas sin ingestión, redacción de observabilidad, límites iniciales y SSRF RSS. Se incorporan SDK Firebase Admin en MBA y herramientas/pruebas necesarias. Resultados y límites en [phase2-closeout.md](phase2-closeout.md). Los cambios permanecen locales sin stage/commit/push; no hay modificaciones de roles o servicios Firebase reales ni despliegue. Los servicios de prueba se restringen al harness y servidor Playwright locales.

## 9. Lote 3A — diagnóstico y piloto preparado

El usuario autoriza continuar la fase siguiente. Se revisa el código y la documentación primaria del proveedor, se endurece el adaptador pgvector legacy y se corrige la abstención del chat. Se crea evaluación independiente con corpus ficticio, referencia local, límites y reservas por intento, checkpoint y ejecución real explícita; esta última no se ejecuta sin presupuesto ni credenciales disponibles en el proceso. El borrador de migración paralelo no constituye una decisión de modelo ni autorización de datos. Evidencia: [phase3-readiness.md](phase3-readiness.md).

## 10. Piloto D3 autorizado, configuración pendiente

El usuario autoriza un único piloto de hasta 0,10 USD, 16 textos ficticios/20 preguntas, dos candidatos y máximo 72 intentos sin reintentos automáticos. La huella exacta y el alcance se registran en [pilot-authorization.md](pilot-authorization.md). No se repite esta solicitud al reanudar. No hay clave del proveedor disponible en el proceso ni en las variables de usuario/sistema verificadas; la ejecución real queda pendiente de habilitarla de forma privada. No se ha gastado presupuesto ni cambiado modelo/índice de aplicación.

## 11. Piloto D3 completado

Con clave habilitada por el usuario, se ejecuta exactamente el plan autorizado. 72/72 peticiones correctas, sin reintentos; reserva 0,070092 USD, facturación real desconocida. Comparación empatada en recuperación del corpus pequeño; la abstención falla a 0,25 para ambos. Se completa análisis posterior reproducible sin red y se mantiene D3 abierta para validación independiente y selección. Informe: [phase3-pilot-results.md](phase3-pilot-results.md). No hay permiso pendiente para este piloto ya realizado ni remanente de intentos para ampliar consumo.

## 12. Validación independiente D3 preparada

A petición del usuario, se amplía la muestra a 32 noticias ficticias/64 preguntas y se implementa un protocolo con particiones separadas, selección solo por calibración, congelación previa y prohibición de reseleccionar tras fallo reservado. El piloto histórico mantiene su autorización consumida. La ejecución nueva propone máximo 192 intentos y techo separado de 0,20 USD; no hay llamadas nuevas sin aprobarlo. Muestra, contratos, límites y verificación en [phase3-validation-plan.md](phase3-validation-plan.md).

## 13. Ensayo independiente D3 ejecutado y detenido por calidad

El usuario autoriza hasta 0,20 USD para la única ejecución de 192 peticiones. Todas devuelven HTTP 200, sin reintentos; reserva conservadora 0,186912 USD y facturación real desconocida. Ningún umbral satisface recuperación y abstención a la vez en calibración. Se respeta `calibration_blocked`: sin elección ni métricas reservadas, sin cambios del modelo/índice. El siguiente diseño debe separar recuperación y comprobación de evidencia, manteniendo el conjunto reservado sin puntuar. Informe: [phase3-validation-results.md](phase3-validation-results.md). D3 no se da por cerrada.

## 14. Consolidación y prototipo de evidencia — 2026-11-13

Se consolidan los lotes anteriores en tres commits locales y se añade un prototipo aislado de citas, verificación semántica obligatoria y abstención. El contexto offline elimina las etiquetas de referencia. Sin conexión al chat ni nuevas llamadas reales; D3 sigue abierta y el conjunto reservado sin puntuar. Contrato en [evidence-contract.md](evidence-contract.md); resultados y siguiente puerta de calidad en [phase3-evidence-readiness.md](phase3-evidence-readiness.md). Este es el estado vigente sobre las notas históricas de cambios sin commit.

## 15. Evaluación de evidencia preparada — 2026-11-13

Se preparan adaptador, prompts y ejecutor aislados, con calibración de 64 casos, máximo 128 llamadas y reserva propuesta de 0,157312 USD bajo techo de 0,20 USD. Tipos, compilación, pruebas y ensayo completo con respuestas simuladas comprobados. No se ejecuta IA real ni se consume el permiso de pilotos anteriores. [Plan exacto y criterios](phase3-evidence-evaluation-plan.md). El siguiente paso requiere autorizar este nuevo presupuesto; D3 y la evaluación reservada siguen abiertas.

## 16. Ensayo de evidencia autorizado e interrumpido — 2026-11-13

Autorizado el nuevo techo de 0,20 USD, se ejecuta una sola vez el plan congelado. El primer intento queda fallido y produce indisponibilidad; se detiene sin reintentos. Reserva 0,001229 USD, facturación desconocida, sin métricas de calidad. Se corrige el diagnóstico local con categorías seguras y pruebas simuladas, sin nuevas peticiones. [Informe](phase3-evidence-evaluation-results.md). El permiso queda cerrado; cualquier diagnóstico real requiere un plan y autorización nuevos. D3 sigue abierta.

## 17. Diagnóstico mínimo preparado — 2026-11-13

La persistencia local pasa y una consulta de lectura de la ficha del modelo responde HTTP 200 con generateContent admitido, sin generación. Se prepara una sola propuesta idéntica a la primera del ensayo fallido, con diagnóstico de forma de respuesta, máximo un intento y techo nuevo de 0,002 USD. Las 179 pruebas del harness pasan. [Plan exacto y límites](phase3-evidence-diagnostic-plan.md). Sin autorización de generación adicional ni repetición del ensayo; D3 sigue abierta.

## 18. Diagnóstico ejecutado y registro de consumo corregido — 2026-11-13

Autorizada una propuesta de hasta 0,002 USD, se ejecuta una sola vez: HTTP 200 y STOP, JSON interno analizable, rechazo local unexpected_token_usage. Reserva 0,001229 USD, factura y contador exacto desconocidos. Se corrige el registro para conservar contadores saneados y submotivo antes del guard, sin relajar límites ni repetir llamadas. Las 184 pruebas del harness pasan. [Informe](phase3-evidence-diagnostic-results.md). Permiso cerrado, sin calidad acreditada; D3 permanece abierta.

## 19. Deuda RAG aplazada e inicio de fase 4 — 2026-11-13

El usuario autoriza registrar el bloqueo como deuda y continuar con MBA. [TD-RAG-001/002](technical-debt.md) bloquean publicar RAG; D3 no se cierra ni se autoriza consumo nuevo. D1 adopta vistas `/medios` dentro de Verity con API MBA separada y proxy GET acotado: [ADR-003](../../adrs/ADR-003-mba-reader-navigation.md). Se implementan catálogo, detalle, filtros y comparación conservando contexto y fallos parciales, sin controles operativos. D4/D5 y validación integrada conservan sus pendientes.

## 20. Lote lector MBA validado localmente — 2026-11-13

Se implementan y prueban `/medios`, detalle, filtros y comparación con proxy GET y autoingesta desactivada en esa sección. Tipos/build correctos, 330 pruebas frontend y tres recorridos de navegador con fixtures superados; lint dirigido sin errores. [Informe y configuración](phase4-reader-readiness.md). Falta validación conjunta con MBA/DB aislados y datos autorizados, así como D4/D5/CI antes de entrega. La deuda RAG sigue abierta y no se hacen llamadas nuevas a IA.

## 21. Validación integrada MBA completada — 2026-11-13

Autorizada por el usuario, la cadena navegador/Next/proxy/MBA/PostgreSQL pasa cuatro recorridos reales con datos ficticios; 190 pruebas del harness y tipos/lint correctos. Snapshots de ocho tablas iguales antes/después, cero intentos de proveedores y recursos retirados. [Informe](phase4-integrated-validation.md). Sin cambios de producto, publicación, Firebase real o IA. Continuar con D4/D5 y CI/entrega; deuda RAG y D3 abiertas.

## 22. D4: muestra y fechas observadas — 2026-11-13

Se adopta [ADR-004](../../adrs/ADR-004-mba-sample-dates.md): mínimo cinco y cohorte histórica sin cambios; mostrar fechas reales de publicación y última fecha de análisis conocida con cobertura, sin umbral automático de caducidad ni ventanas nuevas. El contrato sample se añade al perfil y se mantiene compatibilidad con APIs anteriores. Sin migraciones, reanálisis o consumo IA. Las referencias anteriores a D4 pendiente son antecedentes; esta política define el MVP, pendiente de validación del lote.

## 23. D4 validada localmente — 2026-11-13

La política de fechas observadas queda implementada y validada: 160 unitarias MBA, 354 frontend, 190 harness, catorce integraciones y cinco recorridos reales sin mocks API. Tipos/build/lint correctos. La fase lectora conserva las ocho tablas y cero intentos de proveedores; los tests posteriores de escritura usan solo la DB desechable, retirada al terminar. [Informe](phase4-sample-dates.md). Continuar con D5/CI/entrega, manteniendo deuda RAG y Firebase real pendientes.

## 24. D5 y calidad local — 2026-11-13

Configuración de retención y preview en ambos backends comprobadas sobre PostgreSQL desechables, sin mutaciones durante preview. Límites administrativos estrictos, cobertura existente superada sin rebajas y cuatro módulos con tipos/build/tests correctos; lint frontend sin errores. Workflow de cuatro jobs preparado y checks ejecutados localmente, sin ejecución remota. [Informe, evidencia y límites](phase5-operational-quality.md). D5 no acredita limpieza activada ni presupuesto monetario global: TD-OPS-001/002 pendientes. Siguiente lote: integración DB en CI y preparación de staging/Firebase real, sin reabrir consumo IA o despliegue implícitos.

## 25. Integración DB automatizada — 2026-11-13

Se añade matriz CI para ambos backends y ejecutor de bases nuevas con limpieza y guardas. Comprobado localmente: 108 integraciones Verity, 14 MBA y 221 harness; recursos de prueba retirados. [Evidencia y límites](database-ci-validation.md). Sin publicación o ejecución remota. Siguiente lote: recorrido lector real en CI y preparación de staging/Firebase. No se reabren presupuestos IA ni se activan cambios de producción.

## 26. Recorrido lector automatizado — 2026-11-13

Nuevo job CI y ejecutor con DB nueva; cinco recorridos reales, snapshots íntegros iguales y contadores externos cero, cleanup completo. 232 harness al cierre del lote lector. [Informe](reader-ci-validation.md). Sin ejecución remota. El usuario está creando un proyecto Firebase separado de staging; su configuración y validación reales son la siguiente dependencia.

## 27. Firebase staging preparado — 2026-11-13

El usuario confirma verity-news-staging-768c7 y está completando configuración privada. Protocolo real preparado con dos identidades efímeras; once pruebas específicas offline y 243 harness pasan. [Alcance y estado](firebase-staging-readiness.md). Sin conexión real o cambios Firebase todavía; no confundir readiness con validación cloud, UI o despliegue.

## 28. Firebase real validado — 2026-11-13

Authentication de staging ya inicializado por el usuario. Ensayo real: 24 comprobaciones en ambos middlewares, limpieza completa y consulta posterior con cero usuarios temporales. Se corrige el contrato REST del ejecutor y se amplía diagnóstico saneado; 14 pruebas específicas y 246 harness pasan. [Informe y alcance](firebase-staging-validation.md). Las menciones previas a Firebase real pendiente quedan superadas solo para este núcleo de identidad/autorización. Login visual, bootstrap y despliegue completo de staging, ejecución remota CI y deuda RAG/OPS siguen pendientes.

## 29. Login visual real y destino staging — 2026-11-13

Se habilita correo/contraseña solo en Firebase staging y se comprueba formulario real sin sesión inyectada: seis checks, cleanup completo y lectura independiente con cero identidades efímeras. 263 harness pasan. [Informe y límites](firebase-browser-validation.md). VPS IONOS/Ubuntu 24.04/6 CPU/8 GB/240 GB con n8n confirmado por usuario; [plan](staging-deployment-plan.md) preparado sin conectar o desplegar. Pendientes dominio/acceso y recetas verificadas; login desde dominio desplegado y bootstrap de aplicación no se consideran cubiertos por el ensayo local.

## 30. Nuevo itinerario v2.0 — 2026-11-13

David confirma V1 en https://verity.davlos.es/login y acuerda revisar/corregir/probar en local antes de sustituirla. El [roadmap maestro](roadmap-v2.0.md) fija nueve hitos desde auditoría hasta estabilización en producción, con preservación de datos/identidad y n8n. La siguiente tarea es V2-01; este lote solo documenta el plan, sin ejecutar pruebas o acciones externas.

## 31. V2-01 completado: auditoría local — 2026-11-13

Base65f1df4: once controles pasan y sondas offline documentan fallos fuera de su cobertura. Se registran16 incidencias nuevas (12P1/4P2), cuatro deudas previas y tareas de validación. [Informe](v2-audit.md), [backlog](v2-backlog.md) y [matriz AC](v2-acceptance-matrix.md). Sin código de producto modificado ni servicios/DB/cloud/VPS. Siguiente: V2-02, empezando por exposición y separación de datos; aceptación local y despliegue siguen pendientes.

## 32. Roadmap revisión2 tras auditoría — 2026-11-13

A petición de David se revisa la planificación antes de implementar nada. El [roadmap único](roadmap-v2.0.md) conserva nueve IDs y desglosa V2-02 en contratosA y lotesB–F; adelanta integridad/QA-03-local, explicita RAG/OPS y hace incremental la validación. Backlog/matriz/deuda alineados;16 incidencias abiertas sin cambios. Propuesta para revisión, sin código, tests nuevos, servicios o acciones externas. Siguiente paso propuesto tras validación del itinerario:02A, no implementación inmediata del antiguo lote de privacidad.


## 33. Hito 4: selección estructurada de citas — 2026-11-21

Implementado catálogo de spans e IDs ligados a la fuente, selección por referencias y reconstrucción en backend; prompt1.3.0/reparación1.1.0, API pública conservada. Backend1.737/1.737, tipos correctos y cobertura100 % del helper nuevo. [Contrato, evidencia y siguientes puertas](hito4-structured-evidence.md). Sin nuevas llamadas reales, migraciones, reinicio UAT, cambios de stage, commit o publicación. Siguiente: cualificación real completa con protocolo/receta nuevos; validación editorial sigue cerrada y el último lote real conserva5/7provisional.


## 34. Hito 4: calibración real 1.3.0 y parámetros registrados — 2026-11-21

Ejecutadas las siete tareas originales con referencias/criterios intactos; protocolo7/7 y15referencias literales. Revisión preliminar del asistente5/7: fallan Economía/Robots estándar y persisten límites de contexto. Validación cerrada y Hito4abierto. [Informe detallado](hito4-calibration-v130.md), [parámetros JSON](calibration/analysis-v130.json) y copias privadas de receta/peticiones sin credenciales. Runner/harness62/62; mismos hashes de aplicación ya probados. Reserva0,342067EUR; restante1,498988EUR. No se modifica app, UAT, datos, stage, commits o despliegue en este ensayo. Siguiente: mejorar semántica/contexto con regresiones y nueva receta antes de reevaluar; aceptación humana y cadena integral siguen pendientes.

## 35. Hito 4 · Ajuste semántico y citas contextuales

El prompt 1.3.1 separa magnitudes y exige atribución de interpretaciones audiovisuales. La segmentación usa oraciones y cláusulas completas cuando caben. Se ejecutaron siete llamadas, con seis respuestas utilizables y dos conformes editorialmente en la revisión preliminar. Economía profundo alcanzó el límite de 2.200 tokens y la validación reservada queda cerrada. El siguiente lote requiere compactar el modo profundo y mejorar la atribución de claims y la selección de contexto. [Informe y evidencia](hito4-calibration-v131.md) y [parámetros y resultados](calibration/analysis-v131.json).

## 36. Hito 4 · Preparación de la receta 1.3.2

Ajustados el prompt profundo, el control de atribución y la selección y proyección de citas. Las pruebas locales incluyen persistencia de citas vacías, compatibilidad de forma y un replay del fallo audiovisual anterior. Se han reconstruido las siete peticiones para la siguiente calibración real, con reserva estimada de 0,349408 €. [Evidencia y parámetros](hito4-editorial-v132.md).

## 37. Hito 4 · Calibración real 1.3.2 — 2026-11-23

El ensayo produjo 7/7 análisis y 6/7 conformes con el protocolo. La revisión editorial provisional obtuvo 1/7 conformes, con críticos en Robots y Peinado. El modo profundo cerró los dos JSON dentro del límite. La reserva fue de 0,349408 € dentro del máximo de pruebas de 4 €. Las nuevas calibraciones se aplazan hasta disponer de un historial más amplio de noticias en la base de datos. La validación editorial reservada sigue cerrada. El siguiente trabajo es el guion funcional en local sobre una sesión controlada, con aceptación integral pendiente. [Informe 1.3.2](hito4-calibration-v132.md) · [Resultados y parámetros efectivos](calibration/results-v132.json).

## 38. Hito 4 · Pruebas de interfaz local — 2026-11-24

Completada la ronda técnica en Chromium, con correcciones y repetición de las pruebas de foco, cuota, chat y Observer. David aceptó esa ronda local el 24 de noviembre de 2026. La implementación y la evidencia del versionado se registran en el informe de interfaz. El 26 de noviembre se cargó una sesión nueva con la compilación conjunta, cuentas temporales renovadas, datos sintéticos e IA deshabilitada; pasaron 8/8 recorridos integrados y 4/4 pruebas del lanzador. V2-04 se cierra en su alcance local. [Informe de interfaz](hito4-ui-validation.md).

## 39. Cierre local de Hito 4 y entrada en V2-05 — 2026-11-26

El cierre no activa IA real, RAG, CI remoto ni despliegue. La última revisión editorial provisional 1.3.2 continúa en 1/7, con hallazgos pendientes; David decidió aplazar nuevas calibraciones hasta disponer de más noticias. Siguiente trabajo: auditar los cambios locales sin consolidar, fijar alcance y deudas de la candidata, ejecutar los gates proporcionales y preparar un SHA reproducible para `v2.0.0-rc.N`. El VPS de V1 permanece fuera de este paso.

## 40. V2-05 · Auditoría inicial de procedencia RAG — 2026-11-30

La [comprobación reproducible](hito5-rag-provenance.md) atribuye el cambio del hash de cualificación a una única clase nueva de error del análisis editorial. Los otros 21 archivos del manifiesto y el descriptor RAG conservan sus valores originales. El verificador local y sus cuatro pruebas de rechazo pasan sin red, IA ni DB. El guard del replay original permanece cerrado; no se atribuye un replay SQL nuevo a la candidata. La ejecución remota del commit 4ce24cf pasó 11/11 jobs, después de corregir el arnés, el smoke y las expectativas de búsqueda autenticada. La [revisión de puertas](hito5-release-readiness.md) conserva el alcance completo, decide no repetir el replay SQL solo por el hash ajeno a RAG y enumera los bloqueos operativos, de seguridad y aceptación. No se fija todavía el SHA de `v2.0.0-rc.N`.

## 41. V2-05 · Correcciones de dependencias y procedencia — 2026-11-30

El [informe de remediación](hito5-dependency-remediation.md) registra la sustitución exacta de Effect transitivo en Prisma y la actualización de Zod en MBA con contrato HTTP preservado. La CI del commit be43968 pasó 11/11 jobs. La [procedencia RAG](hito5-rag-provenance.md) delimita dos diferencias revisadas del manifiesto; no habilita replay histórico, IA nueva ni activación productiva. TD-DEP-001 y TD-OPS-001/002 mantienen las puertas de candidata.