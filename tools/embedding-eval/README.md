# Evaluación de embeddings D3

Herramienta independiente del producto: no importa SDKs de la aplicación, no conecta bases, no migra ni cambia el índice activo. No carga `.env` ni archivos de credenciales. El comportamiento predeterminado es local y sin red.

## Comandos sin consumo

Desde la raíz:

```powershell
npm.cmd run eval:embeddings:plan
npm.cmd run eval:embeddings:lexical
node tools/embedding-eval/live.cjs
npm.cmd run test:harness
```

El tercer comando muestra la huella de aprobación del plan y tampoco hace llamadas. `eval:embeddings:score -- archivo.json` evalúa predicciones guardadas: exige la huella exacta del dataset, una fila por pregunta, IDs conocidos sin duplicados y abstenciones coherentes. No certifica que un archivo provenga de un proveedor real.

Corpus `fixtures/news-es-v1.json`: 16 documentos originales ficticios, 20 preguntas (16 respondibles, cuatro sin respuesta), distractores de ciudad, idioma y antigüedad, negaciones y paráfrasis. Las etiquetas son un borrador técnico para revisión humana. No son un dataset representativo de noticias reales ni una prueba suficiente para elegir un modelo de producción.

La referencia léxica TF-IDF (umbral coseno 0,10) no usa embeddings ni consume las etiquetas al buscar. Filtra ciudad/idioma/fecha antes del ranking. A 12/11/2026 obtiene Recall@3=0,75, MRR@3=0,75 y abstención negativa=0,75; resultados fuera de ámbito=0. Es una referencia local, no calidad semántica medida ni mejora desplegada. Los filtros de esta herramienta no implican que el adaptador de producción ya los implemente.

## Plan del piloto propuesto

| Candidato | Dimensión explícita | Tarifa texto por millón de tokens | Reserva por intento | Intentos máximos |
| --- | --- | --- | --- | --- |
| `gemini-embedding-001` | 768 | 0,15 USD | 308 micro-USD | 36 |
| `gemini-embedding-2` | 768 | 0,20 USD | 1.639 micro-USD | 36 |

