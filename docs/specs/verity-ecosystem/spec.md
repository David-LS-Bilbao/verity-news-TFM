# Verity Ecosystem: especificación

Seguimiento de evidencia editorial del 23 de noviembre de 2026. El ensayo produjo 7/7 análisis y 6/7 conformes con el protocolo. La revisión editorial provisional obtuvo 1/7 conformes, con críticos en Robots y Peinado. Economía profundo termina en 867/2.200 tokens. Las nuevas calibraciones se aplazan hasta disponer de un historial más amplio de noticias en la base de datos. La validación editorial reservada sigue cerrada. [Informe 1.3.2](hito4-calibration-v132.md).


Estado vigente (2026-11-13): V2-03 completado técnicamente en local; entorno, permisos, MBA, Observer y RAG disponen de evidencia diferenciada. D3 local001/768/L2 y QA-02 crítico validados según [cierre de Hito3](hito3-closure.md). La revisión factual y aceptación humana corresponden a Hito4; operación productiva y entrega mantienen sus puertas. V1 continúa en IONOS sin sustitución.
Actualización V2-02/03:16 correcciones auditadas y consolidación local completadas. Cadena Firebase/aislamiento/degradación, cualificación IA independiente y replay SQL acreditados; no equivalen a aceptación humana ni despliegue. El [roadmap vigente](roadmap-v2.0.md) y el expediente de cierre prevalecen sobre las observaciones históricas siguientes, sin alterar los requisitos.

Base contrastada: 2026-11-12; seguimiento vigente: 2026-11-13. Ejecución: [plan.md](plan.md).

## 1. Base y significado de las evidencias

- Rama de preparación: `integration/verity-ecosystem`, publicada desde `3366e1b8b824ce0369d00905ee1c047d7cfd0a0b` (`feat/verity-ecosystem-launchers`).
- Referencia de regresión: `main` en `f081f4caf0371a7662f0153e0e86006a9fdee59d`.
- Ancestro común: `bc9c4168c0c633b35cd85eed1343451b0e3e89da`. Hay 1 commit exclusivo de main y 19 de launchers. El README de AI Observer tiene contenido idéntico en ambas puntas. Las referencias se actualizaron desde origin; no hubo merge.
- **Observado** significa inspeccionado en código, manifiestos o Git. **Antecedente** significa afirmación de documentación histórica sin reproducción en esta fase. **Requisito** describe el comportamiento objetivo del borrador. **Recomendación** no equivale a decisión aprobada.
- En el diagnóstico inicial de la base no se habían ejecutado pruebas, proveedores, migraciones o servicios. Los lotes posteriores registran sus ejecuciones, resultados y límites al final de este documento y en el plan; la existencia de código por sí sola no certifica funcionamiento.

| Evidencia observada en la base | Consecuencia para la versión |
| --- | --- |
| Verity: `frontend/app/`, `backend/src/application/use-cases/`, rutas en `backend/src/infrastructure/http/routes/` | Preservar consulta, análisis, autenticación y contratos válidos existentes. |
| MBA: `media-bias-atlas/backend/src/` y `media-bias-atlas/frontend/app/` | Reutilizar catálogo, ingesta, clasificación, perfiles y comparación. |
| `frontend/components/layout/sidebar.tsx`, commit `677a638` | MBA se abre actualmente mediante un enlace externo; la experiencia integrada aún está pendiente. |
| `frontend/lib/server/ai-usage-admin.ts`, commit `0374500` y correcciones hasta `792fd67` | El proxy comprueba sesión mediante `/api/user/me`, pero no rol administrador. El secreto de backend queda en servidor. |
| `media-bias-atlas/backend/src/infrastructure/http/routes.ts` | Las operaciones de escritura y análisis de MBA no tienen middleware de autorización en este registro de rutas. |
| `media-bias-atlas/backend/src/application/use-cases/bias-analysis/AnalyzeArticleBiasUseCase.ts` | La entrada al proveedor utiliza título, URL y fecha; no envía el cuerpo completo del artículo. |
| `media-bias-atlas/backend/src/domain/entities/OutletBiasProfile.ts` | El mínimo actual es cinco análisis; admite muestra insuficiente y ausencia de etiqueta dominante. |
| `backend/src/infrastructure/external/gemini.client.ts`, `backend/prisma/schema.prisma` | Embeddings con `text-embedding-004` y columna `vector(768)`; no hay modelo nuevo elegido. |

Antecedentes que deben conservarse con su fecha y contexto:

