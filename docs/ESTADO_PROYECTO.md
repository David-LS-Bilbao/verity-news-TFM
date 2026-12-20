# Estado del Proyecto - Verity News

> **Última actualización del estado vigente** — 2026-12-20 · Dashboard integrado en la rama local de validación. Fase 2 abierta.
> Las secciones de sprints que siguen al resumen vigente son antecedentes de V1; sus etiquetas de producción, versiones y recuentos no certifican la candidata V2.
> **Stack**: Next.js + Express + PostgreSQL + Prisma + Gemini AI + pgvector
> **Arquitectura**: Clean Architecture (Hexagonal) + DDD


## Estado vigente de Verity News V2 — 20 de diciembre de 2026

**[El paquete F del dashboard ha cerrado su validación local](specs/v2-admin-dashboard/package-f-final.md).** El panel queda integrado en `v2/local-validation`. La [campaña V2](specs/v2-local-validation/README.md) retoma la fase 2 del catálogo RSS. Las fases 0 y 1 se mantienen cerradas. Sin publicación ni despliegue.

| Paquete | Resultado comprobado | Evidencia |
| --- | --- | --- |
| A | Base consolidada y rama administrativa creada desde `6487805`. | [Preparación](specs/v2-admin-dashboard/preparation.md) |
| B | Nueve secciones de administración, consultas de Verity y MBA e integración de AI Observer. | [Lecturas y navegación](specs/v2-admin-dashboard/package-b-results.md) |
| C | Permisos, auditoría y gestión de usuarios. Propietario activado el 14 de diciembre con autorización expresa. Puede cambiar su plan y concesiones sin modificar su autoridad. David confirmó el guardado. | [Acceso](specs/v2-admin-dashboard/package-c-results.md), [protecciones](specs/v2-admin-dashboard/package-c-owner-self-access.md) y [guardado](specs/v2-admin-dashboard/package-c-origin-fix.md) |
| D | Gestión de fuentes y medios. Búsqueda RSS por nombre en el menú, el explorador y el panel mediante catálogo y directorios, con la IA apagada. | [Funcionamiento](specs/v2-admin-dashboard/package-d-contract.md#buscar-un-rss-por-nombre) y [pruebas](specs/v2-admin-dashboard/package-d-results.md) |
| E | Cuotas mensuales versionadas, pausa de IA, vista previa de retención, copia verificada y seguimiento de operaciones. | [Uso, pruebas y límites](specs/v2-admin-dashboard/package-e-results.md) |
| F | Validación de sesiones, protección entre pestañas, privacidad y reintegración local. | [Cierre y límites](specs/v2-admin-dashboard/package-f-final.md) |

### Comprobaciones y pendientes

- **Integración de F.** El 20 de diciembre la [candidata local](specs/v2-admin-dashboard/package-f-candidate.md#integración-local-de-la-candidata--20-de-diciembre-de-2026) superó 166 pruebas de Verity, 19 de MBA y cinco recorridos del lector con bases desechables. Dos pruebas opcionales de RAG quedaron omitidas. El informe final documenta las sesiones reales y las limitaciones de Firefox.

- **Pruebas de E.** Pasaron 3.731 pruebas en las tres baterías registradas, 845 de infraestructura, 2.156 del backend de Verity y 730 de interfaz. No se suman las repeticiones ni los subconjuntos. La integración con PostgreSQL quedó pendiente en E por ocupación del puerto 55432 y pasó en F. El seguimiento del aviso de copia se corrigió y se verificó con la copia existente y una interrupción simulada.
- **Datos.** El [perfil persistente](specs/v2-local-validation/local-persistence.md) conserva noticias, cuentas y favoritos. Una copia manual de Verity y MBA se verificó mediante restauración aislada. El registro de políticas y mantenimiento queda fuera de los volcados PostgreSQL. Su respaldo y recuperación conjunta están pendientes en [TD-ADM-003](specs/verity-ecosystem/technical-debt.md#td-adm-003--continuidad-del-registro-operativo-local). Quedan pendientes el respaldo externo y la prueba de capacidad. El límite de 40 GiB es lógico y la retención de 30 días solo calcula candidatos.
- **Acceso.** [Firebase de pruebas](specs/v2-local-validation/firebase-local-auth.md) está separado de V1. Se comprobó el acceso con Google. Quedan pendientes la entrega y el uso de correos de verificación y recuperación, TOTP real, la recuperación supervisada de operaciones inciertas y la segunda comprobación personal de Google tras el ajuste entre pestañas. Las pruebas sobre dispositivos físicos se registran en [TD-ADM-005](specs/verity-ecosystem/technical-debt.md#td-adm-005--validación-en-dispositivos-físicos).
- **Fuentes y MBA.** La [ronda de D](specs/v2-admin-dashboard/package-d-feed-checks.csv) cubrió 83 referencias de 11 categorías. Se completaron 61 y quedaron 22 incidencias. La [fase 2](specs/v2-local-validation/phase2-progress.md) conserva el seguimiento de fuentes, frescura e imágenes. MBA probó ingesta real en una base desechable y aún debe incorporar medios reales a su catálogo persistente.
- **IA y planes.** IA desactivada y límite acumulado de 4 € sin ampliar. Las cuotas globales siguen en 500 análisis y 20 mensajes mensuales para FREE y 5.000 y 200 para PREMIUM. Los cambios globales se probaron en aislamiento. El descubrimiento de RSS fuera del catálogo mediante IA queda registrado como [TD-RSS-003](specs/verity-ecosystem/technical-debt.md) para cuando se autorice su activación.

### Primera validación de F · 18 de diciembre de 2026

En la primera revisión del 18 de diciembre, la rama `feature/v2-admin-dashboard` se encontraba en `bfdbc0d`, publicada y 16 commits por delante de `v2/local-validation` en `6487805`. La reintegración local se realizó después de esta primera revisión.

Pasaron 4.363 pruebas en varias ejecuciones y se omitieron dos casos opcionales de RAG. Se corrigieron la comprobación de tablas y la cobertura de MBA y el uso móvil de AI Observer. David confirmó el funcionamiento de las secciones revisadas en local el 18 de diciembre. El [informe de F](specs/v2-admin-dashboard/package-f-results.md) recoge su conformidad y las pruebas en Chromium, Firefox y WebKit. La [auditoría de privacidad y seguridad](specs/v2-admin-dashboard/package-f-privacy-audit.md) detectó un P1 en los registros de Verity y dos P2. **F-01, F-02 y F-03 corregidas y verificadas en local.** La segunda auditoría comprobó registros, respuestas de error y motivos de los cambios. La fase 2 sigue abierta. El 20 de diciembre David aplazó las pruebas en dispositivos físicos hasta después del despliegue de V2. El [cierre local de F](specs/v2-admin-dashboard/package-f-final.md) registra las comprobaciones posteriores y los límites de la validación.

### Ramas antes de publicar · 15 de diciembre de 2026

Comparación de las cuatro ramas locales con las once ramas que devolvió GitHub para `origin` mediante `git ls-remote --symref`. Las cifras corresponden al último commit del paquete E, antes de esta revisión documental. El árbol de trabajo estaba limpio al iniciar la revisión.

| Rama | Commit local | GitHub | Relación |
| --- | --- | --- | --- |
| `main` | `f081f4c` | `f081f4c` | Sincronizada y predeterminada en GitHub. |
| `integration/verity-ecosystem` | `23a0f74` | `23a0f74` | Sincronizada. Base de la campaña local. |
| `v2/local-validation` | `6487805` | `71d41aa` | Cinco commits locales por delante y ninguno por detrás. |
| `feature/v2-admin-dashboard` | `588b567` | Sin publicar | Rama activa, sin seguimiento remoto. Quince commits desde la base local de V2. |

El 15 de diciembre había 20 commits pendientes de publicar, cinco de la base y quince del dashboard. Esta tabla conserva la comparación previa al commit documental del 18 de diciembre. Las referencias actuales se pueden consultar en [validación local](https://github.com/David-LS-Bilbao/verity-news-TFM/tree/v2/local-validation) y [dashboard](https://github.com/David-LS-Bilbao/verity-news-TFM/tree/feature/v2-admin-dashboard).

Las otras ocho ramas de GitHub se contrastaron con `588b567` por historial y equivalencia de parches.

| Rama remota | Commit | Relación con el dashboard local |
| --- | --- | --- |
| `feat/ai-observability-audit` | `6a7adde` | Ancestro. |
| `fix-ai-observability-admin-ui-local-access` | `6a7adde` | Misma punta que la anterior. |
| `feat/moderate-mode-leaning-comments` | `7b6c312` | Ancestro. |
| `feat/premium-deep-analysis` | `958b053` | Ancestro. |
| `feat/verity-ecosystem-launchers` | `3366e1b` | Ancestro con el parche del README de Observer equivalente al de `main`. |
| `feat/media-bias-atlas-bootstrap` | `471112b` | El parche documental exclusivo ya tiene equivalente. |
| `release/v1.0.0` | `feb16ba` | Rama histórica. El parche de salud ya tiene equivalente. Conserva además un merge de V1. |
| `feat/clawbot-secure-ops` | `56e3315` | Cambio independiente de Clawbot y n8n, fuera del dashboard. |

La sincronización de cada rama con su homóloga remota es independiente de las diferencias entre ramas. `main` e integración tienen respectivamente 1 y 113 commits exclusivos. El único cambio de `main` se identifica como parche equivalente con `git cherry`. Véase la [conciliación histórica del 7 de diciembre](specs/verity-ecosystem/branch-reconciliation-2026-12-07.md). Esta revisión no fusiona, publica ni elimina ramas.

## Antecedente — 30 de noviembre de 2026

V2 continúa en revisión local, en `integration/verity-ecosystem`. Hito 3 dispone de cierre técnico documentado y Hito 4 queda cerrado en su alcance de uso local y versionado de análisis. V2-05 acredita compatibilidad de la evidencia RAG, [dos correcciones de dependencias](specs/verity-ecosystem/hito5-dependency-remediation.md) y [validación técnica de retención](specs/verity-ecosystem/hito5-retention-maintenance.md) en bases desechables; la [CI de `daf891b`](https://github.com/David-LS-Bilbao/verity-news-TFM/actions/runs/46485973250) pasó 11/11 trabajos. V1 sigue siendo la versión desplegada en el VPS IONOS según David. No se ha sustituido producción ni cerrado una candidata 2.0. La [revisión de puertas V2-05](specs/verity-ecosystem/hito5-release-readiness.md) conserva el alcance; la candidata sigue sin congelar por operación, seguridad residual y aceptación.

### Trabajo realizado y evidencia

- Integración local de Verity, lectura MBA y AI Observer privado; autenticación Firebase de staging y aislamiento por roles con evidencia en el [cierre de Hito 3](specs/verity-ecosystem/hito3-closure.md).
- Navegación administrativa y modo invitado implementados. David confirmó los cuatro recorridos planteados y la denegación de Observer a FREE/PREMIUM. El invitado abre la noticia original directamente y recibe una invitación a iniciar sesión para análisis/chat. Esta confirmación inicial precede a la aceptación de la ronda local del 24 de noviembre. [Sesión local](specs/verity-ecosystem/hito4-local-session.md).
- Pruebas acotadas con fuentes reales, extracción Jina, análisis estándar/profundo y cadena de aplicación, con sus límites y correcciones registrados en [resultados de fuentes reales](specs/verity-ecosystem/hito4-real-sources-results.md).
- Copia saneada y auditoría de datos locales de V1: 4.646 metadatos, 176 cuerpos, 64 análisis históricos, 10 fuentes y 8 categorías. Se preparó un corpus separado de calibración/validación, con comprobaciones de acceso actual. Los análisis antiguos no son verdad de referencia ni se importaron indiscriminadamente a V2. [Auditoría](specs/verity-ecosystem/hito4-v1-audit.md) y [corpus](specs/verity-ecosystem/hito4-v1-corpus.md).
- Ajustes de metodología, prompts, parser, fidelidad de citas, modalidad/atribución, proyección por permisos y contabilidad de costes documentados en [correcciones de calibración](specs/verity-ecosystem/hito4-calibration-fixes.md). El último prompt editorial evaluado es 1.3.2; los ensayos directos del cliente no actualizan automáticamente el proceso persistente de UAT.

### Selección estructurada de citas — 21 de noviembre

Implementado el prompt 1.3.0 con catálogo de fragmentos e IDs ligados a la entrada. La IA selecciona referencias y el backend reconstruye las citas originales, conserva espacios/puntuación/Unicode y rechaza referencias inválidas sin rescatar texto libre. Se mantienen API pública y compatibilidad legacy; los IDs no se exponen. **1.737/1.737 pruebas de backend y TypeScript correctos; cobertura del helper nuevo del 100 %**. [Informe, límites y preparación offline](specs/verity-ecosystem/hito4-structured-evidence.md).

La calibración real de 1.3.0 ya se ha realizado: siete respuestas, protocolo 7/7 y quince referencias literales válidas. No se reinició UAT ni se recalificaron cachés anteriores. [Informe detallado de calibración](specs/verity-ecosystem/hito4-calibration-v130.md) y [parámetros reutilizables JSON](specs/verity-ecosystem/calibration/analysis-v130.json).

### Última calibración y controles

El ensayo produjo 7/7 análisis y 6/7 conformes con el protocolo. La revisión editorial provisional obtuvo 1/7 conformes, con críticos en Robots y Peinado. Economía profundo termina en 867/2.200 tokens. El adaptador reconstruye 23 citas literales y descarta un indicador en Peinado porque contiene comillas dentro de la explicación. En Robots retira del resumen la afirmación de autenticidad, con atribución aún insuficiente en dos afirmaciones.

La tanda reservó 0,349408 € y deja 0,803659 € disponibles de los 4 €. Pasaron las 80 pruebas locales del harness de reutilización y calibración. La calidad editorial del prompt queda pendiente pese al cierre posterior del recorrido de uso local. [Informe 1.3.2](specs/verity-ecosystem/hito4-calibration-v132.md) · [Ajustes comprobados en local](specs/verity-ecosystem/hito4-editorial-v132.md).

### Pruebas de interfaz del Hito 4

La ronda en Chromium verificó invitado, MBA, cuentas de staging, análisis guardado por rol, cuota mensual y Observer. La repetición confirmó las correcciones de foco, recuperación y métricas de fuentes parciales. David aceptó el uso de la interfaz local el 24 de noviembre. El 26 de noviembre se cargó la nueva compilación y pasaron 8/8 comprobaciones de estados de versión y actualización, más 4/4 del lanzador. La nueva sesión aislada está disponible con cuentas temporales renovadas y la IA deshabilitada. [Informe y guion de revisión](specs/verity-ecosystem/hito4-ui-validation.md).

### Pendientes

1. Continuar V2-05 sobre la base publicada `67d55ba`: la [auditoría RAG](specs/verity-ecosystem/hito5-rag-provenance.md) ya explica el cambio de hash sin repetir IA, pero no es replay SQL nuevo. Fijar alcance y deudas aceptadas, y ejecutar los gates de la candidata. [Cierre local anterior](specs/verity-ecosystem/hito4-ui-validation.md#cierre-de-la-carga-integrada--26-de-noviembre-de-2026).
2. Reunir un historial más amplio de noticias antes de retomar la calibración. Conservar los hallazgos editoriales como pendientes y mantener cerrada la validación reservada hasta superar la rúbrica y completar la revisión humana.
3. Revisar y consolidar los cambios locales en lotes coherentes, con evidencias y comprobaciones proporcionales sobre la candidata final. Resolver o aceptar explícitamente la deuda aplicable; no cerrar por estos ensayos RAG productivo, retención, presupuesto global o avisos de dependencias.
4. Congelar candidata, realizar revisión y CI sobre su SHA, inventariar V1/VPS y ensayar migración, backup, restauración y retorno. Después, sustitución controlada de V1 y estabilización. No hay despliegue autorizado por esta actualización documental.

El [roadmap vigente](specs/verity-ecosystem/roadmap-v2.0.md), la [matriz de aceptación](specs/verity-ecosystem/v2-acceptance-matrix.md) y el [registro de deuda](specs/verity-ecosystem/technical-debt.md) detallan las puertas. La metodología aportada por David está en [METODOLOGIA_ANALISIS_IA.md](architecture/METODOLOGIA_ANALISIS_IA.md).

## Antecedentes de V1 — hasta febrero de 2026

---

## Actualización Post-Merge Sprint 35 (2026-02-18)

### Estado de features recientes

- ✅ **Sprint 35 - Auto-Ingestion System**: Endpoint público `/api/ingest/trigger` (rate-limited 1 req/5min)
- ✅ **Sprint 35 - Manual Refresh**: Botones de actualización manual en header y sidebar
- ✅ **Sprint 35 - Auto-Trigger Middleware**: Fire-and-forget middleware que dispara ingesta tras 1h inactividad
- ✅ **Sprint 35 - Session Detection**: Hook que detecta entrada/reanudación y actualiza contenido
- ✅ **Sprint 35 - Ingestion Tracker**: Repository con TTL tracking para evitar ingesta excesiva
- ✅ Extracción de texto robusta con Jina (soporte payload anidado `data.content`).
- ✅ Pipeline de limpieza previo al LLM (ruido JSON/HTML/flags internas/IDs).
- ✅ Detección de paywall y bloqueo duro de análisis (`PAYWALL_BLOCKED`).
- ✅ Gate de paywall aplicado también cuando existe cache legacy.
- ✅ Resiliencia Gemini: parseo JSON estricto + 1 intento de JSON repair.
- ✅ UI: estado de error de formato sin contaminar secciones deep.
- ✅ Entitlements deep-analysis + promo codes en endpoints dedicados.

### Tareas reales abiertas (post-merge)

- [ ] Backfill/auditoría de artículos legacy para recalcular `accessStatus` y `analysisBlocked` donde falte. (Suposición razonable)
- [ ] Reducir deuda de nombres legacy en comentarios/tests (referencias antiguas a Chroma). (Suposición razonable)
- [ ] Consolidar documentación histórica para evitar contradicciones entre sprints antiguos y estado actual. (Suposición razonable)

---

## 📊 Estado General del Proyecto

| Área | Tecnología | Estado | Notas |
|------|------------|--------|-------|
| **Frontend** | Next.js 15 + React 19 + Tailwind | ✅ Producción | App Router, React Query, shadcn/ui |
| **Backend** | Express + TypeScript + Prisma | ✅ Producción | Clean Architecture, DI Container |
| **Base de Datos** | PostgreSQL 17 + Prisma ORM | ✅ Producción | Full-Text Search, Migrations |
| **Autenticación** | Firebase Auth + JWT | ✅ Producción | Middleware authenticate/optionalAuth |
| **AI/LLM** | Google Gemini 2.0 Flash | ✅ Producción | Análisis de sesgo, XAI |
| **RAG/Vector DB** | pgvector + Gemini Embeddings | ✅ Producción | Búsqueda semántica |
| **RSS Ingestion** | RSS Parser + Directos | ✅ Producción | 8 fuentes españolas |
| **Observabilidad** | Sentry + Pino Logger | ✅ Producción | Distributed tracing |
| **Testing** | Vitest + Playwright | ✅ QA | Backend blindado, E2E |
| **Accesibilidad** | WCAG 2.1 AA + UNE-EN 301549 | ✅ Parcial | Sprint 19.8 |
| **Geolocalización** | User.location + GPS + Nominatim | ✅ Producción | Sprint 28 (auto-detect + local fix) |

---

## 🗂️ Índice de Sprints

### Producción (✅ Completados)
- [Sprint 35](#sprint-35) - Sistema de Auto-Ingestion con Refresh Manual y Automático (2026-02-18)
- [Sprint 28](#sprint-28) - Geolocalización Automática + Local News Fix (2026-02-12)
- [Sprint 27.3](#sprint-273) - Hotfix Producción + Responsive Móvil (2026-02-11)
- [Sprint 27.2](#sprint-272) - Fix Entretenimiento y Calidad de Ingesta (2026-02-10)
- [Sprint 27.1](#sprint-271) - Security Remediation e Ingest Hardening (2026-02-10)
- [Sprint 27](#sprint-27) - Modelo Freemium y Suscripciones (2026-02-10)
- [Sprint 25](#sprint-25) - AI Prompt Improvements (2026-02-09)
- [Sprint 24](#sprint-24) - AI-Powered Local Source Discovery (2026-02-09)
- [Sprint 23.2](#sprint-232) - Refactor ChromaClient (2026-02-09)
- [Sprint 22](#sprint-22) - UI Cleanup + Smart Search (2026-02-09)
- [Sprint 20](#sprint-20) - Geolocalización + Reestructuración Categorías (2026-02-09)
- [Sprint 19.8](#sprint-198) - Accesibilidad WCAG 2.1 AA (2026-02-09)
- [Sprint 19.6](#sprint-196) - Refinamiento Navegación (2026-02-08)
- [Sprint 19.5](#sprint-195) - Mantenimiento Datos (2026-02-08)
- [Sprint 19.3-19.4](#sprint-193-194) - Búsqueda Robusta + Infinite Scroll (2026-02-07)
- [Sprint 19](#sprint-19) - Waterfall Search Engine (2026-02-06)
- [Sprint 18.3](#sprint-183) - UX Enhancements (2026-01)
- [Sprint 18.2](#sprint-182) - Privacy Fix (2026-01)
- [Sprint 18](#sprint-18) - Multiusuario (2026-01)
- [Sprint 17](#sprint-17) - Cost Optimization (2026-01)
- [Sprint 16](#sprint-16) - Categorías Independientes (2025-12)
- [Sprint 15](#sprint-15) - Observabilidad (2025-12)
- [Sprint 14.5](#sprint-145) - Frontend Polish (2025-12)
- [Sprint 14](#sprint-14) - Seguridad + Refactor (2025-12)
- [Sprint 13](#sprint-13) - Resiliencia Enterprise (2025-11)
- [Sprint 12](#sprint-12) - Testing Frontend (2025-11)
- [Sprint 11](#sprint-11) - Testing Backend (2025-11)
- [Sprint 10](#sprint-10) - Usuarios y Perfiles (2025-11)
- [Sprint 9](#sprint-9) - RSS Auto-Discovery (2025-10)
- [Sprint 8](#sprint-8) - Optimización Costes (2025-10)
- [Sprint 7](#sprint-7) - Chat RAG (2025-10)
- [Sprints 1-6](#sprints-iniciales) - MVP Base (2025-09)

---

## 📋 Sprints Detallados

---

### Sprint 27.3
**Hotfix Producción + Responsive Móvil**
**Fecha**: 2026-02-11 | **Estado**: ✅ Completado

**Objetivo**: Estabilizar deploy en producción (Render/Vercel) y corregir UX en móvil.

**Implementado**:
- ✅ Docker `node:20-slim` + copia de Prisma Client en runner.
- ✅ `node-cron` en dependencias de producción.
- ✅ CORS con lista de dominios (multi-origen).
- ✅ Fallback a `Madrid` si falta `location` en categoría `local`.
- ✅ Sidebar móvil tipo drawer + header responsive con búsqueda full width.
- ✅ Botón de búsqueda con icono en móvil; footer compacto.

**Impacto**:
- 🔒 Despliegue estable sin errores de runtime en Render/Vercel.
- 📱 Experiencia móvil limpia y sin elementos aplastados.

**Docs**: [`docs/sprints/Sprint-27.3-Production-Responsive-Hotfixes.md`](sprints/Sprint-27.3-Production-Responsive-Hotfixes.md)

---

### Sprint 27.2
**Fix Entretenimiento y Calidad de Ingesta**
**Fecha**: 2026-02-10 | **Estado**: ✅ Completado

**Objetivo**: Garantizar que la categoría entretenimiento devuelva contenido real (cine, series, música) y no caiga a "general".

**Implementado**:
- ✅ Alias y keywords de `entretenimiento` en `DirectSpanishRssClient` (mapeo a cultura).
- ✅ Query dedicada en `GoogleNewsRssClient` cuando la categoría es entretenimiento.
- ✅ Mapeo `entretenimiento` → `entertainment` en `NewsAPIClient`.
- ✅ Tests unitarios específicos para el mapeo de entretenimiento.

**Impacto**:
- 🎯 Contenido de entretenimiento consistente en todas las fuentes.
- 🧪 Menos falsos positivos de política/actualidad en esta categoría.

**Docs**: [`docs/sprints/Sprint-27.2-Fix-Entretenimiento.md`](sprints/Sprint-27.2-Fix-Entretenimiento.md)

---
### Sprint 27.1
**Security Remediation e Ingest Hardening**
**Fecha**: 2026-02-10 | **Estado**: ✅ Completado

**Objetivo**: Endurecer endpoints de ingesta, validar queries y externalizar secretos.

**Implementado**:
- ✅ `trust proxy` en Express + CORS permite `x-cron-secret`.
- ✅ Middleware `x-cron-secret` en `/api/ingest/*`.
- ✅ Validación Zod en query params (`search` y `news`).
- ✅ `PROMO_CODES` externalizados en `.env`.
- ✅ `.env.example` con `CRON_SECRET` y `PROMO_CODES`.

**Impacto**:
- 🔐 Ingesta protegida y no expuesta públicamente.
- Validación de entrada consistente en endpoints críticos.

**Docs**: [`docs/sprints/Sprint-27.1-Security-Remediation.md`](sprints/Sprint-27.1-Security-Remediation.md)

---
### Sprint 27
**Modelo Freemium y Gestion de Suscripciones (MVP)**
**Fecha**: 2026-02-10 | **Estado**: ✅ Completado

**Objetivo**: Establecer infraestructura para diferenciar usuarios FREE vs PREMIUM y habilitar upgrade mediante codigos promocionales (MVP).

**Implementado**:
- ✅ Prisma: reemplazo de `UserPlan` por `SubscriptionPlan` (FREE, PREMIUM) + migraciones `add_subscription_plan` y `fix_subscription_naming`.
- ✅ Backend: `SubscriptionController` con endpoints `/api/subscription/redeem` y `/api/subscription/cancel`, validacion Zod y rutas registradas.
- ✅ Sincronizacion de tipos `subscriptionPlan` en auth middleware, controllers, use cases y `QuotaService`.
- ✅ Frontend: `PricingModal` con comparativa de planes, canje de codigo y boton "Gestionar Plan" en perfil.
- ✅ Tests de perfil ajustados para el nuevo plan PREMIUM.

**Impacto**:
- 🔐 Upgrade a PREMIUM sin pasarela de pago (MVP con codigos).
- 🧩 Consistencia de plan en frontend y backend, lista para integraciones futuras.

**Docs**: [`Sprint-27-ENTREGABLES.md`](sprints/Sprint-27-ENTREGABLES.md)

---
### Sprint 25
**AI Prompt Improvements** 🧠
**Fecha**: 2026-02-09 | **Estado**: ✅ Completado

**Objetivo**: Reducir alucinaciones y endurecer la trazabilidad de respuestas IA tanto en análisis de artículos como en el chat RAG y el modo grounding.

**Implementado**:
- ✅ Prompt `analysis.prompt.ts` (v5) con Evidence-Based Scoring: fiabilidad ligada a citas verificables, explicación obligatoria del sesgo y límite de razonamiento interno (300 chars).
- ✅ Prompt `rag-chat.prompt.ts` (v5) con estrategia Zero Hallucination: persona de analista, límite de 150 palabras, frases obligatoriamente citadas `[x]` y mensaje estándar cuando falta contexto.
- ✅ Prompt `grounding-chat.prompt.ts` (v2) con persona periodística que prioriza fuentes oficiales y expone versiones contradictorias.
- ✅ Scripts `verify-analysis-rules.ts` y `verify-rag-rules.ts` para testear prompts (covers opinión vs. artículo factual y escenario “trap” sin contexto).

**Impacto**:
- 🔐 Scores de fiabilidad ya no superan 80 sin evidencia explícita; los artículos puramente opinativos caen <40.
- 🛡️ El chat RAG admite incertidumbre cuando no hay datos y documenta cada afirmación con citas del contexto recuperado.
- 📊 Nueva base para monitorear distribución de reliabilityScore y tasa de “No hay información suficiente”.

**Docs**: [`docs/sprints/Sprint-25-AI-Prompt-Improvements.md`](sprints/Sprint-25-AI-Prompt-Improvements.md)

---

### Sprint 24
**AI-Powered Local Source Discovery + Multi-Source Ingestion** 🛰️
**Fecha**: 2026-02-09 | **Estado**: ✅ Completado

**Objetivo**: Automatizar la detección de fuentes locales y enriquecer la ingesta con múltiples RSS validados para temas “Local”.

**Implementado**:
- ✅ Nuevo modelo Prisma `Source` (UUID, location index, reliability) + migración `add_source_model`.
- ✅ Servicio `LocalSourceDiscoveryService`: consulta previa en BD, prompt Gemini `buildLocationSourcesPrompt`, validación RSS con timeout y upsert automático.
- ✅ Refactor `IngestNewsUseCase`: estrategia híbrida (fuentes locales + Google News), `fetchFromLocalSource`, `Promise.all` y fallback resiliente.
- ✅ Método `discoverLocalSources` en `GeminiClient` con retries y trazas Sentry + script `scripts/test-local-full-flow.ts` para validar E2E.
- ✅ Ajustes DI y schema HTTP para admitir categoría `local` + pruebas 24.2 con RSS Smart Probing (100% feeds válidos).

**Impacto**:
- 🌍 Descubrimiento autónomo de medios locales por ciudad, con cacheo para ahorrar tokens.
- 📰 Ingesta local siempre retorna contenido: si los RSS fallan se activa Google News sin cortar la experiencia.
- 📈 Preparado para panel de fuentes y health-checks futuros (reliability, isActive).

**Docs**: [`Sprint-24-ENTREGABLES.md`](sprints/Sprint-24-ENTREGABLES.md)

---

### Sprint 23.2
**Refactorización ChromaClient - URL Nativa** 🧱
**Fecha**: 2026-02-09 | **Estado**: ✅ Completado

**Objetivo**: Eliminar el parámetro deprecado `path` del SDK de Chroma y robustecer la configuración de conexión.

**Implementado**:
- ✅ Constructor de `ChromaClient` ahora usa `new URL()` (RFC 3986), valida formato y almacena `parsedUrl`.
- ✅ Extracción segura de `host` y `port` con defaults (80/443) e impresión clara `host:port`.
- ✅ Errores de configuración detallados cuando la URL es inválida.
- ✅ Compatibilidad con IPv6 y despliegues HTTPS sin cambios manuales.

**Impacto**:
- ⚙️ Backend arranca sin warnings y queda alineado con el API moderno de ChromaDB.
- 🛡️ Se evita spoofing/inyección al parsear URLs y se mejora la DX con IntelliSense (tipo `URL`).

**Docs**: [`docs/sprints/Sprint-23.2-ChromaClient-Refactor.md`](sprints/Sprint-23.2-ChromaClient-Refactor.md)

---

### Sprint 22
**UI Cleanup + Smart Search con Keywords** 🎨🔍
**Fecha**: 2026-02-09 | **Estado**: ✅ Completado

**Objetivo**: Simplificar navegación, garantizar feeds con contenido y mejorar las consultas a fuentes externas con keywords inteligentes.

**Implementado**:
- ✅ Eliminación total de `CategoryPills`, sidebar como única navegación, parámetro `?topic=` y títulos dinámicos con Suspense boundary (`app/page.tsx`).
- ✅ Auto-fill en `NewsController`: si una categoría está vacía, dispara ingesta on-demand (incluido caso especial `ciencia-tecnologia`).
- ✅ Migración de tipos (`CategoryId` ➜ `string`) en hooks y stores para permitir nuevos topics.
- ✅ Diccionario `TOPIC_QUERIES` + `getSmartQuery()` en `IngestNewsUseCase` para enviar consultas OR específicas por tema.
- ✅ Fijado `theme-provider` + mejoras menores en perfil/localización.

**Impacto**:
- 📚 100% de categorías muestran contenido (auto-ingesta + fallback).
- 🚀 Hasta 5× más artículos por topic gracias a keywords OR.
- 🧭 Navegación coherente y sin duplicidades (solo sidebar).

**Docs**: [`docs/sprints/Sprint-22-UI-Cleanup-Smart-Search.md`](sprints/Sprint-22-UI-Cleanup-Smart-Search.md)

---

### Sprint 20
**Geolocalización + Reestructuración de Categorías** 🌍
**Fecha**: 2026-02-09 | **Estado**: ✅ Fase 1 Completada

**Objetivo**: Preparar infraestructura para noticias geolocalizadas y categorías unificadas.

**Implementado**:
- ✅ Campo `User.location` (String opcional: "Madrid, España")
- ✅ Modelo `Topic` con 8 categorías unificadas
- ✅ Migración BD: `add_location_and_topics`
- ✅ Seed con 8 temas (España, Internacional, Local, Economía, Ciencia y Tecnología, Entretenimiento, Deportes, Salud)
- ✅ Fusión: "Ciencia" + "Tecnología" → "Ciencia y Tecnología"
- ✅ Nueva categoría: "Local" (preparada para geolocalización)

**Pendiente (Fases 2 y 3)**:
- 🔄 Backend API: TopicRepository, GetAllTopics, TopicController
- 🔄 Frontend: TopicSelector, LocationPicker, routing con slugs

**Docs**: [`Sprint-20-Geolocalizacion-Topics.md`](sprints/Sprint-20-Geolocalizacion-Topics.md)

---

### Sprint 19.8
**Accesibilidad (WCAG 2.1 AA + UNE-EN 301549)** ♿
**Fecha**: 2026-02-09 | **Estado**: ✅ Completado

**Objetivo**: Cumplir normativa española de accesibilidad (Ley 11/2023, RD 1112/2018).

**Implementado**:
- ✅ Ancho de lectura configurable (4 niveles: 600px-full) para dislexia
- ✅ Componente `AccessibleToggle` WCAG-compliant (ARIA completo)
- ✅ Página `/accesibilidad` - Declaración oficial legal
- ✅ **FIX CRÍTICO**: ThemeProvider configurado (tema ahora funciona)
- ✅ Navegación por teclado completa
- ✅ Foco visible (ring-offset)
- ✅ Contraste 4.5:1 (WCAG AA)

**Cumplimiento**:
- ✅ WCAG 2.1 AA: ~85% (1.4.3, 1.4.4, 2.1.1, 2.3.3, 2.4.7, 4.1.2)
- ✅ UNE-EN 301549: Requisitos 9.x cumplidos
- ✅ RD 1112/2018: Declaración + procedimiento

**Docs**: [`Sprint-19.8-Accesibilidad.md`](sprints/Sprint-19.8-Accesibilidad.md)

---

### Sprint 19.6
**Refinamiento de Navegación y Usabilidad** 🎨
**Fecha**: 2026-02-08 | **Estado**: ✅ Completado

**Objetivo**: Mejorar UX de navegación y acceso a funciones.

**Implementado**:
- ✅ Sidebar rediseñado con pestaña lateral colapsable
- ✅ Icono de bot personalizado en ambos chats
- ✅ Limpieza visual de componentes
- ✅ Mejor accesibilidad a funciones principales

**Docs**: [`Sprint-19.6.md`](sprints/Sprint-19.6.md)

---

### Sprint 19.5
**Mantenimiento de Datos y Separadores** 📅
**Fecha**: 2026-02-08 | **Estado**: ✅ Completado

**Objetivo**: Limpieza de datos y mejora visual de timeline.

**Implementado**:
- ✅ Separadores de fecha en listado de noticias ("Hoy", "Ayer", "DD/MM/YYYY")
- ✅ Script de limpieza de artículos antiguos
- ✅ Mantenimiento automático de BD

**Docs**: [`Sprint-19.5.md`](sprints/Sprint-19.5.md)

---

### Sprint 19.3-19.4
**Búsqueda Robusta + Infinite Scroll** 🔍📜
**Fecha**: 2026-02-07 | **Estado**: ✅ Completado

**Objetivo**: Mejorar búsqueda con tokenización y eliminar paginación.

**Sprint 19.3 - Búsqueda Robusta**:
- ✅ Tokenización multi-término ("inundaciones andalucia" → 2 tokens)
- ✅ Búsqueda accent-insensitive (normalización NFD)
- ✅ Generación de variantes con acentos
- ✅ Lógica AND: todos los términos deben estar presentes

**Sprint 19.4 - Infinite Scroll**:
- ✅ `useNewsInfinite` con `useInfiniteQuery`
- ✅ Integración con `react-intersection-observer`
- ✅ Paginación dinámica (offset-based)
- ✅ Compatible con autenticación per-user

**Docs**: [`Sprint-19.3-20.md`](sprints/Sprint-19.3-20.md)

---

### Sprint 19
**Waterfall Search Engine** 🔍⚡
**Fecha**: 2026-02-06 | **Estado**: ✅ Completado

**Objetivo**: Sistema de búsqueda de 3 niveles con estrategia cascada.

**Arquitectura**:
- **LEVEL 1**: PostgreSQL Full-Text Search + LIKE fallback (< 500ms)
- **LEVEL 2**: Ingesta reactiva RSS + retry (8s timeout)
- **LEVEL 3**: Sugerencia Google News (0% resultados vacíos)

**Implementado**:
- ✅ Backend: Waterfall controller con 3 niveles
- ✅ Frontend: Debounce 500ms + loading states
- ✅ Página `/search` con badges de nivel
- ✅ Per-user enrichment (favoritos)
- ✅ Cache 5 min en React Query

**Métricas**:
- Velocidad LEVEL 1: 47-150ms
- Tasa de éxito: 100% (siempre ofrece alternativa)
- Reducción llamadas API: 80%+ (debounce)

**Docs**: [`SPRINT_19.md`](sprints/SPRINT_19.md)

---

### Sprint 18.3
**UX Enhancements** ✨
**Fecha**: 2026-01 | **Estado**: ✅ Completado

**Objetivo**: Mejorar percepción de valor de AI y diversidad de fuentes.

**Implementado**:
- ✅ **Artificial Reveal**: Delay 1.8s cuando análisis pre-cargado (simula procesamiento AI)
- ✅ **Round Robin**: Backend interleaves fuentes para evitar "clumping"
- ✅ **Cards Hide Analysis**: Dashboard no muestra preview de análisis

**Docs**: [`SPRINT_18.3_UX_ENHANCEMENTS.md`](sprints/SPRINT_18.3_UX_ENHANCEMENTS.md)

---

### Sprint 18.2
**Privacy Fix - Analysis Unlocked** 🔒
**Fecha**: 2026-01 | **Estado**: ✅ Completado

**Objetivo**: Separar conceptos "Favorito" vs "Análisis Desbloqueado".

**Implementado**:
- ✅ Campo `Favorite.unlockedAnalysis` (Boolean, default: false)
- ✅ Masking: Si `unlockedAnalysis: false`, oculta `analysis`, `summary`, `biasScore`
- ✅ Signal: `hasAnalysis` indica si existe caché global
- ✅ Repository: `getUserUnlockedArticleIds()` para filtrado
- ✅ Privacy estricta: Solo ven análisis los que lo solicitaron explícitamente

**Docs**: [`SPRINT_18.2_FAVORITE_UNLOCK_FIX.md`](sprints/SPRINT_18.2_FAVORITE_UNLOCK_FIX.md)

---

### Sprint 18
**Multiusuario + Per-User Favorites** 👥
**Fecha**: 2026-01 | **Estado**: ✅ Completado

**Objetivo**: Sistema de favoritos por usuario (no global).

**Implementado**:
- ✅ Tabla `Favorite(userId, articleId)` - Junction table con composite PK
- ✅ Deprecado: `Article.isFavorite` (era global)
- ✅ Routes: `PATCH /favorite` con `authenticate`, GET con `optionalAuthenticate`
- ✅ Frontend: Todos los endpoints pasan token para enrichment
- ✅ Auto-favorite al analizar artículo

**Docs**: [`SPRINT_18_PRIVACY_MULTIUSER.md`](sprints/SPRINT_18_PRIVACY_MULTIUSER.md)

---

### Sprint 17
**Cost Optimization** 💰
**Fecha**: 2026-01 | **Estado**: ✅ Completado

**Objetivo**: Reducir costes de Gemini API.

**Implementado**:
- ✅ Global analysis cache: Si `article.isAnalyzed`, retorna caché (no llama Gemini)
- ✅ Smart Ingestion: TTL 1-hora antes de auto-ingesta
- ✅ Frontend fake delay: 2s mínimo para UX (aunque caché sea instantáneo)
- ✅ Reducción estimada: 60-70% en llamadas API

**Docs**: [`SPRINT_17_COST_OPTIMIZATION.md`](sprints/SPRINT_17_COST_OPTIMIZATION.md)

---

### Sprint 16
**Categorías Independientes + Sistema Robusto** 📰
**Fecha**: 2025-12 | **Estado**: ✅ Completado

**Objetivo**: Ingesta por categoría y sistema resiliente.

**Implementado**:
- ✅ Ingesta RSS por categoría (general, economía, deportes, tecnología, ciencia, política, internacional)
- ✅ TTL inteligente: 1 hora entre ingestas
- ✅ Auto-refresh en navegación entre categorías
- ✅ Deduplicación por URL
- ✅ Error handling robusto

**Fixes Aplicados**:
- ✅ Fix duplicados (Sprint 16.1)
- ✅ Fix double-click análisis (Sprint 16.2)
- ✅ Fix fetch error (Sprint 16.3)

**Docs**:
- [`SPRINT_16_UX_POLISH_FRESHNESS.md`](sprints/SPRINT_16_UX_POLISH_FRESHNESS.md)
- [`SPRINT_16_FIX_DUPLICADOS_RESUMEN.md`](sprints/SPRINT_16_FIX_DUPLICADOS_RESUMEN.md)

---

### Sprint 15
**Observabilidad & Analytics** 👁️📊
**Fecha**: 2025-12 | **Estado**: ✅ Completado

**Objetivo**: "Ojos en Producción" con Sentry + Distributed Tracing.

**Implementado**:
- ✅ Sentry integrado en backend + frontend
- ✅ Pino logger con transporte Sentry
- ✅ Distributed tracing: HTTP → Gemini → Database
- ✅ Custom metrics y breadcrumbs
- ✅ Source maps para debugging

**Docs**:
- [`SPRINT_15_SENTRY_SETUP.md`](sprints/SPRINT_15_SENTRY_SETUP.md)
- [`SPRINT_15_PASO_3_DISTRIBUTED_TRACING.md`](sprints/SPRINT_15_PASO_3_DISTRIBUTED_TRACING.md)

---

### Sprint 14.5
**Frontend Polish & Robustness** 🛡️🎨
**Fecha**: 2025-12 | **Estado**: ✅ Completado

**Objetivo**: Pulir frontend y añadir manejo de errores.

**Implementado**:
- ✅ Zustand para estado de perfil
- ✅ Error boundaries globales
- ✅ Loading states consistentes
- ✅ Toast notifications (sonner)
- ✅ Retry logic en mutaciones

**Docs**: [`SPRINT_14_5_FRONTEND_POLISH.md`](refactors/SPRINT_14_5_FRONTEND_POLISH.md)

---

### Sprint 14
**Auditoría de Seguridad + Refactor** 🔒🔧
**Fecha**: 2025-12 | **Estado**: ✅ Completado

**Objetivo**: Blindar backend y refactorizar código crítico.

**Implementado**:
- ✅ Validación Zod en todos los endpoints
- ✅ Rate limiting (express-rate-limit)
- ✅ Helmet para headers de seguridad
- ✅ JWT validation en middleware
- ✅ Input sanitization
- ✅ Refactor de endpoints críticos

**Fixes Bloqueantes**:
- Sprint 14.1: Security XSS/Injection
- Sprint 14.2: Refactor dependencies
- Sprint 14.3: Security CSRF
- Sprint 14.4: RAG format fix

**Docs**: [`SPRINT_14_CONSOLIDADO.md`](refactors/SPRINT_14_CONSOLIDADO.md)

---

### Sprint 13
**Resiliencia Enterprise** 🛡️📊
**Fecha**: 2025-11 | **Estado**: ✅ Completado

**Objetivo**: Preparar para producción con resiliencia y monitoreo.

**Implementado**:
- ✅ Health check endpoint (`/health`)
- ✅ Readiness/Liveness probes
- ✅ Graceful shutdown
- ✅ Connection pooling
- ✅ Circuit breakers
- ✅ Retry policies
- ✅ Logging estructurado (Pino)

**Sub-sprints**:
- 13.1: Botón Refresh News
- 13.2: HealthController
- 13.3: Refactor Backend TDD
- 13.4: Refactor Frontend
- 13.5: XAI + Optimización Prompts
- 13.6: Refactor Prompts
- 13.7: Optimización UX

---

### Sprint 12
**Testing Frontend + Auto-Logout** 🎯
**Fecha**: 2025-11 | **Estado**: ✅ Completado

**Objetivo**: Completar ciclo de testing y mejorar seguridad.

**Implementado**:
- ✅ Tests unitarios frontend (React Testing Library)
- ✅ Auto-logout en 401 (interceptor Axios)
- ✅ Toast notifications para errores
- ✅ Refresh token handling

---

### Sprint 11
**Suite de Testing Backend** 🛡️
**Fecha**: 2025-11 | **Estado**: ✅ Completado

**Objetivo**: Backend blindado con testing completo.

**Implementado**:
- ✅ Vitest configurado
- ✅ Tests unitarios (80%+ cobertura)
- ✅ Tests de integración
- ✅ Mocks de Prisma y Gemini
- ✅ CI/CD ready

**Docs**: [`TESTS_SPRINT_11_QA.md`](refactors/TESTS_SPRINT_11_QA.md)

---

### Sprint 10
**Usuarios, Perfiles y Motor Optimizado** 👤
**Fecha**: 2025-11 | **Estado**: ✅ Completado

**Implementado**:
- ✅ Modelo User con Firebase Auth
- ✅ Perfiles de usuario
- ✅ Página `/profile`
- ✅ Dashboard personalizado
- ✅ Optimización motor análisis

---

### Sprint 9
**Gestor de Fuentes RSS con Auto-Discovery** 📡
**Fecha**: 2025-10 | **Estado**: ✅ Completado

**Implementado**:
- ✅ Auto-discovery de feeds RSS
- ✅ Parser RSS robusto
- ✅ Gestión de fuentes
- ✅ Ingesta automática

---

### Sprint 8
**Optimización de Costes Gemini** 💰
**Fecha**: 2025-10 | **Estado**: ✅ Completado

**Implementado**:
- ✅ Token taximeter (contador de tokens)
- ✅ Tests de carga con k6
- ✅ Optimización de prompts
- ✅ Caché de análisis

---

### Sprint 7
**Chat RAG con Gemini** 💬
**Fecha**: 2025-10 | **Estado**: ✅ Completado

**Implementado**:
- ✅ Sistema RAG con ChromaDB
- ✅ Chat conversacional
- ✅ Embeddings con Gemini
- ✅ Búsqueda semántica
- ✅ Auto-favoritos

---

### Sprints Iniciales
**MVP Base (Sprints 1-6)** 🚀
**Fecha**: 2025-09 | **Estado**: ✅ Completado

**Implementado**:
- ✅ Arquitectura hexagonal
- ✅ CRUD artículos
- ✅ Ingesta RSS básica
- ✅ Análisis con Gemini
- ✅ Frontend básico
- ✅ Autenticación Firebase

---

## 🏗️ Arquitectura Actual

### Backend (Clean Architecture)
```
backend/src/
├── domain/
│   ├── entities/          # NewsArticle, User, Topic
│   ├── repositories/      # Interfaces
│   └── value-objects/
├── application/
│   └── use-cases/         # Lógica de negocio
├── infrastructure/
│   ├── persistence/       # Prisma repositories
│   ├── external/          # Gemini, pgvector, RSS/Jina
│   ├── http/              # Controllers, routes, middleware
│   └── config/            # DependencyContainer
└── index.ts
```

### Frontend (Next.js App Router)
```
frontend/
├── app/                   # Pages (App Router)
├── components/            # UI components
├── hooks/                 # Custom hooks (React Query)
├── lib/                   # API clients
└── context/               # Auth, Theme
```

### Base de Datos
```
PostgreSQL 17
├── users (Firebase UID, location, preferences)
├── articles (noticias + embeddings)
├── favorites (userId + articleId + unlockedAnalysis)
├── topics (Sprint 20: categorías unificadas)
├── search_history
├── chats + messages
└── ingest_metadata
```

---

## 📦 Stack Tecnológico

### Backend
- **Runtime**: Node.js 20+
- **Framework**: Express 5
- **Language**: TypeScript 5.9
- **ORM**: Prisma 7.3
- **Database**: PostgreSQL 17 (con adapter PrismaPg)
- **Auth**: Firebase Admin SDK
- **AI**: Google Gemini 2.0 Flash
- **Vector DB**: pgvector (PostgreSQL extension)
- **Logger**: Pino 10
- **Monitoring**: Sentry
- **Testing**: Vitest

### Frontend
- **Framework**: Next.js 15 (App Router)
- **UI Library**: React 19
- **Styling**: Tailwind CSS + shadcn/ui
- **State**: React Query 5 + Zustand
- **Auth**: Firebase Auth (Client SDK)
- **Testing**: Playwright (E2E)

### DevOps
- **Version Control**: Git + GitHub
- **CI/CD**: GitHub Actions (ready)
- **Monitoring**: Sentry
- **Logs**: Pino + Sentry transport

---

## 🔑 Conceptos Clave del Proyecto

### 1. Clean Architecture (Hexagonal)
- **Domain**: Entidades puras, sin dependencias externas
- **Application**: Use cases con lógica de negocio
- **Infrastructure**: Implementaciones concretas (Prisma, Gemini, etc.)
- **DI Container**: Singleton en `dependencies.ts`

### 2. Per-User Features
- **Favorites**: Junction table `Favorite(userId, articleId)`
- **Analysis Privacy**: Campo `unlockedAnalysis` para control de acceso
- **Search History**: Por usuario
- **Chat**: Conversaciones privadas

### 3. AI Analysis
- **Modelo**: Gemini 2.0 Flash
- **Cache Global**: `article.isAnalyzed` evita re-análisis
- **XAI**: Campo `internalReasoning` para auditoría (no enviado al cliente)
- **Cost Optimization**: TTL inteligente + caché

### 4. Search Strategy
- **Waterfall 3 niveles**: DB → RSS → Google News
- **Tokenización**: Multi-término accent-insensitive
- **Full-Text Search**: PostgreSQL con fallback LIKE

### 5. Accesibilidad
- **WCAG 2.1 AA**: ~85% cumplimiento
- **UNE-EN 301549**: Requisitos europeos
- **RD 1112/2018**: Normativa española
- **Declaración**: `/accesibilidad`

### 6. Categorías (Sprint 20)
- **Modelo Topic**: Categorías dinámicas con slugs
- **8 Temas**: España, Internacional, Local, Economía, Ciencia y Tecnología, Entretenimiento, Deportes, Salud
- **Geolocalización**: Campo `User.location` para noticias locales

---

## 📈 Métricas de Calidad

| Métrica | Objetivo | Actual | Estado |
|---------|----------|--------|--------|
| **Cobertura Backend** | > 80% | ~85% | ✅ |
| **Cobertura Frontend** | > 70% | ~60% | 🔄 |
| **Lighthouse Performance** | > 90 | ~92 | ✅ |
| **Lighthouse Accessibility** | > 95 | ~88 | 🔄 |
| **Tiempo Búsqueda LEVEL 1** | < 500ms | 47-150ms | ✅ |
| **Uptime Backend** | > 99% | N/A | - |
| **WCAG 2.1 AA** | 100% | ~85% | 🔄 |

---

## 🚀 Roadmap Futuro

### Corto plazo (pre-main)
- [ ] Backfill de artículos legacy para estado de acceso (`paywall/restricted/public`). (Suposición razonable)
- [ ] Homogeneizar copy/error handling en frontend para códigos API (`422/403/401`). (Suposición razonable)
- [ ] Reducir referencias históricas a componentes legacy en docs/tests. (Suposición razonable)

### Medio plazo
- [ ] Observabilidad de calidad de input (`inputQuality`, `textSource`) en panel interno. (Suposición razonable)
- [ ] Alertas sobre tasa de `formatError` y fallos de extractor. (Suposición razonable)
- [ ] Política de reanálisis controlada para cache legacy. (Suposición razonable)

### Largo plazo
- [ ] Integración de billing real manteniendo contrato de `entitlements`. (Suposición razonable)
- [ ] Mejoras de explainability y auditoría sobre citas/claims. (Suposición razonable)

---

## 📚 Documentación Adicional

### Diagramas
- Arquitectura Hexagonal (referencia histórica no incluida)
- Secuencia de Análisis (referencia histórica no incluida)
- ER Base de Datos (referencia histórica no incluida)

### Guías Técnicas
- [Estructura del Proyecto](./ESTRUCTURA_PROYECTO.md)
- [API Interceptor](./architecture/API_INTERCEPTOR.md)
- [Smart Ingestion](./architecture/SMART_INGESTION.md)
- [Calidad y Testing](./CALIDAD.md)

### Memoria TFM
- [MemoriaTFM.md](./MemoriaTFM.md) - Documento completo del proyecto

---

## 🔗 Enlaces Rápidos

- **Frontend**: `http://localhost:3001`
- **Backend**: `http://localhost:3000`
- **API Docs**: `http://localhost:3000/api/health`
- **Prisma Studio**: `npx prisma studio`
- **Sentry**: [Panel de monitoreo](https://sentry.io)

---

## 👥 Equipo

- **David** - Full Stack Developer
- **Claude Sonnet 4.5** - AI Assistant & Code Review

---

## 📝 Notas de Migración

### Si migras a nuevo entorno:

1. **Backend**:
```bash
cd backend
npm install
cp .env.example .env  # Configurar variables
npx prisma generate
npx prisma migrate deploy
npx prisma db seed
npm run dev
```

2. **Frontend**:
```bash
cd frontend
npm install
cp .env.example .env.local  # Configurar variables
npm run dev
```

3. **PostgreSQL**:
- Crear base de datos `verity_news`
- Puerto: 5433 (configurable en .env)

4. **Firebase**:
- Configurar proyecto Firebase
- Obtener credenciales (Admin SDK + Client)

5. **Gemini API**:
- Obtener API Key de Google AI Studio

6. **ChromaDB**:
- Instalar localmente o usar Docker
- Puerto: 8000 (default)

---

## Sprint 35

**Fecha**: 2026-02-18
**Objetivo**: Sistema de auto-ingestion con triggers manuales y automáticos

### Implementación

**Backend**:
- ✅ Endpoint público `/api/ingest/trigger` (POST) sin necesidad de CRON_SECRET
- ✅ Rate limiter multi-capa: endpoint (1/5min), middleware (1/1h), cliente (5min)
- ✅ `IngestionTrackerRepository` para tracking de última ingesta
- ✅ `createAutoIngestMiddleware` con patrón fire-and-forget (non-blocking)
- ✅ Integrado en Express server con threshold de 60 minutos
- ✅ 19 tests nuevos (TDD Red-Green-Refactor): ingestion tracker, middleware, routes

**Frontend**:
- ✅ `RefreshSourcesButton` componente con cooldown de 5 minutos
- ✅ Integrado en header (icono) y sidebar (botón "Actualizar Todo")
- ✅ `useAutoIngest` hook que detecta entrada/reanudación de sesión
- ✅ `AutoIngestProvider` wrapper para integración en layout
- ✅ Actualizado `useGlobalRefresh` para usar endpoint público (fix 401/404)

**Tests**:
- ✅ 708/711 tests pasando (19/19 específicos de Sprint 35)
- ✅ TypeScript sin errores en backend y frontend
- ✅ Docker build validado pre-merge

### Beneficios

- **UX**: Usuarios pueden refrescar fuentes manualmente sin esperar al auto-trigger
- **Seguridad**: No requiere CRON_SECRET en frontend (endpoint protegido por rate limiter)
- **Performance**: Middleware non-blocking (fire-and-forget) no afecta latencia de requests
- **Automatización**: Contenido siempre fresco con ingesta automática cada hora

### Commits

- `8a72d36` - Implementación inicial (backend + frontend + tests)
- `5e86a2a` - Fix: frontend usando endpoint público en lugar de /api/ingest/all
- `d97dd4d` - Merge a main con 963 líneas añadidas

---

**Última revisión**: 2026-02-18
**Versión del documento**: 2.3 (Actualizado Sprint 35)



