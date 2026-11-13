# Backlog único de auditoría v2.0

Fecha: 2026-11-13. Base65f1df4. Estado: 16 incidencias nuevas abiertas (12 P1, 4 P2); ningún P0 confirmado. Son defectos del código local, con el tipo de evidencia indicado; no se afirma explotación en producción. Las cuatro deudas previas se conservan aparte y no se cuentan otra vez. Este backlog será la fuente única para seguimiento de los hallazgos de V2-01.

Cada cierre debe añadir responsable concreto, commit, pruebas ejecutadas y resultado de repetición. No se han aplicado correcciones en esta auditoría. [Informe](v2-audit.md), [matriz AC](v2-acceptance-matrix.md) y [evidencia saneada](../../../tests/harness/results/v2-audit-v1.summary.json).

## Asignación revisada de implementación

Revisión de planificación basada en136fb35; ningún estado de incidencia cambia. El orden anterior queda sustituido por la revisión2 del [roadmap maestro](roadmap-v2.0.md). Primero V2-02A fija contratos y casos de regresión; después:

| Lote | Incidencias | Dependencia de cierre |
| --- | --- | --- |
| V2-02B Identidad/exposición servidor | AUD001/005/011. | DTO, derechos y sesión acordados en 02A. |
| V2-02C Estado cliente/acción admin | AUD002/003/004/009. | Contrato 02A y coordinación con 02B; aislamiento A→anónimo→B. |
| V2-02D Integridad/arranque seguro | AUD010/012; QA-03-local. | Debe preceder al arranque estándar de integración; puede avanzar en archivos independientes junto a 02B/C. |
| V2-02E Consumo | AUD006/007/008/015. | Contador/periodo y reserva atómica definidos; coordinar TD-OPS-002. |
| V2-02F Resiliencia/uso | AUD013/014/016. | Contratos y límites conservados; P2 no se aplazan automáticamente. |

RAG R1/R2 y operación O1/O2 tienen puertas explícitas en el roadmap; no son trabajo indefinidamente aplazado. QA-02 y las regresiones acompañan a cada lote; QA-01 se consolida antes de la aceptación formal de David. La ejecución local posterior fue autorizada: ver [informe de correcciones y validación](v2-local-validation.md). Este registro conserva la reproducción histórica y añade el estado posterior sin sustituir la evidencia original.

## Índice

| ID | Prioridad | Incidencia | Responsable de área |
| --- | --- | --- | --- |
| V2-AUD-001 | P1 | Búsqueda semántica pública entrega análisis y razonamiento interno | Verity backend |
| V2-AUD-002 | P1 | Detalle y búsqueda reutilizan caché entre identidades | Frontend |
| V2-AUD-003 | P1 | La persistencia global incluye consultas administrativas | Frontend/Observer |
| V2-AUD-004 | P1 | Una respuesta de perfil anterior puede reemplazar el estado de la nueva sesión | Frontend |
| V2-AUD-005 | P1 | La sesión ordinaria no comprueba revocación ni cuenta actual | Verity backend |
| V2-AUD-006 | P1 | La cuota de análisis usa contador y periodo incoherentes | Verity backend |
| V2-AUD-007 | P1 | Los dos chats omiten comprobar su cuota de mensajes | Verity backend |
| V2-AUD-008 | P1 | Los contadores de consumo pierden incrementos concurrentes | Verity backend |
| V2-AUD-009 | P1 | Actualizar fuentes no envía la credencial administrativa | Frontend |
| V2-AUD-010 | P2 | Endurecimiento defensivo ante rechazo de observabilidad | MBA backend |
| V2-AUD-011 | P1 | Rutas públicas MBA devuelven diagnóstico y respuesta cruda | MBA backend |
| V2-AUD-012 | P1 | La limpieza puede borrar un favorito creado después de su consulta | Verity backend/operación |
| V2-AUD-013 | P2 | Una fuente Observer con contrato inválido elimina el resultado sano | Proxy/Observer |
| V2-AUD-014 | P2 | Los lotes de 500 no alcanzan artículos antiguos pendientes | MBA backend |
| V2-AUD-015 | P2 | El consumo del usuario muestra el agregado global del proceso | Verity backend |
| V2-AUD-016 | P2 | Un fallo de perfil deja una página vacía sin recuperación persistente | Frontend |

## V2-AUD-001 — Búsqueda semántica pública entrega análisis y razonamiento interno

Prioridad: P1. Estado: corrección local implementada; cierre de calidad/integración en [informe](v2-local-validation.md). Área: Verity backend. Criterios: AC01, AC14.