- [Fases de observabilidad](../../architecture/AI_OBSERVABILITY_PHASE_1.md), [instrumentación Verity](../../architecture/AI_OBSERVABILITY_PHASE_2.md), [MBA](../../architecture/AI_OBSERVABILITY_PHASE_3_MBA.md) y [UI](../../architecture/AI_OBSERVABILITY_PHASE_4_UI.md).
- [Memoria local](../../runbooks/MEMORIA_SPRINT_AI_USAGE_LOCAL.md): registra un `404 Model not found` en embeddings y una topología local. El error no se ha reproducido ahora.
- [Informe MBA](../../../media-bias-atlas/docs/MEDIA_BIAS_ATLAS_INFORME_SPRINTS.md): limita el análisis a metadatos y la comparación a un MVP; la validación real histórica se apoya en Gemini. Las cifras históricas de tests no son resultados de esta fase.
- [Plan previo de observabilidad](../../../media-bias-atlas/docs/PLAN_FEATURE_AI_OBSERVABILITY_AUDIT.md): reutilizar contratos, redacción y costes; sus estados de cierre no sustituyen validaciones actuales.

## 2. Objetivo, alcance y comportamiento que se preserva

**Objetivo de producto confirmado por el encargo:** Verity es la experiencia principal de consulta y análisis de noticias; MBA es una sección para lectores que exploran y comparan medios; AI Observer es una herramienta privada de administración.

El alcance propuesto incluye integrar la experiencia de lectura, cerrar autorizaciones, resolver la estrategia de embeddings, hacer reproducible el entorno y preparar comprobaciones de calidad. No implica fusionar bases de datos, reescribir los dominios, incorporar Clawbot, cambiar monetización, renovar todos los proveedores IA ni añadir un framework agéntico.

Debe preservarse:

- Verity: listados, temas, búsqueda, detalle, análisis, chats, fuentes, perfil y favoritos; cuotas y entitlements según los contratos actuales. El rol administrador no concede automáticamente una suscripción premium.
- Protección de paywall (`PAYWALL_BLOCKED`, HTTP 422), caché por modo, limpieza de contenido y reparación JSON limitada; no degradar estos controles para facilitar la integración.
- Autenticación de análisis de artículo y chats; privacidad de datos de usuario. Un usuario no obtiene acceso a favoritos, perfil o consumo de otro.
- MBA: países, medios, feeds, filtros, ordenación, detalle y comparación de dos medios; estados vacíos y `INSUFFICIENT_DATA`. Conservar la regla de muestra actual salvo cambio explícito respaldado por evaluación.
- Observabilidad: correlación, versiones de prompts, proveedor/modelo, estado, latencia, métricas conocidas y costes en micros de euro; no inventar tokens o costes ausentes.
- Independencia operativa: un fallo de MBA no inutiliza la consulta de noticias de Verity. El fallo de indexación no debe convertirse en un análisis falsamente declarado como indexado.

Preservar funcionalidad válida no exige conservar accesos inseguros. Los cierres de permisos de esta especificación son cambios intencionados de comportamiento, con pruebas de denegación.

## 3. Requisitos de experiencia

### Verity y sección MBA

- La entrada principal conserva la consulta de noticias. MBA se reconoce como sección de exploración de medios y permite volver a Verity de forma clara, también en móvil y mediante enlace directo.
- Visitantes y usuarios pueden consultar países, medios, perfiles y comparaciones ya calculados sin disparar escrituras, sincronizaciones o análisis IA de MBA como efecto de lectura.
- Se preservan enlaces de detalle y el contexto de filtros/selección al navegar. Las rutas y la solución técnica exactas quedan pendientes en D1.
- La experiencia lectora no ofrece controles de mantenimiento o análisis de MBA a personas sin permisos.

### Pertenencia a temas (validación local del 9 de diciembre de 2026)

Una URL original identifica una sola noticia, que puede pertenecer a varios temas observados en RSS. Una nueva ingesta añade la pertenencia sin borrar las anteriores ni sustituir el ID, análisis o favoritos. Un feed sin foto no borra una imagen recuperada. La vista unificada de Ciencia y Tecnología consulta y cuenta artículos distintos, con paginación estable. Los campos singulares `category` y `topicId` se conservan por compatibilidad y no enumeran todas las pertenencias. La migración conserva la categoría existente; la recuperación de pertenencias previas requiere evidencia de RSS y un destino aislado autorizado.

El tema de slug `espana` se presenta como «Nacional». Sus fuentes deben corresponder a esa sección; las rutas explícitas internacionales del medio no reciben pertenencia nacional. Se usan secciones del editor, conservando las noticias nacionales que mencionen otros países. Los nombres de medio se identifican por dominio y sub-marca, sin confundir el servidor RSS con el editor. La carga de imágenes contempla miniaturas anidadas en RSS y un fallback acotado a metadatos públicos, con validación de destinos y sin almacenar cuerpos HTML ni activar IA.

