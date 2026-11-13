# Hito 3: protocolo independiente de cualificación local

Fecha: 2026-11-13. La instrucción de David «Realiza los pasos necesarios para concluir con el hito 3» autoriza continuar las correcciones y su evaluación dentro del máximo acumulado de4EUR aprobado. Este protocolo nuevo limita su propia ejecución a0,50USD nominales y178352microEUR de reserva conservadora; no reutiliza ni reanuda el reservado consumido anteriormente. No autoriza producción, publicación, datos reales ni aceptación humana.

## Cambio y alcance congelados antes de las llamadas

Se mantiene Gemini Embedding001,768dimensiones y normalizaciónL2. Se utiliza la receta real del índice paralelo: título200bytesUTF8, entrada1000bytes y fragmentación por párrafos/codepoints, máximo64fragmentos con rechazo de fuentes mayores. El descriptor identifica qualification-protocol:rag-qualification/v1 y su hash será el namespace del ensayo. No se cambiarán recetas, modelo, prompts o criterios después de observar resultados.

La propuesta nueva evidence-passages/v1 selecciona identificadores de fuente/pasaje entre intervalos literales calculados por código. No pide al modelo que vuelva a escribir una cita. La aplicación transforma la selección en offsets del snapshot y conserva la verificación independiente evidence-prompts/v1 sobre la pregunta y las fuentes completas. No se normalizan ni corrigen citas y no se admite conocimiento general como alternativa. Esto evita la clase de fragilidad de copia literal; no permite reconstruir la causa exacta del caso13 histórico, cuya respuesta no se conservó.

Corpus independiente:16artículos ficticios, exactamente2fragmentos por artículo.48preguntas: calibración8positivas/8negativas; validación16positivas/16negativas. Las etiquetas se mantienen separadas y nunca se envían al proveedor ni se usan para ordenar documentos. Chat recupera los2fragmentos del artículo concreto; búsqueda recupera top3artículos del catálogo completo, deduplicando antes del límite. Se reutiliza un mismo vector de consulta para los dos cálculos; no se afirma haber ejecutado dos endpoints con una sola llamada.

## Puertas de calidad

Calibración:8/8positivas correctas y8/8abstenciones negativas. Validación:al menos15/16positivas correctas y16/16abstenciones negativas. Ninguna respuesta sin respaldo, salida malformada o indisponibilidad. Corrección exige cita literal vinculada a la fuente, al fragmento y a la petición, que incluya la referencia completa predefinida. Búsqueda positiva:recall@3>=0,90 yMRR@3>=0,85; ninguna duplicación ni documento fuera del catálogo. La búsqueda no recibe una obligación de abstención que su contrato no implementa.

Solo se puntúa un split cuando están completos todos sus casos. Si calibración falla, no se ejecutan ni puntúan preguntas de validación. Si hay error de contrato/transporte, se detiene. No se ajustan umbrales, no se elige otro modelo ni se vuelve a ejecutar esta autorización después de observar resultados. Los resultados son evidencia técnica sobre una muestra sintética limitada; no certifican precisión poblacional y conservan revisión factual/aceptación humana en Hito4.

## Presupuesto y trazabilidad

Máximo80embeddings (32documentos-fragmento +48consultas) y96propuestas/verificaciones:176peticiones, sin reintentos automáticos. Reserva por embedding385microEUR; por generación1537microEUR; máximo178352microEUR. El guard canónico persiste cada reserva antes de HTTP, conserva importes desconocidos y el techo acumulado4EUR. La ejecución consume un bloqueo permanente ligado a esta autorización, incluso si falla. No se reinicia ni devuelve presupuesto. Pausa2100ms antes de cada despacho.

Tarifas reconfirmadas el13de noviembre:Embedding0010,15USD/Mtokens de entrada; Flash-Lite2.50,10USD/Mentrada y0,40USD/Msalida incluido razonamiento. [Fuente oficial](https://aistudio.google.com/docs/pricing). Sin herramientas ni caché. La reserva es un límite conservador, no la factura ni un presupuesto productivo.

El plan inerte solo lee huellas de código/configuración, no interpreta etiquetas ni accede al proveedor. La ejecución exige el hash actual, runtimeNode24.11.0 y los límites explícitos. Artefactos ignorados porGit:plan, reservas, vectores de fuentes sintéticas, decisiones y hashes de respuestas. No se conservan respuestas crudas, claves ni prompts interpolados. La observabilidad usa contadores validados y null cuando se desconocen; su persistencia productiva se prueba separadamente con DB aislada y proveedor simulado.

La prueba posterior en SQL puede reutilizar los vectores ya obtenidos, sin volver a pagar ni reabrir la evaluación de IA. Migración/backfill/retorno siguen limitados a bases nuevas desechables. El corte productivo, presupuesto operativo TD-OPS-002, activación de retención, CI remoto y VPS siguen las puertas de entrega posteriores.
