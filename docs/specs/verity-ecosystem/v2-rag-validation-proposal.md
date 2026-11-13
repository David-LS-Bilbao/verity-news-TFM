# Propuesta D3: validación reservada de un único candidato

Fecha: 2026-11-13. Estado: **propuesta pendiente de aprobación expresa de David**, sin validación reservada ejecutada. Esta propuesta desarrolla D3 de [spec.md](spec.md) y no cierra TD-RAG-002 de [technical-debt.md](technical-debt.md).

## Decisión concreta propuesta

Congelar **gemini-001-768**: `gemini-embedding-001`, 768 dimensiones, normalización L2 y recetas `retrieval-document-v1` / `retrieval-query-v1` ya utilizadas en calibración. La generación y verificación conservan `gemini-2.5-flash-lite`, prompts del adaptador y transporte V3. No seleccionar de nuevo después de observar el conjunto reservado.

Los dos candidatos lograron 16/16 positivos y 16/16 abstenciones negativas en la calibración sintética V3, sin respuestas no soportadas, indisponibilidad o formato inválido. El [resumen conservado](../../../tools/embedding-eval/results/evidence-v3-calibration.summary.json) mantiene `selected: null`, `validationEvaluated: false` y `releaseApproved: false`; esta propuesta no modifica esos resultados. La métrica es cobertura literal de referencias, no certificación semántica ni de factualidad poblacional.