Los listados generales y locales paginan una misma secuencia de medios y noticias en todas sus páginas, con desempates estables por ID; Local devuelve el total del ámbito elegido. Favoritos conserva el filtro de usuario y un desempate por artículo. La validación local corresponde a un corpus estable; la continuidad con inserciones/borrados entre peticiones queda pendiente del diseño y ensayo de concurrencia de fase 8.

### Acceso invitado aprobado durante Hito4 (2026-11-14)

Invitado es un visitante sin sesión ni identidad anónima de Firebase; FREE sigue siendo una cuenta gratuita autenticada. La portada, los temas públicos, el detalle público (título, descripción, fuente, fecha y enlace original) y las vistas lectoras de MBA admiten invitados. No se expone el cuerpo completo ni el análisis privado del artículo a visitantes; se respetan los bloqueos de la fuente.

Favoritos, ubicación y preferencias personales, generación/análisis/chat y búsqueda semántica requieren sesión; conservar cuotas y entitlements de FREE/PREMIUM. El descubrimiento de fuentes con IA requiere identidad, y el mantenimiento de caché requiere administración. La búsqueda léxica pública de la API no puede generar IA ni ingestas como efecto de consulta. La interfaz de búsqueda de esta ronda invita al registro antes de abrir su recorrido autenticado.

El invitado recibe un aviso claro y acceso al formulario existente de inicio/registro al solicitar funciones personales o IA. Un logout vuelve a permitir la lectura pública y elimina datos privados de la sesión anterior. La invitación al registro no sustituye las denegaciones de las APIs. Esta ampliación no activa IA ni cambia límites de consumo.

Ajuste de navegación aprobado tras la revisión del invitado: título, imagen y «Leer en el medio» abren la URL original válida en otra pestaña con un solo clic, manteniendo Verity y su aviso de inicio de sesión disponibles. «Analizar con IA» es una acción separada que requiere sesión. El mensaje permanece en Verity; no se inserta en webs de terceros. Los enlaces profundos /news/:id conservan el detalle público y las URLs originales inseguras no se usan como destino. El recorrido autenticado conserva su detalle interno.

### Actualización lectora de noticias (revisión del 10 de diciembre de 2026)

Invitados, FREE y PREMIUM comprueban la frescura de los RSS al abrir la aplicación, seleccionar una categoría pública, pulsar «Actualizar noticias» y recargar la página. El frontend muestra primero la caché/base de datos mediante GET. Después de disponer de la primera respuesta real, comprueba POST /api/news/refresh en segundo plano, sin bloquear la lectura. Si llegan novedades a una lista poblada, ofrece «Ver novedades» y conserva el orden hasta que el lector las solicite; si la categoría está vacía, vuelve a leerla una vez al finalizar la comprobación satisfactoria. Las siguientes páginas, favoritos, búsquedas y consultas de Local no generan esa solicitud. La actualización comparte una comprobación por categoría durante cinco minutos, agrupa solicitudes simultáneas y permite hasta dos cargas concurrentes. Si falla, espera treinta segundos antes de otra descarga; los datos guardados siguen disponibles. La acción manual vuelve al inicio del listado, respeta la identidad actual y no presenta éxito si solo pudo recuperar datos anteriores. El botón también está disponible para invitados.

«Sincronizar fuentes» queda en «Mi Perfil», dentro de «Administración de fuentes» y únicamente para administradores verificados. Usa el endpoint administrativo existente con token Firebase vigente y conserva sus controles de autorización y frecuencia. Es la sincronización global del catálogo; el endpoint lector solo acepta categorías fijas, sin URL, parámetros force, claves ni opciones de modelos. Usa RSS directo de metadatos, sin descubrimiento Local, IA, indexación o Jina. GET sigue siendo lectura y no inicia trabajos: la comprobación es una solicitud POST explícita y limitada a treinta peticiones por minuto/IP. En el arnés offline se desactiva; UAT requiere activar RSS expresamente.

### AI Observer

- Acceso exclusivo a administradores autorizados; ocultar un enlace no basta. Aplicar autorización en servidor tanto a la página/datos como a todas sus APIs y vías de acceso directo.
- Conservar resumen, ejecuciones, prompts y comparador; distinguir fuentes disponibles, datos parciales y datos desconocidos.
- No exponer secretos internos, prompts interpolados completos, respuestas completas o PII sin redacción. Los secretos de backend permanecen en servidor.
- Los bypasses actuales `AI_USAGE_DEV_BYPASS_AUTH` y `NEXT_PUBLIC_AI_USAGE_DEV_BYPASS_AUTH` no conceden acceso en producción. Su eventual conservación local exige aislamiento y pruebas; no es un mecanismo administrativo.

