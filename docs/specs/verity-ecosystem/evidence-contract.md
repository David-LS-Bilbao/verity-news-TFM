# Contrato local de respuesta con evidencia

Fecha: 2026-11-13. Estado: prototipo aislado, sin activación en el producto; adaptadores de evaluación preparados posteriormente y aún sin ensayo real. D3 permanece abierta.

## Propósito y límite de confianza

La calibración D3 mostró que la similitud temática no acredita que una fuente responda la pregunta. Este prototipo separa recuperación, propuesta de fragmentos y verificación semántica. Una cita literal válida es una comprobación estructural; no prueba por sí sola que el contenido responda la pregunta. Las pruebas con dobles verifican el control del flujo, no la precisión de un futuro modelo.

Código: [contratos](../../../backend/src/domain/services/evidence-answer.interface.ts), [caso de uso](../../../backend/src/application/use-cases/answer-from-evidence.usecase.ts), [SHA-256](../../../backend/src/infrastructure/security/sha256-evidence-fingerprinter.ts) y [contexto de calibración](../../../tools/embedding-eval/evidence-calibration-context.cjs).

## Entrada y propuesta

La entrada del caso de uso contiene exclusivamente `question` y `sources`. Cada fuente contiene `id`, `text` y `sourceHash`: SHA-256 hexadecimal minúsculo de los bytes UTF-8 del texto exacto, sin normalización. El hash no acredita autenticidad periodística. Se rechazan hashes obsoletos antes de consultar al proponente. Se copian y congelan los datos antes de cualquier espera.

Límites: pregunta y texto de cada fuente de hasta 2000 unidades UTF-16; máximo tres fuentes, tres fragmentos y 1000 unidades citadas en total. Identificadores únicos y acotados; texto no vacío y Unicode bien formado. Los objetos tienen claves exactas, sin propiedades accesoras ni extras. El caso de uso rechaza entradas inválidas con `ValidationError`.

El proponente recibe `version: evidence-answer/v1`, pregunta y fuentes con alias `s1`, `s2`, `s3`. Puede devolver:

- `decision: answer`, `answerEvidenceIndex` y `evidence`, además de la versión. Cada fragmento contiene `sourceId`, `sourceHash`, `start`, `end`.
- `decision: abstain`, versión y motivo `insufficient_evidence`, `ambiguous_evidence` u `out_of_scope`.

Los desplazamientos son unidades UTF-16 sobre el texto exacto: inicio incluido y final excluido. Se rechazan índices fraccionarios o fuera de rango, fragmentos vacíos, duplicados, hashes o fuentes distintos y cortes de un par sustituto. No se acepta una respuesta factual libre del proponente.

## Verificación semántica obligatoria

Un puerto distinto recibe versión `evidence-support/v1`, versión de propuesta, pregunta, fuentes con alias, fragmentos e índice de respuesta. El servidor añade `requestDigest`, SHA-256 del conjunto ordenado completo y de la correspondencia con los identificadores originales. Esos identificadores no se envían en claro al verificador. La huella vincula pregunta, contenido y versión de las fuentes, elección de fragmentos y versiones del contrato; no es una firma ni prueba semántica.

La respuesta de verificación tiene exactamente versión, `requestDigest` y decisión `supported`, `not_supported` o `uncertain`. Una respuesta solo se entrega tras `supported` con huella coincidente. Su texto es la cita exacta seleccionada, junto a las citas y los identificadores de entrada restaurados. No se genera una paráfrasis para el lector en esta versión.

La evaluación futura deberá comprobar relación con la pregunta, entidad, atributo, unidad, fecha y negación. Por ejemplo, citar «setenta minutos» no permite responder cuántas plazas tiene un servicio. Una negación explícita puede contestar correctamente una pregunta. Una fecha de publicación no equivale a la fecha del acontecimiento solicitado.

Los dos puertos son roles separados, pero utilizar dos llamadas al mismo modelo no garantiza errores independientes. Un doble que responde `supported` no certifica groundedness. Tampoco estas pruebas certifican resistencia de un modelo real a instrucciones maliciosas incluidas en noticias.

## Estados y límites de ejecución

La salida distingue `answer`, `abstain` y `unavailable`. Sin fuentes se abstiene sin llamadas. Un veredicto negativo o incierto produce abstención. Un formato inválido, fallo del adaptador, fallo de huella o timeout produce indisponibilidad: no se presenta como ausencia de información periodística. Las ramas sin respuesta no incluyen texto factual.

Máximo una propuesta y, si es válida, una verificación; sin reintentos automáticos. Cada etapa admite de 1 a 10000 ms, con 5000 ms predeterminados. Se envía señal de cancelación al agotar el plazo y se ignoran respuestas tardías. Esto no garantiza que un proveedor deje de facturar si su adaptador ignora la cancelación. No existe presupuesto implícito para llamadas reales.

## Calibración sin filtración de etiquetas

La herramienta local exige un candidato de recuperación explícito y los embeddings ya guardados del ensayo D3. Selecciona las tres fuentes con mayor puntuación únicamente dentro de calibración. No elige modelo para el producto ni usa las etiquetas de relevancia para seleccionar fuentes.

Solo su campo `input` puede enviarse al caso de uso: pregunta literal y fuentes con identificadores opacos y hashes. `sourceMap` y `retrievalProfile` son metadatos internos para trazabilidad; no se envían a los puertos. Quedan fuera los identificadores de preguntas y corpus, `answerable`, `relevantIds`, `topicalIds`, `missingFact`, `evidence`, `expectedAnswer`, `split` y `family`. Las consultas reservadas se rechazan. La huella del caso de uso se vincula a los identificadores de entrada que recibe; la trazabilidad del corpus permanece en el sobre interno.

## Integración y siguiente puerta de calidad

No se han añadido rutas, registro de dependencias, SDK de modelo, configuración Firebase ni acceso a bases. El chat activo y su modelo e índice conservan su comportamiento anterior; este prototipo no soluciona por sí solo el adaptador legacy retirado.

Antes de activar cualquier respuesta: definir y versionar adaptadores reales y prompts, referencia revisada, criterios de evidencia correcta y abstención, presupuesto máximo y plan de ejecución sin filtración de etiquetas. Calibrar primero y congelar configuración antes de puntuar el conjunto reservado. Mantener D3 bloqueada si no supera los criterios. Una nueva evaluación real requiere un plan y presupuesto propios; los permisos de los dos pilotos cerrados no se reutilizan.

## Preparación posterior de evaluación

El [plan de calibración real](phase3-evidence-evaluation-plan.md) añade un adaptador Gemini y un transporte HTTP aislados del producto. El modelo propone citas; los offsets y hashes se calculan localmente. El puerto de verificación sigue vinculado a requestDigest, pero el modelo recibe solo pregunta/textos/citas y devuelve una decisión: el adaptador vincula esa respuesta al contexto actual. Los prompts y código están ligados a la huella del plan. Su presencia no acredita acceso al proveedor, calidad real ni autorización de gasto.
