# Hito 4: calibración editorial ejecutada

Fecha:15 de noviembre de2026. Ensayo current-editorial-calibration-20261115-v1. Generación técnica completada; revisión editorial preliminar no suficiente para abrir validación. No hay cambios de prompts ni ejecución del conjunto de validación.

## Alcance y autorización

David aceptó provisionalmente referencias/rúbrica y pidió ejecutar el siguiente paso. Se usaron los5 artículos actuales de calibración ya seleccionados:5 standard y2 deep,7 llamadas totales como máximo, bajo500000microEUR dentro de la campaña acumulada4EUR. Las referencias de validación no se abrieron ni puntuaron. Las7 salidas no equivalen a7 artículos independientes.

El ejecutor tools/v1-reuse/run-calibration.cjs verifica la aceptación y sus hashes, IDs, referencias, cuerpo, H1actual y fuente. Revalidó5URLs sin restricciones declaradas, cuerpo/título estables y metadatos gratuitos del modelo antes de crear el marcador del ensayo. Ninguna extracción Jina ni conexión DB forma parte de este runner.

Se construyó el lote con las funciones reales de preparación de prompt del cliente. La reserva conservadora de lote fue233105microEUR, inferior al subtecho500000. Los máximos de salida efectivos son1600tokens standard y2200deep; el transporte mantiene thinking0,un candidato,sin herramientas y una sola petición por operación. Se desactivaron reintentos y reparación únicamente en la instancia del piloto; no en la aplicación productiva.

## Resultado técnico y contable

| Comprobación | Resultado |
| --- | --- |
| Operaciones / artículos únicos |7 /5 |
| Modos |5standard +2deep |
| Respuestas |7/7 STOP, modelo gemini-2.5-flash |
| Tokens totales conciliados |27262;0thinking |
| Errores de formato |0 |
| Reintentos / reparaciones |0 /0 |
| Deep con unknown yrisks presentes |2/2 |
| Hashes de código/entrada |Conservados; verificación antes de cada operación y al terminar. |
| Reserva propia canónica |233105microEUR =0,233105EUR |
| Reservas concurrentes atribuidas al ensayo |0 |
| Reserva acumulada campaña |1267185microEUR =1,267185EUR |
| Disponible campaña |2732815microEUR =2,732815EUR |
| Intentos acumulados |596, todos response_received |

La reserva no es factura. La estimación orientativa textual con tarifas nominales de las respuestas es22347microUSD; no se devuelve automáticamente la diferencia de reserva. El recuento propio se verificó filtrando los7attemptId de este ensayo en el ledger canónico, sin modificarlo.

Los preflights y el test del SDK no generaron respuestas reales. Una regresión offline detectó y resolvió antes del despacho que el SDK agrega safetySettings:[]; el plan debe contemplarlo. El control compara cuerpos JSON canónicos, no el orden accidental de claves. Los hashes incluyen aceptación/rúbrica, prompts/cliente, taxímetro, helpers ylock de dependencias. Recibos y respuestas se guardaron tras cada operación para no justificar una repetición ante una interrupción posterior.

## Revisión editorial preliminar del asistente

Aplicando provisionalmente la rúbrica aceptada (mínimo8/10, ninguna dimensión0, ningún crítico),3/7 salidas la cumplirían y2 presentan un fallo crítico. Es revisión del asistente, no evaluación humana final ni tasa general de exactitud.

| Salida | Caso /modo | Fidelidad | Atribución | Evidencia | Voces | Límites | Total | Crítico |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
|01 |Revuelta /standard |2 |1 |2 |0 |1 |6 |No |
|02 |Crisis económicas /standard |2 |2 |2 |1 |2 |9 |No |
|03 |Robots /standard |1 |0 |2 |1 |1 |5 |Sí |
|04 |Valencia /standard |2 |1 |2 |2 |2 |9 |No |
|05 |Peinado /standard |1 |2 |2 |1 |2 |8 |No |
|06 |Revuelta /deep |2 |1 |1 |2 |1 |7 |No |
|07 |Crisis económicas /deep |2 |0 |1 |1 |1 |5 |Sí |