## 4. Matriz objetivo de permisos

Esta matriz es normativa para el borrador; el mecanismo que acredita al administrador se resuelve en D2 mediante Firebase Auth y claims verificados en servidor. Ser premium, estar autenticado o conocer una ruta no equivale a ser administrador.

| Acción | Visitante | Usuario autenticado sin rol admin | Administrador autorizado |
| --- | --- | --- | --- |
| Consultar noticias públicas de Verity | Sí | Sí | Sí |
| Consultar y comparar datos públicos ya calculados de MBA | Sí | Sí | Sí |
| Perfil y favoritos propios | No, requiere sesión | Sí, solo propios | Sí, solo propios |
| Análisis y chats de Verity | Requieren autenticación en sus rutas protegidas | Según cuota, plan y contrato existente | Mismos entitlements; sin exención implícita |
| Página y datos de AI Observer | No | No | Sí |
| Crear medios o añadir feeds en MBA | No | No | Sí, con validación |
| Sincronizar, clasificar o analizar con IA en MBA | No | No | Sí, con límites de consumo |
| Migraciones, seeds y reindexación masiva | No desde la UI | No desde la UI | Operación técnica separada; el rol web no la autoriza por sí solo |

Para APIs protegidas: identidad ausente/inválida devuelve 401; identidad válida sin permiso devuelve 403. La UI ofrece inicio de sesión o acceso denegado sin revelar datos privados. La autorización precede a consultas sensibles y a cualquier efecto de escritura/coste.

Operaciones MBA que deben quedar cubiertas, incluida su invocación directa sin frontend:

- `POST /api/outlets` y `POST /api/outlets/:outletId/feeds`.
- `POST /api/feeds/:feedId/sync`, `/classify-political` y `/analyze-bias`.
- `POST /api/articles/:articleId/classify-political` y `/analyze-bias`.

Además de permisos, validar entradas y URLs externas, controlar concurrencia, repetición y límites por operación. Registrar actor, operación, recurso y resultado sin secretos. Las tareas programadas necesitan identidad de servicio y alcance propios; no se permite publicar un secreto de servicio para convertir al navegador en administrador. La decisión sobre credenciales, CSRF si se usan cookies y límites concretos pertenece a D2/D5.

## 5. Transparencia del análisis y de los datos

- Presentar el sesgo como estimación automatizada sobre una muestra, no como una propiedad absoluta del medio ni como verificación de hechos.
- Mostrar número de artículos políticos y número de análisis completados utilizados, estado de suficiencia y distribución. Una muestra insuficiente o un empate no se representa como neutralidad demostrada.
- Mostrar fecha del último análisis y periodo de publicación cubierto cuando existan. Si faltan fechas o contenido, indicarlo; no inferir frescura de la fecha de carga de la página.
- Informar qué entrada se utilizó realmente: metadatos, extracto o cuerpo completo. La base actual de MBA usa título, URL y fecha; no afirmar que se leyó el artículo completo ni que la URL garantiza acceso a su contenido.
- Diferenciar confianza declarada por el modelo, tamaño de muestra y cobertura temporal. No presentar una confianza de modelo como probabilidad estadística de que la etiqueta del medio sea correcta.
- Exponer proveedor/modelo y fecha del análisis donde ayuden a interpretar resultados, sin filtrar credenciales o detalles operativos privados. Detallar la versión de metodología en una explicación accesible.
- Definir umbral de antigüedad y tratamiento de datos desactualizados en D4. Hasta entonces, mostrar fechas o su ausencia, sin inventar un umbral aprobado.

- En Verity, identificar la versión del prompt de cada análisis generado. Mantener visibles los análisis históricos autorizados con su estado y ofrecer una actualización explícita según permisos, acceso y cuota. Conservar por separado estándar y profundo al actualizar. La lectura y la reutilización de un resultado compatible se resuelven desde datos guardados.

## 6. Límites de datos y contratos entre módulos

