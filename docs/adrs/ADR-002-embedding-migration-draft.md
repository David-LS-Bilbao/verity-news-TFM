# D3 — decisión local de espacio vectorial y migración paralela

Estado: **aceptado para integración técnica local; activación/migración productiva pendientes**. Actualizado:2026-11-13. [Expediente de Hito3](../specs/verity-ecosystem/hito3-closure.md). Se conserva el nombre de archivo para no romper referencias históricas.

## Decisión vigente y alcance

Gemini Embedding001/768/L2 en namespace9d45054381772042006f1052ab96dc3f6175a4bb1875eaac2461b3192c10ee86, con recetas explícitas y generación/verificación Flash-Lite2.5. Se adopta evidence-sentences/v1: título como contexto de la misma fuente y selección de una a tres frases literales contiguas, con verificador independiente. La validación real nueva supera31/32positivas y32/32negativas; replay SQL de64vectores/96consultas, backfill durable y retornooff comprobados. No se mezclan espacios ni se modifica la columna legacy. La configuración permanece cerrada fuera del entorno de pruebas acordado; D3 local no es un corte productivo.

La aceptación factual/UAT, presupuesto operativo, inventario/migración y entrega siguen pendientes. Las propuestas y restricciones inferiores documentan los antecedentes de2026-11-12/13; el expediente vinculado fija el estado vigente.

## Antecedentes: problema y alternativas

La columna actual `articles.embedding` es `vector(768)` y carece de procedencia/versionado. El modelo configurado está retirado de Gemini API. Cambiar solo su nombre podría mezclar espacios incompatibles con la misma dimensión. Los dos candidatos del piloto son propuestas de evaluación, no configuración activa.

Alternativas: Gemini Embedding 2 a 768 dimensiones, Gemini Embedding 001 a 768 como comparación de texto, o un modelo local multilingüe. La alternativa local exige concretar hardware, memoria, rendimiento, licencia y operación del VPS; no se ha descargado ni descartado por una medición. La comparación inicial usa Google para acotar la prueba con el proveedor ya integrado, sin asumir que gana por disponibilidad o novedad.

## Diseño propuesto

1. Catálogo inmutable de espacios con proveedor/modelo/revisión documentada, dimensión, recetas/plantillas de documento y consulta, normalización, fragmentación/truncado y su huella. La configuración de generación, escritura y lectura debe resolver el mismo descriptor. Un cambio de receta crea otro espacio.
2. Almacenamiento paralelo por artículo y espacio con vector, hash exacto de entrada, fecha de generación, estado y fallo seguro. Conservar la columna legacy sin etiquetarla automáticamente como procedencia certificada. La dimensión física y el índice del candidato se definen después de D3; no se ha escrito DDL ni migración en esta fase.
3. Lectura con espacio explícito y coincidencia del hash actual, aplicando filtros de ámbito antes del top-K y orden estable. Excluir vacío/obsoleto/no autorizado. Espacio de consulta y documento deben ser compatibles por construcción; no basta comparar longitud.
4. Indexación separada del análisis editorial: registrar pendiente/fallo/listo y reparar vectores sin repetir el análisis ni sus costes. Si cambia el texto mientras se llama al proveedor, no confirmar un vector obsoleto sobre contenido reciente.
5. Backfill nuevo con previsualización, selección/paginación estable, concurrencia, límites de artículos/intentos/tokens/tiempo/coste y estados durables. Confirmar escrituras antes del checkpoint; reanudación idempotente por artículo/espacio/hash. Reconocer coste incierto si se cobra antes de persistir. El script Chroma antiguo no sirve para ello.
6. Evaluar sobre corpus y consultas fijados antes de medir, con revisión humana y conjuntos separados de calibración/validación. Medir recuperación, cobertura, obsolescencia, latencia y coste; después groundedness/citas con revisión factual. No usar el umbral 0,25 heredado sin calibración.
7. Corte explícito solo con D3 aceptada y evidencia, conservando el índice anterior. Como el proveedor anterior está retirado, volver a sus vectores no devuelve por sí solo una búsqueda funcional: el retorno debe contemplar desactivar semántica con estado transparente y mantener lectura de noticias, o un espacio anterior todavía operativo y validado. Ese mecanismo debe implementarse y ensayarse antes de un corte real.

## Condiciones pendientes

Aprobación del piloto/presupuesto y acceso privado al proveedor; revisión de etiquetas y dataset real permitido; mediciones comparables; decisión del espacio/modelo/fragmentación; inventario agregado del corpus; esquema y ensayo de migración/retorno en DB aislada. D3 permanece abierta. No hay reindexación, cambio de proveedor activo ni garantía de RAG de producción en este borrador.

## Evidencia posterior de D3

El primer piloto y el ensayo independiente de embeddings están autorizados y completados, con configuración privada disponible. No son ya prerrequisitos pendientes de ejecución. El ensayo independiente quedó bloqueado en calibración: ningún filtro escalar cumple recuperación y abstención a la vez; no se abre la partición reservada. Antes de decidir modelo/migración debe definirse una comprobación de evidencia/abstención separada de la recuperación temática, con protocolo fijado antes de evaluarla. Resultados: [phase3-validation-results.md](../specs/verity-ecosystem/phase3-validation-results.md). Persisten revisión humana, muestra real permitida, inventario y ensayo del esquema/retorno.


## Implementación experimental posterior — 2026-11-13

Se prepara el candidato gemini-embedding-001/768/L2 en tablas paralelas con descriptor inmutable y receta explícita de fragmentación; no se altera la columna legacy. Migración, backfill y retorno apagado se prueban exclusivamente en bases nuevas y fuentes sintéticas. No se ha aplicado DDL ni reindexación a datos reales. Esta evidencia sustituye la ausencia histórica de DDL, pero no convierte el borrador en decisión productiva.

La evaluación reservada autorizada se detiene en el caso13 sin puntuar; no hay elección productiva de modelo ni validación de la receta con noticias largas. Se conserva el candidato solo como implementación experimental cerrada por defecto. El [informe de Hito3](../specs/verity-ecosystem/hito3-local-results.md) fija el bloqueo, las evidencias y la siguiente revisión independiente necesaria.
