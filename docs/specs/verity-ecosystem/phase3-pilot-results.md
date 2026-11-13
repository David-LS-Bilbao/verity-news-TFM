# Piloto D3 — resultados reales y análisis local

Fecha: 2026-11-12. Ejecución única `d3-pilot-v1`, con [autorización](pilot-authorization.md) de hasta 0,10 USD y máximo 72 intentos. Rama `integration/verity-ecosystem`, base `d1858dc` más cambios locales de fases 2/3; sin stage/commit/push. **Piloto completado; D3 y el cambio de modelo de producción siguen pendientes.**

## Ejecución comprobada

- La clave configurada por el usuario se inyectó únicamente en el proceso del piloto, sin mostrarla ni guardarla en el repositorio. No se leyeron archivos de credenciales.
- La huella del plan coincide exactamente con la aprobada: `958b45ddfbbdb2eab356248d6709719de1e64b275d8d37f09958e7679352c526`.
- **72/72 peticiones, todas HTTP 200**, 36 por candidato; sin reintentos, fallos ni reservas ambiguas. Se obtuvieron y validaron 72 vectores de 768 dimensiones, normalizados L2 y separados por espacio.
- Corpus original ficticio: 16 documentos y 20 preguntas, 16 respondibles y cuatro sin respuesta. No se enviaron noticias del usuario, datos de producción ni conversaciones privadas.
- No se conectó a bases ni se cambió el modelo/índice de la aplicación. No se ejecutó reindexación o generación de respuestas.

## Resultados con el umbral previsto de 0,25

| Candidato | Peticiones correctas | Recall@3 | MRR@3 | Preguntas sin respuesta rechazadas | Mediana de petición | p95 de petición |
| --- | --- | --- | --- | --- | --- | --- |
| `gemini-001-768` | 36/36 | 1,00 | 1,00 | 0/4 | 276 ms | 367 ms |
| `gemini-2-768` | 36/36 | 1,00 | 1,00 | 0/4 | 317 ms | 370 ms |

Los dos modelos recuperaron todos los documentos relevantes dentro del top 3 y colocaron un relevante en primer lugar en las 16 preguntas respondibles. **Ninguno rechazó las cuatro preguntas sin respuesta con 0,25.** Se incumple el objetivo propuesto de abstención; el resultado no autoriza activar un candidato con ese umbral.

Los tiempos miden petición hasta JSON/vector validado desde este equipo, excluyendo persistencia, búsqueda en DB y generación. Son una sola ejecución secuencial, sin repeticiones ni control de calentamiento; no prueban una diferencia general de velocidad entre modelos.

## Sensibilidad posterior, sin llamadas adicionales

Se creó `analyze-saved.cjs` para recalcular sobre los vectores guardados, sin acceder al proveedor. El resultado a 0,25 coincide exactamente con el informe original. Se verificó también Recall sobre todos los documentos relevantes: usar solamente la similitud del primer resultado no habría sido suficiente para ello.

| Candidato | Mínimo score del mejor relevante en preguntas respondibles | Máximo score en preguntas sin respuesta | Recall@3 / MRR@3 a 0,60 | Rechazo negativo a 0,60 |
| --- | --- | --- | --- | --- |
| `gemini-001-768` | 0,67024 | 0,56809 | 1,00 / 1,00 | 4/4 |
| `gemini-2-768` | 0,66127 | 0,56531 | 1,00 / 1,00 | 4/4 |

**0,60 es una hipótesis de calibración, no un umbral validado para producción.** Se ha observado después de medir los mismos 20 casos. No se ha aplicado a la aplicación. Las escalas absolutas de coseno no se comparan directamente entre espacios ni prueban que un documento contenga la respuesta factual: por ejemplo, preguntar una contraseña del wifi de un museo puede recuperar una noticia del museo aunque la contraseña no figure en ella.

## Límites y decisión

No hay ganador demostrado ni cambio de modelo aprobado. La mitad de las preguntas positivas son fáciles para Recall@3: cinco tienen un único candidato tras filtros y otras tres tienen tres candidatos. Ciudad, idioma y fecha se filtran antes del ranking; el cero fuera de ámbito acredita ese filtro del evaluador, no una capacidad autónoma del modelo ni filtros ya implementados en el adaptador de producción.

El corpus es pequeño y sintético, con etiquetas iniciales sin revisión independiente. Los cuatro negativos son insuficientes para certificar una tasa poblacional del 95 %. Faltan distractores cercanos y preguntas sobre hechos ausentes pero temáticamente similares, noticias reales permitidas, textos largos, fragmentación, contenido incompleto y un conjunto independiente de evaluación. No se evaluaron afirmaciones/citas del generador, ANN/pgvector con estos embeddings reales ni el flujo completo del producto.

El siguiente lote debe ampliar/revisar el corpus, separar calibración y validación, fijar el umbral antes de medir el conjunto independiente y comprobar recuperación/abstención. Después podrá decidirse D3 y ensayarse el almacenamiento paralelo y retorno del [borrador ADR](../../adrs/ADR-002-embedding-migration-draft.md). El umbral heredado de otro espacio no debe trasladarse automáticamente.

## Presupuesto y trazabilidad

Reserva conservadora total: **0,070092 USD**, inferior al techo autorizado de 0,10 USD. Desglose: 0,011088 USD para 001 y 0,059004 USD para 2. Se reserva el máximo de entrada por petición, redondeado hacia arriba, a las [tarifas oficiales revisadas](https://ai.google.dev/gemini-api/docs/pricing). **No es el coste facturado:** `actualBilledCostUSD` permanece desconocido; no se ha consultado la facturación de la cuenta ni se inventa consumo por tokens no devueltos.

Se han consumido los 72 intentos autorizados. El resto nominal hasta el techo no autoriza nuevas peticiones, otra ejecución o cambios del producto. La ejecución se cierra; los análisis posteriores reutilizan el ledger sin red.

Resumen sin vectores ni credenciales: [d3-pilot-v1.summary.json](../../../tools/embedding-eval/results/d3-pilot-v1.summary.json). Incluye huellas del dataset/plan, resultados por pregunta, sensibilidad agregada y hashes de los artefactos locales. Ledger completo y salida original quedan ignorados en `tmp/phase3/`; no se copian claves o archivos privados al informe.

Reproducción local sin red:

```powershell
node tools/embedding-eval/analyze-saved.cjs tmp/phase3/embedding-pilot-d3-pilot-v1.json
node --test tests/harness/embedding-saved-analysis.test.cjs
```

Se añadieron tres regresiones del análisis posterior: conservar la diferencia entre recuperar uno o todos los relevantes, separar abstención/recuperación y rechazar puntuaciones inválidas. Las comprobaciones de esta ejecución no se presentan como una nueva corrida de las suites de aplicación históricas.

## Comprobación final local

El harness completo posterior al piloto supera 68 pruebas, sin red en sus verificadores: `npm.cmd run test:harness`. Se comprueban enlaces locales, `git diff --check`, hash del ledger y exclusión Git de los artefactos de ejecución. El resumen sin credenciales/vectores queda disponible para versionar. Rama de integración conservada, sin stage/commit/push; `main` permanece en `f081f4c`.