- Verity mantiene `backend/prisma/` y MBA mantiene `media-bias-atlas/backend/prisma/`, cada uno con su base lógica, historial de migraciones y cliente. Pueden compartir instancia PostgreSQL sin compartir tablas o credenciales de escritura.
- No ejecutar ambos historiales sobre el mismo esquema ni introducir consultas SQL cruzadas como integración de producto. Las bases de pruebas son distintas de desarrollo, staging y producción.
- Verity conserva pgvector para sus búsquedas. El modelo y el espacio vectorial nuevo no se deciden en este borrador; no mezclar vectores incompatibles aunque tengan igual dimensión.
- La integración utiliza contratos HTTP/DTO explícitos, con identificadores contextualizados por módulo, fechas ISO 8601 y errores distinguibles. MBA conserva la propiedad de medios, feeds, artículos MBA y perfiles agregados.
- AI Observer agrega por API los registros de ambas fuentes. Preservar `module`, `operationKey`, `provider`, `model`, `requestId`, `correlationId`, estado y procedencia. Tokens desconocidos son `null`; los importes en micros viajan como cadenas cuando proceden de `BigInt`.
- Los endpoints existentes de observabilidad son `GET /api/admin/ai-usage/{overview,runs,prompts,compare}` en cada backend; el agregador actual vive en `frontend/app/api/internal/ai-usage/`. Su transporte interno no sustituye la autorización del actor.
- Versionar o documentar cambios de contrato, incluida paginación, errores y frescura. No se establece todavía una equivalencia entre IDs de medios/artículos de Verity y MBA.
- Ante una fuente caída, AI Observer muestra el resultado disponible con su alcance y un aviso. No presenta el agregado parcial como total global ni la falta de datos como consumo cero. Si fallan ambas fuentes, devuelve un error controlado (502 en el agregador actual).
- Un fallo del servicio de identidad impide el acceso privado; no habilita el modo parcial para saltarse la autorización.

## 7. Criterios de aceptación observables

Son pruebas de aceptación previstas. Los resultados reales del lote 1A se registrarán en baseline.md; ninguna aceptación global se considera cerrada por esta planificación.

| ID | Escenario | Resultado observable y evidencia exigida |
| --- | --- | --- |
| AC01 | Flujos existentes de Verity | Consulta, análisis, chats, perfil y favoritos mantienen contratos y entitlements; pruebas de regresión, incluida denegación entre usuarios. |
| AC02 | Lectura MBA como visitante | Catálogo, detalle y comparación accesibles; inspección de efectos demuestra cero escrituras o llamadas IA por lectura. |
| AC03 | AI Observer sin sesión, con token inválido y con usuario ordinario | APIs devuelven 401/401/403 respectivamente; UI sin datos privados; pruebas verifican que no se consultan fuentes privadas tras denegación. |
| AC04 | AI Observer como administrador, incluido acceso directo | Página y cuatro APIs agregadas autorizadas; backends sin credencial interna válida rechazan la consulta. Pruebas positivas y negativas por vía. |
| AC05 | Cualquiera de las operaciones POST MBA sin permiso | 401 o 403 según identidad; sin cambios en DB, llamadas IA ni jobs disparados. Cubrir todos los endpoints del apartado 4. |
| AC06 | Operación MBA autorizada repetida o concurrente | Validación, límites y deduplicación/reutilización evitan trabajo incontrolado; trazabilidad del actor y coste. Umbrales acordados antes de cerrar la fase 2. |
| AC07 | Perfil con 0, 4 y 5 análisis, empate o fechas ausentes | Muestra insuficiente bajo cinco; distribución/etiqueta coherentes con reglas actuales; ausencia de fechas explícita. Fixtures y comprobación de UI. |
| AC08 | Análisis MBA solo con metadatos | La UI declara la entrada usada, muestra fuente y fechas disponibles y no afirma lectura íntegra o certeza absoluta. Revisión con fixtures y evaluación IA. |
| AC09 | Una fuente de AI Observer falla | Datos restantes visibles, fuente caída identificada y totales marcados como parciales; métricas desconocidas conservadas como tales. |
| AC10 | Ambas fuentes fallan o falla la identidad | Error controlado sin secretos; fallo de identidad nunca concede acceso. Pruebas separadas de disponibilidad y autorización. |
| AC11 | MBA caído, vacío o desactualizado | Verity sigue consultable; sección MBA muestra estado correcto y retorno a noticias; datos antiguos no se presentan como recién analizados. |
| AC12 | Indexación o proveedor de embeddings falla | Estado de fallo trazable, sin éxito falso de indexación; búsqueda/chat mantienen el error o fallback definido por contrato. Reindexación verificable por versión y dimensión. |
| AC13 | Navegación acordada | Enlace directo, retorno a Verity, móvil, teclado y conservación de selección funcionan según D1; no aparecen herramientas admin a lectores. |
| AC14 | Entorno, permisos y privacidad | Bases de pruebas aisladas, bypass ineficaz en producción y secretos ausentes de cliente/respuestas/logs de validación; evidencia saneada de pruebas. |

## 8. Decisiones pendientes y recomendaciones