Precios verificados el 12/11/2026 en [Google](https://ai.google.dev/gemini-api/docs/pricing). Se reserva el máximo de entrada por petición (2.048/8.192 tokens, respectivamente), redondeando cada intento hacia arriba. Reserva total: **0,070092 USD** a esas tarifas. Propuesta de techo: **0,10 USD**, un solo piloto, 72 intentos como máximo, concurrencia uno, sin reintentos automáticos. No incluye generación de respuestas ni reindexación. Impuestos, cambios de tarifa y condiciones de facturación del proveedor no son una factura calculada por esta herramienta; revisar precios y límites de la cuenta antes de aplicar.

La preparación diferencia tareas/formatos de los dos modelos, exige 768 componentes en la respuesta y normaliza L2. `spaceId` incluye proveedor, modelo, dimensión, recetas, plantillas, política de entrada y normalización. Los vectores de candidatos nunca se mezclan; se guardan en el ledger del piloto y no en artículos. El límite de 1.000 bytes UTF-8 por entrada es específico de este corpus pequeño: no es la política de truncado o fragmentación del producto.

Umbrales propuestos, sin aprobar: Recall@3≥0,90, MRR@3≥0,85, abstención negativa≥0,95 y cero resultados fuera de ámbito. El umbral coseno 0,25 del piloto es exploratorio y no está calibrado: no se traslada al producto ni permite comparar puntuaciones absolutas entre modelos. Un conjunto de cuatro negativos no demuestra una tasa poblacional del 95 %. La selección necesita revisión y una muestra más amplia con separación entre calibración y evaluación.

## Ejecución real: requiere aprobación y entorno privado

No ejecutado en la preparación local. El plan D3 exige presupuesto antes de llamar al proveedor. Tras aprobar un único piloto y habilitar `GEMINI_API_KEY` en el entorno privado del proceso, obtener la huella actual sin red:

```powershell
node tools/embedding-eval/live.cjs
```

Solo entonces, usando la huella revisada:

```powershell
node tools/embedding-eval/live.cjs --apply yes --approved-plan HUELLA_DEL_PLAN --run-id d3-pilot-v1 --budget-usd 0.10
```

No pegar claves en el chat ni incluirlas en el comando o repositorio. La herramienta no las busca en archivos. Un cambio de corpus, recetas, modelos o precios cambia la huella y exige revisar el nuevo plan. El techo admitido por este piloto es 0,10 USD; no abrir otro `run-id` para eludir el gasto aprobado.

Se escribe `tmp/phase3/embedding-pilot-d3-pilot-v1.json`, ignorado por Git. El lock exclusivo evita ejecutar dos procesos sobre el mismo ledger. Antes de cada petición se persiste su reserva; un fallo de persistencia impide enviarla. Timeout, error HTTP y vector inválido paran sin reintento; la reserva no se devuelve. Se conservan solo estados/códigos seguros, sin clave ni respuestas de error libres. Un checkpoint completo se reanuda sin llamadas.

Si una petición queda reservada o fallida sin vector confirmado, la reanudación se detiene: pudo haber cobro. No se repite automáticamente ni se borra el ledger para reiniciar contadores. Si quedan `.lock` o `.tmp` tras una caída, un operador debe comprobar que no haya proceso activo y revisar el estado antes de intervenir. Un resultado remoto obtenido pero no persistido no ofrece semántica exactamente una vez; se prioriza detener consumo incierto.

El informe distingue `simulated` de `live`, registra mediana/p95 del tiempo por petición hasta validar JSON/vector (no latencia total del producto) y mantiene coste facturado desconocido y `releaseApproved=false`. Una prueba con transporte simulado no acredita disponibilidad del modelo ni recuperación semántica real. Los resultados de retrieval tampoco validan citas o afirmaciones de un generador.

## Inventario de base

`inventory-readonly.sql` contiene solamente consultas agregadas dentro de una transacción de lectura y timeout de 10 s. No se ejecuta automáticamente. El operador debe verificar conexión y entorno antes de usarlo. No se ha leído el corpus de desarrollo/producción; sus conteos, cobertura y frescura siguen sin medir. La procedencia del vector legacy no puede deducirse de su dimensión.

## Primer piloto ejecutado

`d3-pilot-v1` completó los 72 intentos autorizados con HTTP 200, sin reintentos. Resumen: [resultados guardados](results/d3-pilot-v1.summary.json). Ambos candidatos recuperan los relevantes del corpus, pero ninguno rechaza negativos con 0,25. La sensibilidad a 0,60 se estudia después sobre los mismos datos y no acredita validación independiente ni aprobación de release. No usar un nuevo run-id para ampliar este presupuesto.

El análisis reproducible del ledger existente es local y no llama al proveedor:

```powershell
node tools/embedding-eval/analyze-saved.cjs tmp/phase3/embedding-pilot-d3-pilot-v1.json
```

Recalcula métricas sobre todos los documentos relevantes en cada umbral. La ejecución del piloto no cambia las recetas activas de la aplicación ni su índice.

## Ensayo independiente posterior preparado

La ampliación separa calibración y validación en datos nuevos, con negativos cercanos y selección congelada antes de medir el conjunto reservado. Tiene presupuesto y ledger propios; no reabre los 72 intentos del primer piloto. Véase [VALIDATION.md](VALIDATION.md). Preparar/ver el plan no hace llamadas ni usa credenciales.

## Contexto local para el prototipo de evidencia

`node tools/embedding-eval/evidence-calibration-context.cjs <candidato> <consulta-calibracion>` se ejecuta desde la raíz con el ledger completo ya guardado. No hace llamadas de red y rechaza consultas reservadas. Imprime solo la pregunta y las tres fuentes recuperadas con identificadores opacos y hashes. No envíes el sobre interno con etiquetas o correspondencias al proveedor. No selecciona un modelo ni evalúa soporte semántico real. Véase el [contrato](../../docs/specs/verity-ecosystem/evidence-contract.md).

## Evaluación de evidencia preparada

`node tools/embedding-eval/evidence-run.cjs plan` genera el plan sin red a partir del ledger local anterior y los adaptadores TypeScript, usando ts-node ya instalado en backend. `apply` exige huella exacta y presupuesto nuevo. Máximo 128 llamadas sin reintentos ni reanudación; calibración únicamente. [Protocolo, precio, comandos y límites](../../docs/specs/verity-ecosystem/phase3-evidence-evaluation-plan.md). No ejecutar apply por disponer de una clave: los permisos de los ensayos anteriores están cerrados.

El ensayo evidence-calibration-v1 fue autorizado y se interrumpió en el primer intento. No repetir apply ni borrar su ledger: el permiso está cerrado. El diagnóstico local se ha mejorado después, por lo que la huella actual también difiere del plan histórico. [Resultado y siguiente paso](../../docs/specs/verity-ecosystem/phase3-evidence-evaluation-results.md).

## Diagnóstico de una sola propuesta

`node tools/embedding-eval/evidence-diagnostic.cjs plan` prepara sin red la primera propuesta idéntica al ensayo anterior. Su apply exige nueva huella y techo explícito de 0,002 USD; máximo una generación, sin verificación ni reintentos. Registra únicamente categorías y forma de respuesta saneadas. [Plan y comprobación de metadatos ya realizada](../../docs/specs/verity-ecosystem/phase3-evidence-diagnostic-plan.md).

El diagnóstico v1 ya se ejecutó una vez: HTTP 200, rechazo local de uso de tokens. Su permiso está cerrado. La corrección posterior conserva contadores saneados antes de validarlos, sin relajar límites ni permitir repetir el destino existente. [Resultado](../../docs/specs/verity-ecosystem/phase3-evidence-diagnostic-results.md).
