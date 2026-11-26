# Metodología de análisis con IA: Verity News y Media Bias Atlas

## Alcance y estado de esta guía

Esta guía reúne dónde están los prompts, qué información reciben y cómo se interpretan los resultados de análisis de noticias de Verity News y Media Bias Atlas (MBA). También resume la función de AI Observer y distingue el chat RAG del análisis editorial.

Referencia revisada: rama `integration/verity-ecosystem`, HEAD `cc79a0c`, el 14 de noviembre de 2026. La revisión incluye el estado local de trabajo: `backend/src/infrastructure/external/prompts/analysis.prompt.ts` tenía modificaciones sin commit. Por tanto, las reglas descritas de ese archivo corresponden a su contenido local y pueden diferir de HEAD o de lo que se publique después. La configuración y la disponibilidad reales de un proveedor dependen del entorno.

Las instrucciones contenidas en un prompt expresan lo que se solicita al modelo; no garantizan por sí solas que el modelo lo cumpla. Los resultados citados de validaciones anteriores se identifican como evidencia histórica, no como pruebas ejecutadas para redactar esta guía.

## 1. Tres responsabilidades distintas

| Componente | Función | Unidad principal |
| --- | --- | --- |
| Verity News | Consulta y análisis editorial de noticias, incluidos resumen, indicios de sesgo y trazabilidad interna. | Artículo individual. |
| Media Bias Atlas | Selección de noticias políticas, estimación ideológica por noticia y agregación para explorar y comparar medios. | Artículo político y perfil agregado del medio. |
| AI Observer | Registro y consulta administrativa del uso de IA: operación, modelo, prompt, estado y métricas disponibles. | Ejecución técnica de IA. |

El análisis editorial de Verity, la clasificación ideológica de MBA y el chat RAG son procesos diferentes. AI Observer los observa cuando están instrumentados; no es el método que decide el sesgo de una noticia.

## 2. Verity: análisis de una noticia

### Flujo general

1. El caso de uso [analyze-article.usecase.ts](../../backend/src/application/use-cases/analyze-article.usecase.ts) obtiene la noticia y prepara su contenido, considerando la extracción disponible, su calidad y las reglas de acceso. Los contenidos bloqueados por paywall se tratan mediante el control correspondiente, incluido `PAYWALL_BLOCKED`; no debe presentarse un resultado cacheado como forma de evitarlo.
2. El sistema determina el modo de análisis y pasa al cliente título, fuente, contenido y metadatos de calidad. Se limita el tamaño de entrada; `MAX_ARTICLE_CONTENT_LENGTH` figura actualmente como 8.000 caracteres en [analysis.prompt.ts](../../backend/src/infrastructure/external/prompts/analysis.prompt.ts).
3. [gemini.client.ts](../../backend/src/infrastructure/external/gemini.client.ts) selecciona y rellena la plantilla. En el código revisado, `GEMINI_ANALYSIS_MODEL` es `gemini-2.5-flash`. Que aparezca en código no acredita por sí mismo acceso o disponibilidad efectiva en un entorno.
4. El cliente solicita una respuesta estructurada JSON, la procesa y normaliza. Existe un prompt auxiliar de reparación JSON para respuestas defectuosas y manejo de errores de formato; no debe confundirse una reparación de formato con una verificación factual.
5. El resultado se devuelve y puede persistirse o reutilizarse según las reglas de caché y modo. El intento de generar y guardar embeddings para búsqueda se trata por separado: su fallo no implica necesariamente que el análisis editorial haya fallado.

Fuentes complementarias: [FEATURE_PAYWALL_JINA_JSON_REPAIR.md](../FEATURE_PAYWALL_JINA_JSON_REPAIR.md), [SCORING_VNEXT.md](../sprints/SCORING_VNEXT.md) y el código del caso de uso. Los documentos de sprint describen decisiones históricas y deben contrastarse con el código cuando difieran.

### Plantillas y selección

Las plantillas están en [analysis.prompt.ts](../../backend/src/infrastructure/external/prompts/analysis.prompt.ts). La selección se encuentra en `getAnalysisPromptDescriptor` de [gemini.client.ts](../../backend/src/infrastructure/external/gemini.client.ts):