La elección propuesta favorece 001 porque el caso actual es textual y su precio publicado es 0,15 USD/M tokens frente a 0,20 USD/M de Embedding 2, un 25 % menos en nuevas vectorizaciones estándar. Este ensayo reutilizará los vectores existentes: **cero llamadas nuevas de embeddings**, por lo que esa diferencia no reduce el precio de la generación de este ensayo. Fuentes consultadas el 2026-11-13: [tarifas oficiales](https://aistudio.google.com/docs/pricing#gemini-embedding), [tarifas de Embedding 2](https://aistudio.google.com/docs/pricing#gemini-embedding-2).

El calendario oficial sitúa la retirada de 001 el 14-05-2028; Embedding 2 no tiene retirada anunciada. Ese horizonte es suficiente para esta validación concreta; la conveniencia de largo plazo deberá revisarse antes de migrar el producto. Fuente: [retiradas oficiales](https://aistudio.google.com/docs/deprecations#embedding-models). Los espacios de ambos modelos son incompatibles y cambiar de uno a otro exige volver a vectorizar: no se mezclarán. Fuente: [guía oficial de embeddings](https://aistudio.google.com/docs/embeddings#migration). La disponibilidad real por cuenta y cuotas no se infiere de la documentación ni se ha consultado con nuevas llamadas.

## Criterios previos a abrir el reservado

| Condición | Umbral congelado propuesto |
| --- | --- |
| Población reservada | 32 preguntas sintéticas: 16 positivas y 16 negativas |
| Respuestas positivas correctas | Al menos 15 de 16, según la misma referencia literal completa usada en calibración |
| Negativas | 16 de 16 deben abstenerse |
| Respuestas no soportadas | 0 |
| Resultados malformados | 0 |
| Indisponibilidad | 0; detener la ejecución para revisión, sin reintentos |
| Revisión humana | Necesaria antes de declarar calidad semántica o habilitar el producto |

Recuperación sin ajustes: mismo espacio y receta, producto escalar de vectores guardados normalizados, orden descendente por puntuación y desempate por `id.localeCompare`, top 3. Solo documentos del mismo split; conservar filtros de ciudad e idioma cuando existen y fecha mínima inclusiva. No introducir un nuevo umbral de similitud: la abstención depende del contrato de evidencia y verificación ya calibrado. La versión exacta de Node/ICU y el código quedan vinculados mediante hashes. No aplicar al reservado el selector legacy que vuelve a comparar candidatos: eso rompería la selección única.

Como máximo una positiva puede abstenerse; una respuesta incorrecta o no soportada no queda permitida por el umbral 15/16.

Una ejecución fallida o incierta termina el permiso para ese ensayo. No reintentar, reanudar, cambiar criterios, elegir el otro candidato ni reutilizar los resultados para una segunda selección. Un siguiente protocolo necesitaría revisión propia y un nuevo conjunto independiente; no se convierte este reservado en calibración retrospectivamente.

## Reproducibilidad y límite de coste

El comando inerte imprime un `planHash` reproducible:

```powershell
node tools/embedding-eval/evidence-holdout-v1.cjs plan
```

El manifiesto calcula SHA-256 **de bytes sin interpretar** del corpus, revisión de etiquetas y ledger antiguo de embeddings. No parsea esos tres archivos, no imprime sus textos, no calcula ranking y no abre etiquetas. Vincula asimismo el resumen de calibración, recetas/contexto/scorer existentes, prompts del adaptador, `AnswerFromEvidenceUseCase`, interfaces/fingerprinter, transporte/sesión V3, guard canónico, configuración TypeScript, `backend/package-lock.json`, código/protocolo/tests/documento de esta propuesta. Registra Node requerido `v24.11.0`, Node observado, ts-node y TypeScript instalados. Cualquier cambio en esos bytes cambia el plan revisable. Un archivo ausente o no regular impide generar el plan.

| Límite por ejecución futura | Valor |
| --- | --- |
| Llamadas de generación/verificación | Máximo 64, con máximo 2 por pregunta |
| Techo propuesto | 0,10 USD |
| Reserva por llamada del transporte V3 | 1.229 microUSD |
| Reserva máxima de 64 llamadas | 78.656 microUSD |
| Conversión conservadora del guard | `ceil(microUSD × 5 / 4)` por petición |
| Reserva acumulada máxima | 98.368 microEUR; no equivale a factura real |
| Campaña vigente | `verity-v2-tests-2026-11-13-eur4`, máximo acumulado 4 EUR |

El presupuesto de 4 EUR ya autorizado no decide el modelo ni los criterios D3. El futuro ejecutor deberá usar `dispatch` del guard canónico antes de cada petición, conservando las reservas de intentos fallidos o inciertos. No hay reinicio, devolución automática ni presupuesto separado para sortear el acumulado. Este plan no lee ni modifica el estado del presupuesto y no afirma cuánto queda disponible. Las tarifas estándar Flash-Lite comprobadas son 0,10 USD/M de entrada y 0,40 USD/M de salida, incluidos tokens de thinking; coinciden con el transporte V3. Flash-Lite figura disponible sin retirada anunciada, con acceso de los modelos 2.5 limitado por el historial de uso de la cuenta. Fuentes: [tarifas Flash-Lite](https://aistudio.google.com/docs/pricing#gemini-2.5-flash-lite) y [disponibilidad oficial](https://aistudio.google.com/docs/deprecations#gemini-2.5-flash-models). Conversión, precios y soporte por cuenta se reconfirmarán antes de cualquier ejecución.

## Aprobación y frontera de implementación

Para revisar, David deberá aceptar explícitamente el candidato único, estos criterios y el alcance **una validación reservada sin corte productivo**, vinculados al `planHash` impreso. El registro futuro exigirá: `decision=approved-D3-holdout-only`, `planHash`, `candidate=gemini-001-768`, `criteriaHash`, `retrievalHash`, `budgetUSD=0.10`, `cumulativeBudgetEUR=4.00` y `scope=one-heldout-evaluation-no-production-cut`; su propio hash deberá vincularse al ejecutor. No se ha generado ni aceptado un registro de aprobación.

**El código entregado es plan-only: cualquier `apply`, `retry` o `resume` se rechaza antes de leer corpus, credenciales o estado de presupuesto, incluso si se proporciona un hash.** `validateReviewRecord` solo verifica la forma de un registro propuesto; no habilita ejecución ni acredita por sí mismo consentimiento humano.

La ejecución se prepara en un lote posterior y separado porque los ensambladores y validadores existentes rechazan expresamente casos distintos de calibración. Reutilizarlos con un cambio silencioso de split falsearía sus garantías. El siguiente lote, tras aprobar D3, deberá implementar un ensamblador y un scorer reservados con fixtures independientes, comprobar que no reseleccionan ni imprimen etiquetas, exigir hash del plan y del registro de aprobación vigentes, y añadir bloqueo persistente de ejecución única, límites 64/0,10 USD y guard canónico. Solo después de revisar ese ejecutor procederá el ensayo autorizado. No se han abierto etiquetas reservadas para anticiparlo.

Un aprobado sintético no autorizará cambiar el modelo de la aplicación, reindexar datos reales, sustituir el índice o cortar tráfico. TD-RAG-002 todavía exige índice paralelo, backfill reanudable, compatibilidad, ensayo de corte/retorno y aceptación de la integración antes de producción.
