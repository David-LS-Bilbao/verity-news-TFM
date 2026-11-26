# Hito 4: selección estructurada de citas

Fecha: 21 de noviembre de 2026. Alcance autorizado: implementar y probar localmente la selección de evidencia por referencias; sin llamadas de pago, cambios de datos, reinicio UAT, publicación o despliegue. La última calibración real sigue siendo v5/1.2.4, con 5/7 conformes provisionalmente; validación cerrada.

## Contrato previo a la implementación

- El backend genera un catálogo a partir de TITLE + salto de línea + CONTENT seleccionados/saneados enviados al modelo, excluyendo las etiquetas técnicas generadas por el selector, no del cuerpo completo excluido por el selector. Cada registro conserva un fragmento continuo original de hasta 24 palabras, offsets UTF-16 de inicio/fin exclusivo e identificador ligado por hash al texto exacto y sus offsets. Se conservan capitalización, puntuación, Unicode y espacios internos.
- El proveedor selecciona IDs con `evidenceProtocol: source-spans-v1`, `biasEvidence: [{evidenceId, explanation}]` y, en deep, `deep.sections.quoteEvidenceIds: []`. El backend reconstruye biasIndicators y deep.sections.quotes, sin confiar en citas reescritas por el proveedor. Los IDs no llegan a la respuesta pública.
- Referencias desconocidas, de otra entrada, estructuras inválidas o límites excedidos se descartan con aviso/escalado. Al detectar campos estructurados, estos son autoritativos incluso si están vacíos o mal formados: nunca rescatar las citas libres que acompañen un ID inválido. IDs repetidos o fragmentos idénticos no generan más señales.
- Se mantiene la lectura de respuestas legacy sin campos estructurados, con el filtro literal existente. Compatibilidad no acredita cumplimiento del protocolo nuevo: la próxima calibración debe comprobar su uso explícito en todas las respuestas, además de calidad semántica/editorial. No se recalifican los ensayos anteriores.
- Un ID válido acredita procedencia literal, no que la explicación identifique sesgo, que la cita sea relevante, que una atribución sea correcta, ni que la noticia sea verdadera/completa. El resumen y otras frases libres conservan revisión semántica y reglas de literalidad; el mecanismo no verifica hechos externos.
- El catálogo incrementa entrada/tokenización y restringe los fragmentos seleccionables. Antes de nueva ejecución real se requiere receta congelada, preflight de coste incluyendo catálogo y protocolo identificable; no se hereda el techo de una ejecución consumida. Se conservan corpus, rúbrica, límite acumulado y conjunto reservado cerrado.

## Evidencia y cierre

Implementado en `source-evidence.ts` y conectado al cliente público Gemini. Prompt efectivo 1.3.0; prompt de reparación 1.1.0. Se retiraron los ejemplos de generación libre de citas; los cuatro modos reciben catálogo y seleccionan referencias. El formato público permanece como arrays de strings; no se añaden IDs a API/DTO/DB ni se ejecutan migraciones.

La resolución ocurre antes de reparación y validación de esquema. La reparación conserva espacios internos de los indicadores reconstruidos, además de Unicode, mayúsculas y puntuación. Una revisión independiente detectó y permitió corregir ese riesgo de compresión y el versionado del prompt de reparación. Los controles de subjetividad y citas legacy continúan; no se cambia ningún umbral de sesgo o puntuación editorial.

Comprobaciones ejecutadas desde backend:

- `vitest run --maxWorkers=2`: **104 archivos y 1.737/1.737 pruebas**. Incluye 53 casos del helper y 13 del cliente estructurado. La primera suite había detectado dos expectativas de ejemplos retirados y dos timeouts de health.routes; se adaptaron las expectativas al nuevo contrato y se repitió toda la suite con menos concurrencia, sin ampliar tiempos límite. Los logs fallidos se conservan.
- `npm run typecheck`: correcto sobre el código final.
- Cobertura enfocada de `source-evidence.ts` con las pruebas helper/cliente: **100 % de sentencias (81/81), ramas (71/71), funciones (6/6) y líneas (71/71)**. No se presenta como cobertura completa del backend o del cliente Gemini.
- Regresiones de toda la cadena: cuatro modos, IDs de otra entrada, campos malformados, selección vacía autoritativa, compatibilidad legacy, contenido omitido y metadatos del selector fuera del catálogo, normalización posterior, y reparación simulada con metadatos/versionado correctos.
- No se ejecutaron Firebase real, integración DB, E2E o la sesión manual persistente. Los avisos históricos de mocking siguen visibles.

La prueba offline de preparación recreó las siete peticiones sobre los cinco textos de calibración sin consultar validación, sin modelo juez y con la red bloqueada. Los catálogos contienen 25, 35, 19, 70 y 47 fragmentos para los cinco artículos; ambos modos profundos reutilizan sus catálogos correspondientes. Todos los fragmentos coinciden con sus slices originales y respetan 24 palabras. Receta, hashes y estimación están en `tmp/v1-reuse/structured-evidence-20261121/offline-plan.json`; logs `tmp/v1-reuse/structured-evidence-*.log`.

La reserva estimada del próximo lote de siete llamadas sería **0,342067 EUR** según el preflight local actual, incluyendo el catálogo. Es solo una propuesta offline: antes de consumir necesita identificador/receta propios, comprobación actual de modelo/fuentes y límite del ensayo aplicable. El nuevo runner deberá congelar también el helper, no solo prompt/cliente. Los runners y resultados consumidos anteriores no se reescriben.

**Cero llamadas pagadas en esta tarea.** El ledger continúa con 619 intentos respondidos, 2,158945 EUR reservados y 1,841055 EUR disponibles del máximo acumulado de 4 EUR. Son reservas, no factura ni presupuesto operativo productivo.

## Próxima puerta y límites

Preparar el ensayo completo con la receta nueva congelada. Además de la rúbrica editorial existente, cada respuesta deberá declarar explícitamente el protocolo y resolver sus referencias contra el catálogo de SU entrada; una respuesta legacy no acredita cumplimiento del protocolo nuevo. La evaluación de literalidad se realiza sobre las referencias emitidas y los fragmentos originales reconstruidos, sin rescatar IDs inválidos, bajar umbrales, omitir fallos o mezclar aprobados de recetas distintas. Una selección vacía no acredita evidencia editorial suficiente por sí sola.

La cualificación real de 1.3.0 y la revisión de relevancia/atribución permanecen pendientes. La última calibración real conserva 5/7 conformes provisionalmente; **Hito 4 permanece abierto y la validación editorial cerrada**. El catálogo garantiza procedencia literal de las citas reconstruidas, no calidad semántica general ni éxito del modelo.

No se invalidan ni reescriben cachés existentes por cambiar el prompt. El proceso UAT persistente no se ha reiniciado: necesita actualización controlada y pruebas UI→API→DB/Observer antes de atribuir este comportamiento a la interfaz. No hay commits nuevos, cambios de stage, publicación, V1/VPS o despliegue por esta tarea.


## Ejecución real posterior — 21 de noviembre de 2026

La preparación descrita arriba se ejecutó en un ensayo nuevo autorizado:1.3.0 produce7/7respuestas y protocolo7/7, con15referencias literales. La revisión editorial preliminar obtiene5/7; no habilita validación. [Informe completo y limitaciones](hito4-calibration-v130.md) y [parámetros/métricas versionados](calibration/analysis-v130.json). Reserva0,342067EUR, disponible1,498988EUR. Las afirmaciones anteriores de cero gasto/cualificación pendiente describen la tarea offline original; no son el estado del ensayo posterior.