D1, D3 y D4 siguen **abiertas**; D2 está decidida y validada localmente según su ADR y el cierre de fase 2. D5 quedó parcialmente acordada para el lote 1A: Verity API 3000/UI 3001, MBA API 3002/UI 3004; Node 24.11.0 y npm 11.6.1 verificados contra los engines. Bases separadas y pruebas iniciales sin servicios ni proveedores IA reales. Consumo, retención y preparación de bases siguen pendientes. Resolver el resto antes de la fase dependiente; una recomendación no autoriza implementarla.

| ID | Alternativas breves | Recomendación inicial y evidencia | Decisión/evidencia pendiente |
| --- | --- | --- | --- |
| D1: navegación MBA | Enlace contextual a app separada; montaje bajo ruta común por proxy; vistas MBA dentro del frontend Verity consumiendo su API. | Recomendar explorar vistas lectoras en el frontend Verity con backend MBA separado: ambos frontends usan Next 16/React 19 y ya existe API MBA. El enlace actual sirve de transición, pero por sí solo no demuestra experiencia integrada. | Elegir rutas, reutilización de componentes, enlaces antiguos y coste de despliegue; comparar una propuesta pequeña de cada opción sin implementación en esta fase. |
| D2: identidad administrativa | Roles/claims Firebase verificados en servidor; lista de IDs autorizados en servidor; identidad operativa separada mediante proveedor/proxy privado. | Evaluar primero Firebase por la autenticación existente. Una lista de IDs puede servir de arranque controlado; un proxy privado añade aislamiento, pero no reemplaza permisos internos. | **Decidida por el usuario:** Firebase Auth; `admin === true` en token verificado con revocación y registro actual. Alta/baja privilegiada, secretos de servicio separados. Véase [ADR D2](../../adrs/ADR-001-firebase-administrative-identity.md). |
| D3: embeddings | Modelo soportado con salida compatible de 768 dimensiones; nuevo espacio/dimensión con índice paralelo y reindexación; recuperación degradada explícita temporal. | No recomendar un modelo concreto sin comprobar proveedor y corpus. Recomendar identificar modelo/versión/dimensión, no mezclar espacios y preparar reindexación reanudable con retorno al índice anterior. El error 404 es antecedente, no verificación actual de disponibilidad. | Validar soporte real, calidad de recuperación, coste, cuotas, volumen y duración de reindexación; aprobar umbrales y corte. |
| D4: muestra y frescura | Umbral temporal fijo; ventanas por medio/volumen; mostrar fechas sin etiqueta automática de caducidad. | Preservar mínimo de cinco y mostrar fechas/entrada real desde el inicio. No ampliar a cuerpo completo como requisito implícito. | Elegir umbral de antigüedad, periodo comparado, campos faltantes y política de actualización. |
| D5: entorno y límites | Topología de memoria local reciente o alternativa coherente; límites por actor/operación y credenciales por servicio. | Proponer Verity API 3000/UI 3001, MBA API 3002/UI 3004 según la memoria posterior; los defaults MBA aún apuntan a 3001 y requieren configuración explícita. | Puertos, herramientas y DB aisladas verificados en el apartado 10. Pendientes límites de consumo, retención y credenciales de servicio de la fase dependiente. |

## 9. Reconciliación de instrucciones históricas

Para esta versión, [AGENTS.md](../../../AGENTS.md) y este borrador contextualizan las guías históricas sin reescribirlas:

- `agentesIA/AGENT.md` y `AGENT-SYSTEM.md` piden producto separado: se conserva la separación de dominio/datos, pero MBA pasa a sección lectora de Verity. El frontend separado no es una decisión obligatoria de esta versión.
- La UI de observabilidad documentada como accesible con sesión debe evolucionar a autorización administrativa explícita; una sesión no basta.
- Las referencias a React/Vite o Chroma no describen el stack principal actual. Los manifiestos y `backend/src/infrastructure/config/dependencies.ts` muestran Next y PgVectorClient; revisar utilidades legacy antes de reutilizarlas.
- Los runbooks contienen dos distribuciones de puertos. Son antecedentes; D5 debe fijar un único mapa antes del arranque.
- Se conservan Clean Architecture, validación, control de coste y [calidad](../../CALIDAD.md). Las comprobaciones se aplican proporcionalmente: una edición documental no exige ejecutar servicios o suites de aplicación.

## 10. Registro D5 - entorno local verificado