| Modo efectivo | Plantilla | Propósito documentado en el código |
| --- | --- | --- |
| `standard` | `ANALYSIS_PROMPT`, alias de `ANALYSIS_PROMPT_VNEXT` | Análisis textual con escalas, trazabilidad y ejemplos. |
| `low_cost` | `ANALYSIS_PROMPT_LOW_COST` | Variante compacta orientada a reducir coste de entrada. |
| `moderate` | `ANALYSIS_PROMPT_MODERATE` | Variante intermedia; la versión antigua que sigue en el archivo está comentada. |
| `deep` | `ANALYSIS_PROMPT_DEEP` | Variante de análisis más extenso. |

El modo solicitado y el modo efectivo se resuelven en el cliente; no debe suponerse que toda petición utiliza siempre la misma plantilla. La plantilla se rellena en tiempo de ejecución con variables del artículo. Los ejemplos incluidos en vNext son *few-shot*: muestran al modelo ejemplos de la forma de respuesta esperada, no constituyen una calibración estadística demostrada.

### Qué evalúa y qué significan los campos

El prompt vNext pide evaluar únicamente la información contenida en el bloque del artículo: lenguaje, encuadre, atribuciones y señales textuales. El texto se delimita como entrada no confiable y se instruye al modelo para que no siga instrucciones presentes en él. El cliente contiene medidas adicionales de tratamiento de patrones de inyección; ninguna medida aislada garantiza inmunidad frente a entradas adversarias.

| Resultado | Interpretación |
| --- | --- |
| `summary` | Resumen editorial del contenido disponible; las instrucciones contemplan entradas incompletas y resúmenes más breves. |
| `biasRaw` | Escala solicitada de -10 a +10 para el sesgo del artículo. |
| `biasScoreNormalized` | Magnitud normalizada `abs(biasRaw)/10`, de 0 a 1: pierde el signo, por lo que no debe tratarse como dirección ideológica. |
| `biasIndicators`, `biasComment` | Indicios y explicación vinculados al texto; las reglas y el número máximo varían con la plantilla y el procesamiento. |
| `articleLeaning`, `biasLeaning`, `leaningConfidence` | Etiquetas y confianza estimada del encuadre. La confianza del modelo no equivale a una probabilidad estadística validada. |
| `reliabilityScore` | Valoración solicitada de calidad de atribuciones y evidencia interna, no una medida de verdad externa. |
| `traceabilityScore` | Valoración solicitada de trazabilidad de fuentes y atribuciones dentro del material recibido. |
| `factualityStatus`, `evidence_needed`, `should_escalate` | Estado factual, evidencia que faltaría y necesidad de revisión adicional, según el contrato del análisis. |
| `factCheck.verdict` | `SupportedByArticle`, `NotSupportedByArticle` o `InsufficientEvidenceInArticle`: relación con el artículo, no un veredicto externo de verdad o falsedad. |

La guía histórica [SCORING_VNEXT.md](../sprints/SCORING_VNEXT.md) documenta una escala de fiabilidad interna: 0–29, 30–49, 50–69, 70–84 y 85–100, desde ausencia de atribuciones hasta trazabilidad interna más completa. Son categorías solicitadas al modelo, no una certificación independiente. El prompt local también contiene reglas de calibración ligadas a indicadores citados y calidad de entrada; consultar la variante activa y el posprocesado antes de atribuir una regla exacta a todos los modos.

**Límite central:** el análisis textual no verifica automáticamente los hechos contra fuentes externas. Un texto puede estar bien atribuido y aun así contener afirmaciones falsas; un resultado con poca información no demuestra neutralidad ni falsedad.

## 3. MBA: análisis ideológico y perfil de un medio

### Selección de artículos políticos

MBA ingiere artículos de feeds asociados a medios y aplica una clasificación previa. [ClassifyPoliticalArticleUseCase.ts](../../media-bias-atlas/backend/src/application/use-cases/classification/ClassifyPoliticalArticleUseCase.ts) usa el **título**: normaliza mayúsculas, acentos y puntuación y cuenta coincidencias en listas de señales políticas fuertes, contextuales y de descarte.

El cálculo local asigna dos puntos a una coincidencia fuerte y uno a una contextual; las señales de descarte tienen peso dos. Las reglas comparan esos recuentos para decidir si el titular se marca como político. La razón y el estado se guardan con la clasificación. Un título vacío genera fallo; uno ambiguo o sin palabras reconocidas puede quedar como no político.

Es una heurística basada en listas, no una clasificación semántica exhaustiva: puede equivocarse con polisemia, idioma, cambios de actualidad o titulares que omiten contexto. Los detalles históricos están en el [informe MBA, sprint 5](../../media-bias-atlas/docs/MEDIA_BIAS_ATLAS_INFORME_SPRINTS.md).