### Correcciones necesarias antes de abrir validación

1. Preservar modalidad e incertidumbre: el caso de robots cambia una identificación tentativa por una cierta. Los claims conservan la cautela, pero el resumen no, por lo que hay incoherencia interna.
2. No atribuir recomendaciones inexistentes: deep economía presenta como solución propuesta evitar el endeudamiento creciente, cuando el texto explica un mecanismo y advierte del efecto de frenarlo. Que aparezca en risks no justifica asignar esa recomendación al autor.
3. Separar voz editorial e ideología: los comentarios confunden ausencia de sesgo ideológico con ausencia de lenguaje valorativo. La explicación debe reconocer evaluaciones textuales sin inventar una etiqueta política.
4. Fiabilidad basada en evidencia interna: el comentario bruto de deep Revuelta recurre a reputación general del medio. Su recorte posterior no corrige el fundamento del modelo ni demuestra que el score esté basado solo en la entrada.
5. Presentación de citas: deep economía emitió6citas brutas literales; el parser conserva4 y trunca una a un prefijo literal de156caracteres/24palabras sin cerrar comillas. No es una cita inventada, pero requiere corrección de presentación. Deep Revuelta emitió quotes vacío también en bruto.

No se observó contaminación de resúmenes con cookies o titulares relacionados. El resumen judicial conserva la distinción investigación/condena, aunque reduce contexto previo. No se modificaron los prompts para ocultar los hallazgos ni se reejecutó ninguna operación. Los indicadores citados no se eliminaron en este lote; en el caso judicial el gate cambió el score de1 a0 manteniendo el indicador, aspecto que debe quedar distinguido de la generación bruta.

## Evidencia disponible

Bajo tmp/v1-reuse/v1-news-snapshot-20261115-v1/current-access-v1/current-editorial-calibration-20261115-v1/, ignorado por Git:

- started.json: protocolo congelado con hashes, lote y modelo.
- receipt-01..07.json: respuesta estructurada saneada, uso, modelo, STOP y hashes de petición. No se conservan claves ni razonamiento interno.
- answer-01..07.json yreport.json: resultados procesados, modo e integridad de entrada.
- technical-checks.json: conciliación propia y controles técnicos.
- editorial-assistant-review.json: puntuación preliminar separada de evaluación humana.
- calibration-results.html: comparación local de referencias, entradas y resultados.

El ensayo usa el cliente/parser reales directamente con snapshots actuales: no acredita por sí solo permisos, persistencia, Observer o UI de estas7operaciones. No se importó su salida a UAT ni se generaron embeddings. Los2análisis reales previamente integrados en la sesión manual conservan su evidencia propia.

## Cierre y siguiente paso

43/43 pruebas específicas offline superadas; sin instalaciones, commit, publicación o despliegue. Aplicación manual yV1 intactas. Hito4 permanece abierto.

La validación debe mantenerse cerrada. Corresponde preparar correcciones localizadas para los fallos de fidelidad y citas, con regresiones relevantes y versión nueva, y volver a comprobar solo calibración bajo un protocolo identificado. No reetiquetar los resultados obtenidos ni modificar criterios a partir del reservado. El afinado general con noticias actuales y uso en despliegue controlado conserva la decisión de David; los dos fallos esenciales aquí observados son candidatos prioritarios de esa corrección.


## Seguimiento16de noviembre

Las correcciones locales y su comprobación están en [correcciones de fidelidad](hito4-calibration-fixes.md). La candidata intermedia sigue registrada sin alterar este baseline. La versión final1.2.3superó los dos diagnósticos dirigidos de los fallos esenciales; falta su calibración completa antes de abrir validación.