El lote 1C cierra preparación local: Node 24.11.0/npm 11.6.1; API/UI Verity 3000/3001 y MBA 3002/3004, con loader backend MBA corregido antes de importar clientes. Pruebas en bases distintas, loopback 55432/55433, esquema y propietario verificados; ningún historial se aplica al esquema del otro módulo. Reproducción desde git archive c566c85 y disponibilidad de los cuatro servicios verificadas; ver phase1-closeout.md.

Se consolidaron únicamente cambios locales en commits separados, sin push/merge/despliegue. Al cerrar la fase 1, esta decisión no elegía navegación, autoridad administrativa, embeddings ni presupuestos/retención y no implementaba la matriz de permisos. La decisión y ejecución posteriores de D2 se registran a continuación; el cierre del entorno por sí solo no las acreditaba.

## Decisión D2 y ejecución de fase 2 — 2026-11-12

El usuario confirma Firebase y autoriza continuar el plan. D2 queda resuelta según [ADR D2](../../adrs/ADR-001-firebase-administrative-identity.md). Esta decisión sustituye los antecedentes que indicaban autoridad administrativa pendiente; no cierra D1, D3, D4 ni los presupuestos/retención de D5. La fase 2 se implementa y prueba en local, sin asignar roles reales, publicar cambios ni desplegar.

## Preparación D3 — 2026-11-12

Diagnóstico y correcciones preliminares registrados en [phase3-readiness.md](phase3-readiness.md), con evaluación [embedding-eval](../../../tools/embedding-eval/README.md). D3 sigue sin decidir modelo, espacio, fragmentación o migración: los dos modelos del piloto son candidatos. No hay llamadas reales a IA, inventario de datos de producción ni reindexación. El [ADR D3](../../adrs/ADR-002-embedding-migration-draft.md) es un borrador sujeto a evaluación y aceptación.

## Piloto D3 ejecutado — 2026-11-12

Tras autorización de hasta 0,10 USD y habilitación privada de la clave, se completa el único piloto previsto: 72 peticiones correctas, sin reintentos ni cambios del producto. Resultado y límites en [phase3-pilot-results.md](phase3-pilot-results.md). La ejecución exploratoria no decide D3 ni valida el umbral de producción o la reindexación; el análisis posterior utiliza únicamente vectores guardados.

## Validación independiente D3 preparada — 2026-11-12

El usuario pide ampliar muestra y validar abstención. El [ensayo independiente](phase3-validation-plan.md) separa calibración/validación, añade negativos cercanos y fija criterios antes de medir. Un posible éxito sigue siendo evidencia sintética limitada, sin activar un modelo o modificar índices. La ejecución requiere un presupuesto nuevo; el permiso del piloto anterior no se amplía implícitamente.

## Resultado del ensayo independiente D3

La [ejecución ampliada](phase3-validation-results.md), autorizada aparte hasta 0,20 USD, completa 192 respuestas correctas pero no obtiene configuración elegible en calibración. No se calcula calidad reservada, no se selecciona modelo y no se modifica el producto. El siguiente mecanismo deberá acreditar evidencia/abstención además de recuperación temática; esa propuesta necesita protocolo propio antes de evaluarse. D3 continúa abierta.

## Prototipo de evidencia — 2026-11-13

Se prepara un mecanismo aislado con citas verificables y verificación semántica obligatoria, documentado en [evidence-contract.md](evidence-contract.md). Es un contrato experimental probado con dobles, sin adaptadores reales ni cambio del producto. No acredita calidad de respuestas reales ni cierra D3. Consolidación local y comprobaciones en [phase3-evidence-readiness.md](phase3-evidence-readiness.md).

## Evaluación de evidencia preparada — 2026-11-13

Los adaptadores aislados y el [protocolo de calibración](phase3-evidence-evaluation-plan.md) permiten preparar una nueva evaluación presupuestada sin cambiar el producto. Se diferencia cobertura literal de referencia de exactitud semántica general. No se activa un proveedor ni se considera seleccionada una configuración por pasar pruebas con respuestas simuladas.

## Resultado del ensayo de evidencia — 2026-11-13

El [ensayo autorizado](phase3-evidence-evaluation-results.md) se interrumpe por indisponibilidad en el primer intento. No permite evaluar calidad ni elegir modelo. La corrección posterior del diagnóstico no cambia el producto ni acredita funcionamiento del proveedor. El conjunto reservado permanece sin puntuar.

## Diagnóstico posterior al ensayo — 2026-11-13

La consulta de metadatos confirma acceso a la ficha del modelo, sin acreditar generación o explicar el fallo anterior. Se prepara un [diagnóstico aislado de una sola propuesta](phase3-evidence-diagnostic-plan.md) con límites propios y nuevo presupuesto pendiente. No cambia el contrato funcional del producto.

## Resultado del diagnóstico mínimo — 2026-11-13