### Estimación por artículo

[AnalyzeArticleBiasUseCase.ts](../../media-bias-atlas/backend/src/application/use-cases/bias-analysis/AnalyzeArticleBiasUseCase.ts) coordina el análisis y su persistencia. El [prompt MBA](../../media-bias-atlas/backend/src/infrastructure/ai/articleBiasPrompt.ts) pide al proveedor usar el titular y los metadatos disponibles, devolver JSON estricto y elegir entre `LEFT`, `CENTER_LEFT`, `CENTER`, `CENTER_RIGHT`, `RIGHT` y `UNCLEAR`, además de confianza, resumen y justificación breve. Cuando no hay evidencia suficiente, la instrucción pide `UNCLEAR` y baja confianza.

La entrada construida contiene identificador, título, URL y fecha de publicación. **El cuerpo completo no se envía en este flujo.** La presencia de una URL en el prompt no demuestra que el modelo haya accedido al artículo. El caso de uso y el parser registran el estado y tratan respuestas inválidas; la documentación de los sprints 6 y 7 describe la reutilización de análisis ya completados y los estados de fallo.

Las implementaciones de proveedor se encuentran en [GeminiArticleBiasAIProvider.ts](../../media-bias-atlas/backend/src/infrastructure/ai/GeminiArticleBiasAIProvider.ts), [OpenAICompatibleArticleBiasAIProvider.ts](../../media-bias-atlas/backend/src/infrastructure/ai/OpenAICompatibleArticleBiasAIProvider.ts) y [DisabledArticleBiasAIProvider.ts](../../media-bias-atlas/backend/src/infrastructure/ai/DisabledArticleBiasAIProvider.ts). La selección depende de la configuración del entorno; la existencia de un adaptador no demuestra que esté habilitado o validado con llamadas reales.

### Agregación por medio

El [perfil de dominio](../../media-bias-atlas/backend/src/domain/entities/OutletBiasProfile.ts) conserva recuentos y distribución de etiquetas. La regla actual requiere **al menos cinco análisis completados** para salir de `INSUFFICIENT_DATA`. La etiqueta más frecuente solo se presenta como dominante si supera la lógica de empate y alcanza al menos el 40 % de los análisis completados; puede no haber etiqueta dominante incluso con muestra suficiente.

Según [ADR-004](../adrs/ADR-004-mba-sample-dates.md), la cohorte es histórica acumulada: análisis completados con etiqueta no nula de artículos marcados políticos del medio. Las fechas de publicación y de análisis se muestran cuando existen, junto con la cobertura de fechas; no se impone una caducidad automática ni se infiere un periodo común para dos medios comparados.

Cinco artículos son un umbral funcional del MVP, no una muestra necesariamente representativa. La distribución depende de qué feeds se ingieren, qué titulares pasan la heurística, qué análisis se completan y de sus fechas. El resultado es una **estimación sobre esa muestra**, no un juicio definitivo sobre el medio.

## 4. Chat y búsqueda RAG: función relacionada, no análisis de sesgo

La recuperación aumentada con generación (RAG) busca material relevante para una pregunta y utiliza la evidencia recuperada para responder o abstenerse. No debe confundirse con las puntuaciones editoriales ni con el perfil ideológico agregado.

Existen plantillas de chat en [rag-chat.prompt.ts](../../backend/src/infrastructure/external/prompts/rag-chat.prompt.ts), [grounding-chat.prompt.ts](../../backend/src/infrastructure/external/prompts/grounding-chat.prompt.ts) y [general-chat.prompt.ts](../../backend/src/infrastructure/external/prompts/general-chat.prompt.ts). Hay además una implementación de recuperación y verificación en `backend/src/infrastructure/rag/`; la ruta efectiva depende de la configuración activa.

El [cierre técnico local de Hito 3](../specs/verity-ecosystem/hito3-closure.md) documenta un espacio paralelo de embeddings de 768 dimensiones, selección de frases literales y abstención cuando falta evidencia. Recoge una evaluación previa sobre corpus **sintético**: 31/32 respuestas positivas y 32/32 abstenciones negativas en su partición de validación. Ese resultado corresponde al protocolo y entorno documentados, no acredita exactitud general ni aceptación de producto. El código también conserva rutas y constantes legacy; no se debe asumir que la mera presencia de una constante indica qué recorrido RAG está activo.

## 5. AI Observer, trazabilidad y privacidad