Evidencia: controlador real con dependencias ficticias en memoria. Fuentes: [search.routes.ts:13](../../../backend/src/infrastructure/http/routes/search.routes.ts#L13), [search.controller.ts:75](../../../backend/src/infrastructure/http/controllers/search.controller.ts#L75), [news-article.entity.ts:267](../../../backend/src/domain/entities/news-article.entity.ts#L267).

Reproducción/condición: Consultar /api/search sin sesión con un resultado cuyo análisis contiene campos internos.

Resultado observado: El controlador devuelve analysis completo; la sonda anónima devuelve200 y conserva internal_reasoning. La vía normal de noticias sí aplica enmascarado.

Cierre requerido: Unificar DTO público/privado y derechos de desbloqueo. Probar anónimo, usuario no autorizado y autorizado, descartando campos internos en todas las vías; revisar tests que actualmente esperan el análisis completo.

## V2-AUD-002 — Detalle y búsqueda reutilizan caché entre identidades

Prioridad: P1. Estado: corrección local implementada; cierre de calidad/integración en [informe](v2-local-validation.md). Área: Frontend. Criterios: AC01, AC14.

Evidencia: QueryClient instalado en memoria + seguimiento de hooks. Fuentes: [useArticle.ts:21](../../../frontend/hooks/useArticle.ts#L21), [useNewsSearch.ts:57](../../../frontend/hooks/useNewsSearch.ts#L57), [AuthContext.tsx:147](../../../frontend/context/AuthContext.tsx#L147).

Reproducción/condición: A carga una respuesta personalizada; logout y acceso B/anónimo con el mismo artículo o consulta dentro del staleTime.

Resultado observado: Las claves omiten UID y logout no purga consultas; QueryClient conserva el marcador ficticio A y no invoca la consulta B. No se ha reproducido aún el recorrido completo en navegador.

Cierre requerido: Claves y estado vinculados a identidad; cancelar/purgar consultas privadas al cambiar sesión. Regresión A→anónimo→B con caché caliente y respuesta tardía; comprobar datos y almacenamiento.

## V2-AUD-003 — La persistencia global incluye consultas administrativas

Prioridad: P1. Estado: corrección local implementada; cierre de calidad/integración en [informe](v2-local-validation.md). Área: Frontend/Observer. Criterios: AC03, AC14.

Evidencia: dehydrate real en memoria + configuración de persistencia. Fuentes: [query-provider.tsx:40](../../../frontend/components/providers/query-provider.tsx#L40), [query-provider.tsx:143](../../../frontend/components/providers/query-provider.tsx#L143), [useAiUsage.ts:27](../../../frontend/hooks/useAiUsage.ts#L27).

Reproducción/condición: Un administrador abre Observer y la consulta exitosa sigue montada al persistirse el cliente; cierre abrupto.

Resultado observado: La persistencia24h usa una clave común y carece de allowlist; dehydrate incluye la consulta admin aun con gcTime0. No se afirma PII concreta expuesta ni bypass de servidor.

Cierre requerido: Persistir únicamente consultas públicas permitidas; excluir Observer y datos personalizados; limpiar almacenamiento previo. Probar serialización, cierre/logout y cambio de cuenta sin métricas privadas persistidas.

## V2-AUD-004 — Una respuesta de perfil anterior puede reemplazar el estado de la nueva sesión

Prioridad: P1. Estado: corrección local implementada; cierre de calidad/integración en [informe](v2-local-validation.md). Área: Frontend. Criterios: AC01, AC14.

Evidencia: seguimiento estático del estado y promesas. Fuentes: [useProfile.ts:28](../../../frontend/hooks/useProfile.ts#L28), [useProfile.ts:63](../../../frontend/hooks/useProfile.ts#L63), [adsense-script.tsx:40](../../../frontend/components/ads/adsense-script.tsx#L40).

Reproducción/condición: Cambiar A→B mientras sigue pendiente una carga de perfil A y devolver respuestas en orden invertido.

Resultado observado: El hook no resetea perfil/token/carga ni invalida promesas por UID; una respuesta A tardía puede reemplazar B y afectar preferencias/publicidad. El guardado usa el token actual con un estado potencialmente anterior.

Cierre requerido: Asociar estado/guardado al UID y cancelar o invalidar cargas anteriores. Probar cambios rápidos, respuestas invertidas, error y limpieza al salir.

## V2-AUD-005 — La sesión ordinaria no comprueba revocación ni cuenta actual

Prioridad: P1. Estado: corrección local implementada; cierre de calidad/integración en [informe](v2-local-validation.md). Área: Verity backend. Criterios: AC01, AC14.

Evidencia: seguimiento estático de middleware activo. Fuentes: [auth.middleware.ts:111](../../../backend/src/infrastructure/http/middleware/auth.middleware.ts#L111), [auth.middleware.ts:242](../../../backend/src/infrastructure/http/middleware/auth.middleware.ts#L242).

Reproducción/condición: Usar un ID token firmado aún vigente después de revocar o deshabilitar su cuenta en rutas de usuario.

Resultado observado: verifyIdToken no solicita checkRevoked y no se consulta getUser antes de perfil/favoritos/análisis/chat. El middleware administrativo D2 sí hace ambas comprobaciones y no se considera roto. No se ha ejecutado Firebase real en esta auditoría.

Cierre requerido: Definir y aplicar la comprobación de cuenta/revocación en autenticación ordinaria antes de upsert/efectos. Tests válidos, revocados, deshabilitados y servicio no disponible; integrar en la cadena real de usuario.

## V2-AUD-006 — La cuota de análisis usa contador y periodo incoherentes

Prioridad: P1. Estado: corrección local implementada; cierre de calidad/integración en [informe](v2-local-validation.md). Área: Verity backend. Criterios: AC01.

Evidencia: controlador real en memoria + seguimiento del reset. Fuentes: [analyze.controller.ts:84](../../../backend/src/infrastructure/http/controllers/analyze.controller.ts#L84), [user-stats-tracker.ts:39](../../../backend/src/infrastructure/monitoring/user-stats-tracker.ts#L39), [quota-reset.job.ts:32](../../../backend/src/infrastructure/jobs/quota-reset.job.ts#L32), [quota.service.ts:45](../../../backend/src/domain/services/quota.service.ts#L45).

Reproducción/condición: FREE con articlesAnalyzed500 y currentMonthUsage0 solicita otro análisis; comparar además cuota mensual y reset diario.

Resultado observado: El controlador pasa0 al dominio y la sonda permite200; el tracker incrementa otra propiedad. El job borra articlesAnalyzed diariamente mientras el servicio usa monthlyAnalysisLimit.

Cierre requerido: Fijar contador y periodo canónicos y alinear controlador, persistencia, dominio y reset. Probar frontera mensual, cambios de día/mes y cuenta ya agotada; corregir solo una referencia no cierra el problema.

## V2-AUD-007 — Los dos chats omiten comprobar su cuota de mensajes

Prioridad: P1. Estado: corrección local implementada; cierre de calidad/integración en [informe](v2-local-validation.md). Área: Verity backend. Criterios: AC01.

Evidencia: dos métodos del controlador real con proveedor ficticio en memoria. Fuentes: [chat.controller.ts:44](../../../backend/src/infrastructure/http/controllers/chat.controller.ts#L44), [chat.controller.ts:108](../../../backend/src/infrastructure/http/controllers/chat.controller.ts#L108).

Reproducción/condición: PREMIUM con200 mensajes consumidos solicita chat de artículo y chat general.

Resultado observado: Se comprueba canAccessChat pero no verifyQuota(chat). Ambas sondas responden200, sin verificaciones de cuota y con dos invocaciones ficticias del proveedor.

Cierre requerido: Aplicar cuota antes del proveedor en ambas rutas, incluidos entitlements promocionales y reserva concurrente. Probar límite−1/límite/límite+1 y cero trabajo de pago tras denegar.

## V2-AUD-008 — Los contadores de consumo pierden incrementos concurrentes

Prioridad: P1. Estado: corrección local implementada; cierre de calidad/integración en [informe](v2-local-validation.md). Área: Verity backend. Criterios: AC01.

Evidencia: seguimiento estático read-modify-write. Fuentes: [user-stats-tracker.ts:21](../../../backend/src/infrastructure/monitoring/user-stats-tracker.ts#L21), [user-stats-tracker.ts:88](../../../backend/src/infrastructure/monitoring/user-stats-tracker.ts#L88), [analyze.controller.ts:104](../../../backend/src/infrastructure/http/controllers/analyze.controller.ts#L104), [chat.controller.ts:71](../../../backend/src/infrastructure/http/controllers/chat.controller.ts#L71).

Reproducción/condición: Dos peticiones leen el mismo JSON de estadísticas y escriben sus incrementos o campos en paralelo.

Resultado observado: La escritura del mapa completo no es atómica; puede perder incrementos/campos. Los controladores incrementan tras el proveedor y sin esperar. Es distinto del presupuesto global TD-OPS-002.

Cierre requerido: Reserva/actualización persistente atómica, tratamiento de fallos y espera donde corresponda. Probar concurrencia con barreras y fallo de proveedor sobre DB desechable.

## V2-AUD-009 — Actualizar fuentes no envía la credencial administrativa

Prioridad: P1. Estado: corrección local implementada; cierre de calidad/integración en [informe](v2-local-validation.md). Área: Frontend. Criterios: AC01, AC06.

Evidencia: contrato estático entre botón, hook y ruta. Fuentes: [sidebar.tsx:65](../../../frontend/components/layout/sidebar.tsx#L65), [useNews.ts:149](../../../frontend/hooks/useNews.ts#L149), [ingest.routes.ts:39](../../../backend/src/infrastructure/http/routes/ingest.routes.ts#L39).

Reproducción/condición: Un administrador autenticado pulsa el refresco global de fuentes.

Resultado observado: El hook POST /api/ingest/trigger no adjunta Bearer; la ruta exige requireAdministrator y deniega401. El test AutoIngestProvider no cubre este hook; sus intentos legacy sin token se revisarán en el mismo lote.

Cierre requerido: Enviar el ID token actual sin usar un secreto cron como identidad. Probar401 anónimo,403 lector y operación admin autorizada, error/estado UI y ausencia de autoingesta pública.

## V2-AUD-010 — Endurecimiento defensivo ante rechazo de observabilidad

Prioridad vigente: P2 (P1 en la auditoría inicial). Estado: corrección local implementada; cierre de calidad/integración en [informe](v2-local-validation.md). Área: MBA backend. Criterios: AC06.

Evidencia: use case real con repositorio/proveedor ficticios en memoria. Fuentes: [AnalyzeArticleBiasUseCase.ts:153](../../../media-bias-atlas/backend/src/application/use-cases/bias-analysis/AnalyzeArticleBiasUseCase.ts#L153), [AnalyzeArticleBiasUseCase.ts:179](../../../media-bias-atlas/backend/src/application/use-cases/bias-analysis/AnalyzeArticleBiasUseCase.ts#L179).

Reproducción/condición: El resultado se persiste COMPLETED, después completeRun de observabilidad rechaza y el failRun posterior responde correctamente.

Precisión posterior: el servicio AIObservabilityService real ya captura los errores DB ordinarios de completeRun/failRun. La sonda inyectaba una dependencia rechazante; no demuestra una caída DB productiva ni un cobro duplicado real. Se endurece además la frontera del caso de uso y se verifica COMPLETED ante rechazos inesperados.

Resultado histórico con el doble rechazante: El catch lo trata como respuesta inválida y persiste FAILED. Sonda: PENDING→COMPLETED→FAILED; repetir vuelve al proveedor y no reutiliza el análisis.

Cierre requerido: Separar el éxito de dominio del fallo de telemetría; conservar COMPLETED y evitar nueva facturación. Probar completeRun y failRun fallidos y repetición del mismo recurso.

## V2-AUD-011 — Rutas públicas MBA devuelven diagnóstico y respuesta cruda

Prioridad: P1. Estado: corrección local implementada; cierre de calidad/integración en [informe](v2-local-validation.md). Área: MBA backend. Criterios: AC14.

Evidencia: seguimiento estático ruta→controlador/repositorio→proveedor. Fuentes: [routes.ts:60](../../../media-bias-atlas/backend/src/infrastructure/http/routes.ts#L60), [routes.ts:69](../../../media-bias-atlas/backend/src/infrastructure/http/routes.ts#L69), [BiasAnalysisController.ts:87](../../../media-bias-atlas/backend/src/infrastructure/http/controllers/BiasAnalysisController.ts#L87), [PrismaArticleRepository.ts:32](../../../media-bias-atlas/backend/src/infrastructure/database/PrismaArticleRepository.ts#L32), [OpenAICompatibleArticleBiasAIProvider.ts:104](../../../media-bias-atlas/backend/src/infrastructure/ai/OpenAICompatibleArticleBiasAIProvider.ts#L104).

Reproducción/condición: Consultar directamente análisis de artículo o artículos de un feed con rawJson/errorMessage almacenados.

Resultado observado: Se devuelve la entidad completa; el proveedor conserva hasta300 caracteres de su cuerpo de error. El DTO del proxy lector no protege la API directa. No se ha observado una filtración real de credenciales.

Cierre requerido: DTO público explícito y diagnóstico restringido/redactado, conservando transparencia útil. Probar ambas vías directas con marcadores sensibles ficticios y errores públicos genéricos.

## V2-AUD-012 — La limpieza puede borrar un favorito creado después de su consulta

Prioridad: P1. Estado: corrección local implementada; cierre de calidad/integración en [informe](v2-local-validation.md). Área: Verity backend/operación. Criterios: AC01.

Evidencia: flujo real en memoria con modelo de cascada + esquema inspeccionado. Fuentes: [cleanup-news.job.ts:65](../../../backend/src/infrastructure/jobs/cleanup-news.job.ts#L65), [cleanup-news.job.ts:95](../../../backend/src/infrastructure/jobs/cleanup-news.job.ts#L95), [schema.prisma:128](../../../backend/prisma/schema.prisma#L128).

Reproducción/condición: La limpieza consulta favoritos; otra petición guarda uno de los artículos seleccionados antes del deleteMany.

Resultado observado: El borrado filtra solo por IDs ya calculados y no revalida la relación. El esquema tiene onDelete Cascade. El contraejemplo en memoria pierde el favorito recién insertado; falta ensayo concurrente real en DB desechable.

Cierre requerido: Operación de borrado con protección relacional/concurrencia que preserve favoritos hasta su ejecución; verificar SQL/aislamiento. Prueba con barrera de concurrencia y cascada real; nunca probar borrados en datos del producto.

## V2-AUD-013 — Una fuente Observer con contrato inválido elimina el resultado sano

Prioridad: P2. Estado: corrección local implementada; cierre de calidad/integración en [informe](v2-local-validation.md). Área: Proxy/Observer. Criterios: AC09, AC10.

Evidencia: GET real de overview con fuentes simuladas en memoria. Fuentes: [ai-usage-admin.ts:264](../../../frontend/lib/server/ai-usage-admin.ts#L264), [ai-usage.ts:208](../../../frontend/lib/ai-usage.ts#L208).

Reproducción/condición: Identidad válida, Verity correcto y MBA responde200 con data vacío.

Resultado observado: El payload se marca disponible sin validar y mergeOverview lanza TypeError; la sonda devuelve500 en lugar de conservar Verity y señalar MBA como no disponible.

Cierre requerido: Validar esquema por fuente antes de disponible. Probar parcial200 con contrato inválido, ambas caídas y mantener denegación global para401/403 o fallo de identidad.

## V2-AUD-014 — Los lotes de 500 no alcanzan artículos antiguos pendientes

Prioridad: P2. Estado: corrección local implementada; cierre de calidad/integración en [informe](v2-local-validation.md). Área: MBA backend. Criterios: AC06, AC07.

Evidencia: selección y filtrado estáticos. Fuentes: [AnalyzeFeedBiasUseCase.ts:30](../../../media-bias-atlas/backend/src/application/use-cases/bias-analysis/AnalyzeFeedBiasUseCase.ts#L30), [ClassifyPoliticalFeedUseCase.ts:17](../../../media-bias-atlas/backend/src/application/use-cases/classification/ClassifyPoliticalFeedUseCase.ts#L17), [PrismaArticleRepository.ts:37](../../../media-bias-atlas/backend/src/infrastructure/database/PrismaArticleRepository.ts#L37).

Reproducción/condición: Hay500 artículos recientes completos y otro más antiguo pendiente; repetir la operación de feed.

Resultado observado: Se seleccionan primero los últimos500 y luego se omiten completados, por lo que el pendiente antiguo no entra en el lote.

Cierre requerido: Seleccionar pendientes antes del límite o implementar cursor/reanudación con hasMore; mantener lote/consumo acotados y probar501+ artículos.

## V2-AUD-015 — El consumo del usuario muestra el agregado global del proceso

Prioridad: P2. Estado: corrección local implementada; cierre de calidad/integración en [informe](v2-local-validation.md). Área: Verity backend. Criterios: AC01.

Evidencia: seguimiento estático del singleton y endpoint. Fuentes: [user.controller.ts:208](../../../backend/src/infrastructure/http/controllers/user.controller.ts#L208), [gemini.client.ts:2889](../../../backend/src/infrastructure/external/gemini.client.ts#L2889).

Reproducción/condición: Dos usuarios generan actividad y uno consulta su token-usage.

Resultado observado: El endpoint no filtra por UID y retorna el informe del taxímetro compartido. El payload reconoce que es sesión del servidor, sin resolver la semántica del consumo propio. No se identifica PII directa.

Cierre requerido: Decidir consumo propio persistente o restringir la métrica global a administración, con etiquetas correctas. Regresión de aislamiento A/B y reinicio de proceso.

## V2-AUD-016 — Un fallo de perfil deja una página vacía sin recuperación persistente

Prioridad: P2. Estado: corrección local implementada; cierre de calidad/integración en [informe](v2-local-validation.md). Área: Frontend. Criterios: AC01.

Evidencia: seguimiento estático del estado y render. Fuentes: [useProfile.ts:43](../../../frontend/hooks/useProfile.ts#L43), [page.tsx:90](../../../frontend/app/profile/page.tsx#L90).

Reproducción/condición: La carga del perfil de un usuario válido termina en fallo de red/500 tras reintentos.

Resultado observado: El hook conserva profile null y loading false; la página devuelve null. Puede aparecer un toast pero no un error/reintento persistente en la vista.

Cierre requerido: Estado de error distinto de sin sesión, reintento y retorno visibles. Probar fallo transitorio y recuperación sin cambiar de identidad.

## Deuda existente y tareas de verificación

TD-RAG-001/002 y TD-OPS-001/002 mantienen sus cierres en [technical-debt.md](technical-debt.md). No se cierran por tener tests verdes, publicar MBA o dejar apagado un prototipo si la ruta activa continúa afectada.

| Tarea | Condición de cierre | Momento |
| --- | --- | --- |
| QA-01 Cadena completa | Navegador→Next→ambas APIs/DB con Firebase staging y Observer real de prueba; positivos, denegaciones, privacidad A/B y fallos parciales. | V2-03, tras las correcciones pertinentes. |
| QA-02 Zona crítica | Revisar y cubrir ramas/reglas de auth, cuotas, coste, paywall y parsing; fortalecer asserts permisivos y hacer coincidir código/controladores con el contrato. | V2-02/03; gate de candidata. |
| QA-03 Arranque y empaquetado | Parte local: destinos, jobs/timezone y pricing bootstrap controlados. Parte entrega: migraciones separadas, healthcheck/puertos y Node alineados. | QA-03-local en 02D antes de integración estándar; QA-03-entrega antes de V2-07. |
| QA-04 Aceptación de uso | Guion con David y dos rondas de corrección/repetición, escritorio/móvil/teclado. | V2-04; no ejecutada en esta auditoría. |
| QA-05 Dependencias y entrega | Revisión de avisos aplicables durante correcciones, CI temprano cuando se autorice publicación y cierre sobre SHA final; configuración/secretos por entorno. | Preparación desde V2-02; cierre de candidata/entrega. No se ha ejecutado escáner de advisories en esta revisión. |

La cobertura de un servicio aislado no acredita que el controlador le pase datos correctos o lo invoque. Actualizar la matriz AC y la evidencia del SHA de cada corrección; eliminar una aserción o bajar un umbral no cierra ninguna incidencia.

## Estado de implementación posterior

02A–F están implementados en commits locales separados. Se conserva la reproducción anterior; el [informe de validación](v2-local-validation.md) identifica pruebas nuevas, bases reales desechables, Firebase staging y límites pendientes. La clasificación vigente es11P1/5P2. Corregir las16 incidencias no resuelve automáticamente RAG, operación productiva ni aceptación humana. QA-02 sigue exigiendo cobertura crítica y reglas exhaustivas sin rebajar umbrales; QA-01 se acredita por alcance de los recorridos realmente ejecutados.


## Evidencia final de la tanda

[Validación local](v2-local-validation.md):1158 backend Verity,266 backend MBA,408 frontend Verity,28 frontend MBA,335 harness,115/15 integraciones DB,5 lector y10 smoke; cadena real67 checkpoints con aislamiento, revocación, cuenta desactivada y caída de MBA. Lint frontend vigente0errores (advertencias visibles), tipos/build correctos. Se añaden correcciones encontradas durante la ejecución: metadatos de suscriptor, filtros rápidos y contadores inválidos Gemini sin retry. Esas mejoras no reescriben la reproducción histórica de las16 incidencias.

Las correcciones de esas16 están verificadas en sus ámbitos de regresión; el cierre global de V2-02/V2-03 sigue condicionado a QA-02, decisión D3/RAG/espacios y operación aplicable. No se declaran resueltas las cuatro deudas originales ni los dos avisos residuales de dependencias. Véase [propuesta D3](v2-rag-validation-proposal.md) antes de abrir el conjunto reservado.
