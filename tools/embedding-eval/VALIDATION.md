# Validación independiente D3 v2

Estado histórico de preparación; el ensayo posterior completó 192 peticiones y quedó bloqueado en calibración. Véase [el informe](../../docs/specs/verity-ecosystem/phase3-validation-results.md). El piloto `d3-pilot-v1` mantiene sus 72 intentos consumidos y su límite histórico de 0,10 USD. Este ensayo es distinto y no reutiliza aquella autorización.

## Datos y revisión

`fixtures/news-es-validation-v2.json` contiene 32 noticias originales ficticias y 64 preguntas. Cada partición tiene 16 noticias y 32 preguntas: 16 respondibles y 16 sobre hechos precisos ausentes. Calibración usa Oviedo/Teruel y validación usa Lugo/Jaén; cada consulta conserva ocho documentos candidatos después de filtros. Los eventos, documentos, preguntas y ciudades no se comparten entre particiones. El autor no consultó datos o resultados del primer piloto.

Una revisión por otro agente contrastó las 64 preguntas contra los documentos disponibles. Se corrigió una negativa ambigua sobre una fecha de aprobación que sí podía contestarse negando su premisa: ahora pregunta el espesor del pavimento, dato ausente. Cada positiva incluye respuesta esperada y cita literal; cada negativa registra `missingFact` y sus noticias cercanas. Las fechas se normalizaron a días ISO antes de fijar la huella. `news-es-validation-v2.review.json` vincula la revisión al dataset exacto.

Esta revisión es independiente entre agentes, **no revisión humana experta**. El corpus sintético no permite certificar calidad de producción o exactitud poblacional.

## Protocolo fijado antes de medir

1. Se prueban ambos perfiles existentes de 768 dimensiones, con las mismas recetas versionadas. La anotación de respuestas/citas nunca se envía al proveedor, solo título/texto o pregunta.
2. Se prueban umbrales 0,25–0,95 con paso 0,01, exclusivamente sobre calibración. Cada modelo conserva el umbral más bajo que cumpla todos los criterios.
3. Criterios del ensayo: Recall@3≥0,90, MRR@3≥0,85, rechazo de negativas≥0,95 y cero resultados fuera del ámbito. Se recalcula Recall sobre todos los relevantes, no solo el mejor resultado. Con 16 negativas, ≥0,95 exige 16/16; 15/16 es 0,9375. No se afirma una garantía poblacional del 95 %.
4. Si ningún modelo cumple, el estado es `calibration_blocked`: se detiene la selección sin métricas reservadas y sin cambiar etiquetas/criterios para lograr aprobación.
5. Si hay varios candidatos elegibles, se elige por MRR, Recall y rechazo negativos de calibración, después menor tarifa y finalmente ID estable. La latencia de una sola sesión no decide el empate. La regla se fija ahora, antes de ver resultados.
6. Se persiste una selección inmutable con modelo, espacio, umbral y hashes de datos/protocolo/ledger antes de calcular validación. Un fallo al guardar impide devolver esas métricas.
7. Solo ese candidato se evalúa en la partición reservada, con el umbral ya fijado. Si falla, no se elige después el otro modelo utilizando el mismo conjunto. Cambios posteriores requieren protocolo/dataset nuevos y una nueva evaluación independiente.

Los embeddings de ambas particiones se recogen en la misma ejecución acotada, pero no se calculan métricas reservadas antes de congelar la selección. Se valida la estructura/finitud de todos los vectores; eso no se usa para escoger umbrales. El segundo candidato no recibe métricas de validación para reseleccionarlo después. El almacenamiento de vectores no es una barrera de acceso para un operador: la separación se impone en el flujo de cálculo y sus pruebas.

Una validación favorable aquí se denomina `validation_passed_limited_synthetic`, mantiene `releaseApproved=false` y exige revisión humana/muestra permitida más amplia antes de adoptar el modelo o migrar datos del producto.

## Alcance y presupuesto propuesto

| Concepto | Valor |
| --- | --- |
| Corpus nuevo | 32 documentos +64 preguntas =96 textos por modelo |
| Modelos | `gemini-embedding-001` y `gemini-embedding-2`, 768 dimensiones |
| Máximo | 192 intentos, sin reintentos automáticos |
| Reserva para 001 | 0,029568 USD |
| Reserva para 2 | 0,157344 USD |
| Reserva conservadora total | **0,186912 USD** |
| Nuevo techo propuesto | **0,20 USD**, separado del piloto anterior |
| Cadencia | Una petición a la vez, al menos 2.100 ms entre inicios |

Reserva calculada con máximos de entrada y redondeo por intento, a [tarifas oficiales](https://ai.google.dev/gemini-api/docs/pricing) revisadas el 12/11/2026: 0,15 y 0,20 USD por millón de tokens, respectivamente. Es una reserva de seguridad operativa, no una factura; consumo real, impuestos y condiciones de cuenta pueden diferir. El ritmo es conservador y no acredita la cuota particular de la cuenta: un error HTTP detiene el ensayo sin reintento.

Se presupuestan las 192 peticiones aunque calibración pueda bloquear la evaluación reservada. No se generan respuestas con un LLM ni se llama al backend del producto. No hay migración, reindexación, cambio de modelo activo ni acceso a datos de desarrollo/producción.

## Ejecución y artefactos

Desde la raíz, sin red:

```powershell
node tools/embedding-eval/validation-run.cjs plan
npm.cmd run test:harness
```

El plan devuelve una huella para revisión. Tras aprobar expresamente el nuevo presupuesto y ese plan, con `GEMINI_API_KEY` inyectada de forma privada en el proceso:

```powershell
node tools/embedding-eval/validation-run.cjs apply --approved-plan HUELLA_REVISADA --budget-usd 0.20
```

El identificador está fijado en código: `d3-validation-v2`. El ledger vive en `tmp/phase3/embedding-validation-d3-validation-v2.json`, ignorado por Git. No hay una opción para inventar otro run-id y reiniciar el presupuesto. Si existe un estado ambiguo/fallido, no se vuelve a enviar automáticamente. El motor persiste reservas antes de enviar, no devuelve reservas fallidas, respeta la cadencia y mantiene el límite histórico del primer piloto.

La selección se guarda en `tmp/phase3/d3-validation-v2.freeze.json` antes de puntuar la partición reservada; un archivo previo distinto no se sobrescribe. El informe local sobre un ledger completo es:

```powershell
node tools/embedding-eval/validation-run.cjs report
```

Ese comando no hace llamadas al proveedor. Si calibración no pasa, no crea selección ni expone métricas reservadas. Si la selección se ha fijado y la validación falla, no se calcula la alternativa para elegirla después.

## Ejecución completada

`d3-validation-v2` obtuvo 192/192 HTTP 200, sin reintentos. Ninguna configuración superó todos los criterios de calibración. El flujo no creó selección ni métricas reservadas. La autorización se ha consumido y no se reabre automáticamente. El [resumen](results/d3-validation-v2.summary.json) conserva el estado y el diagnóstico sin vectores o claves. La herramienta de diagnóstico local usa solamente calibración:

```powershell
node tools/embedding-eval/validation-calibration-analysis.cjs tmp/phase3/embedding-validation-d3-validation-v2.json
```