Los servicios de observabilidad registran metadatos de operaciones instrumentadas, como módulo, operación, proveedor, modelo, estado, latencia, versión de prompt, correlación, tokens y coste estimado cuando están disponibles. La gestión de versiones se realiza mediante `prompt-registry.service.ts` en los backends; el registro permite relacionar una ejecución con una plantilla, sin convertir el panel en una fuente de verdad sobre la exactitud del análisis.

En Verity están los servicios bajo `backend/src/infrastructure/observability/`; MBA tiene servicios equivalentes bajo `media-bias-atlas/backend/src/infrastructure/observability/`. La pantalla y el agregador están en `frontend/app/admin/ai-usage/` y `frontend/app/api/internal/ai-usage/`. La autorización administrativa se comprueba en servidor; el diseño y las limitaciones se describen en las [fases de observabilidad](AI_OBSERVABILITY_PHASE_1.md) y en la [fase de UI](AI_OBSERVABILITY_PHASE_4_UI.md), teniendo en cuenta que estos documentos son históricos.

Tokens desconocidos y precios no disponibles no deben presentarse como cero ni inventarse. El coste registrado es una estimación, no necesariamente la factura real. Evitar registrar secretos, contenido completo sensible o respuestas íntegras sin una necesidad y política explícitas.

## 6. Sesión visual local y evaluación

La sesión manual de Hito 4, descrita en el archivo local aún no versionado `docs/specs/verity-ecosystem/hito4-local-session.md`, utiliza datos ficticios y análisis precargados sintéticos. Indica que los nuevos análisis de noticias y los análisis IA de MBA están desactivados en esa primera ronda; búsqueda y chat de artículo pueden usar IA real dentro del presupuesto de pruebas. Por tanto, ver un análisis precargado en esa sesión no demuestra que se haya generado en esa interacción.

La [matriz de aceptación](../specs/verity-ecosystem/v2-acceptance-matrix.md) distingue verificación técnica local, evaluación anterior y revisión humana pendiente. No se ha ejecutado ninguna prueba de IA ni se ha validado una ejecución de la aplicación al redactar esta guía.

## 7. Límites y documentación pendiente

- Los modelos pueden producir etiquetas, citas o explicaciones incorrectas; las instrucciones y el parseo no sustituyen una evaluación independiente.
- El análisis de Verity se limita al contenido realmente extraído y enviado. Una puntuación de trazabilidad interna no verifica hechos en fuentes primarias externas.
- MBA clasifica política con una heurística de titulares y estima ideología con titular y metadatos. La muestra mínima no garantiza representatividad y los periodos comparados pueden ser diferentes.
- Las variantes de prompt, el posprocesado y los contratos pueden evolucionar. Hay documentos históricos que describen versiones o umbrales anteriores; ante discrepancias, revisar código, fecha y estado del árbol de trabajo.
- Para defender científicamente los resultados siguen siendo necesarias evaluaciones representativas, criterios y conjuntos de referencia versionados, análisis de errores por idioma y tipo de medio, revisión humana y límites de uso explícitos. La evidencia sintética de RAG no valida por sí sola la calidad del análisis ideológico.

## 8. Índice de fuentes

- [Plantillas de análisis de Verity](../../backend/src/infrastructure/external/prompts/analysis.prompt.ts) y [cliente Gemini](../../backend/src/infrastructure/external/gemini.client.ts).
- [Reglas de scoring vNext](../sprints/SCORING_VNEXT.md) y [gestión de paywall, extracción y JSON](../FEATURE_PAYWALL_JINA_JSON_REPAIR.md).
- [Clasificación política MBA](../../media-bias-atlas/backend/src/application/use-cases/classification/ClassifyPoliticalArticleUseCase.ts), [prompt MBA](../../media-bias-atlas/backend/src/infrastructure/ai/articleBiasPrompt.ts) y [perfil agregado](../../media-bias-atlas/backend/src/domain/entities/OutletBiasProfile.ts).
- [Informe de sprints MBA](../../media-bias-atlas/docs/MEDIA_BIAS_ATLAS_INFORME_SPRINTS.md) y [ADR-004 de muestra y fechas](../adrs/ADR-004-mba-sample-dates.md).
- [Cierre local RAG](../specs/verity-ecosystem/hito3-closure.md), [matriz de aceptación](../specs/verity-ecosystem/v2-acceptance-matrix.md) y [plan de observabilidad](../../media-bias-atlas/docs/PLAN_FEATURE_AI_OBSERVABILITY_AUDIT.md).