El [diagnóstico autorizado](phase3-evidence-diagnostic-results.md) confirma generación HTTP 200 con rechazo local de metadatos de consumo. No identifica el contador concreto ni valida calidad. Se mejora el registro previo al guard sin cambios de producto, presupuesto adicional implícito o selección de modelo.

## D1 y deuda RAG — 2026-11-13

Navegación lectora interna `/medios` según [ADR-003](../../adrs/ADR-003-mba-reader-navigation.md), con backend y datos MBA separados. El usuario autoriza avanzar mientras [TD-RAG-001/002](technical-debt.md) permanecen abiertas y bloquean certificar RAG para producción. Las referencias iniciales a D1 pendiente son antecedentes. D3 no se cierra ni se activa el prototipo de evidencia.

## Integración lectora MBA local — 2026-11-13

La [implementación de fase 4](phase4-reader-readiness.md) integra catálogo, detalle, filtros y comparación bajo `/medios`, preservando contexto URL, datos separados, permisos y lecturas sin ingesta. Se verifican estados parciales y transparencia sobre muestra/metadatos con datos simulados. No acredita aún disponibilidad conjunta real, CI o cierre de D4/D5. TD-RAG-001/002 siguen abiertas.

## Lectura MBA validada con backend real — 2026-11-13

La [validación conjunta local](phase4-integrated-validation.md) confirma contratos de países, medios, perfiles y RSS, navegación con contexto, móvil, estados vacíos y denegación anónima sobre PostgreSQL desechable. Sin mocks API ni cambios de datos durante lectura. No acredita producción, inferencia IA o Firebase real; los bloqueos D3 y decisiones D4/D5 mantienen su alcance.

## Decisión D4 de presentación — 2026-11-13

D4 adopta [muestra histórica y fechas observadas](../../adrs/ADR-004-mba-sample-dates.md): mínimo y dominancia existentes, rango de publicación y última fecha de análisis conocidos de la misma cohorte, cobertura y estados desconocidos explícitos. No hay etiqueta automática de vigencia o caducidad ni actualización en lectura. Las fechas RSS no se usan como fecha del análisis. La suficiencia del MVP no equivale a garantía estadística.

## D4 implementada y validada — 2026-11-13

La [validación temporal](phase4-sample-dates.md) acredita procedencia y cobertura de fechas de la cohorte, compatibilidad con API anterior y separación de sincronización RSS. D4 se define para el MVP mediante fechas observadas sin caducidad automática. No cambia etiquetas, muestra mínima o política de reanálisis. RAG, Firebase real, D5 y entrega mantienen sus bloqueos.

## D5: controles operativos y calidad local — 2026-11-13

Se adopta [ADR-005](../../adrs/ADR-005-operational-controls.md): plazos existentes 180/30, configuración estricta que solo permite acortarlos y preview sin borrado; diez escrituras/minuto por identidad y una operación simultánea por proceso como defaults. Sin cron o nuevo disparador destructivo. [Validación local y CI preparada](phase5-operational-quality.md) no equivalen a ejecución remota, despliegue, retención aplicada ni presupuesto monetario global. TD-OPS-001/002 y los bloqueos RAG/Firebase mantienen su alcance.

## D2: evidencia Firebase real — 2026-11-13

El [ensayo de staging](firebase-staging-validation.md) confirma doce casos por backend con SDK e identidad reales: lector/admin, renovación tras alta, retirada del rol, revocación, deshabilitación y eliminación. Dos identidades efímeras retiradas; lectura independiente confirma cero remanentes. Valida las fábricas de autorización, sin acreditar bootstrap, login visual o despliegue. Supera las notas anteriores de Firebase pendiente únicamente en este alcance; RAG/OPS y entrega remota conservan sus pendientes.

## Inicio de sesión visual real — 2026-11-13

El [ensayo local de navegador](firebase-browser-validation.md) acredita email/contraseña con Firebase staging, persistencia y logout, sin mocks de identidad ni sesión inyectada. No cambia lógica de producto. No cubre Google, registro visual o bootstrap/API/DB del despliegue. El proyecto del producto conserva su configuración; publicación y despliegue permanecen pendientes.

## Auditoría V2-01 — 2026-11-13

El [diagnóstico local](v2-audit.md) registra16 incidencias nuevas (12P1/4P2) y confirma que los controles actuales no bastan para aceptar el producto. [Backlog](v2-backlog.md) y [matriz AC](v2-acceptance-matrix.md) son la referencia de correcciones y cierre de candidata. La evidencia anterior mantiene sus alcances; no se certifica la cadena completa o la entrega por tener esos lotes verdes.
