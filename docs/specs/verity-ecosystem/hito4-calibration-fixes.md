# Hito 4: correcciones de fidelidad editorial

Fecha:16 de noviembre de2026. Cambios locales implementados, pruebas offline y dos ensayos de calibración registrados. La versión final es1.2.3. La validación independiente continúa cerrada.

## Cambios implementados

- Preservación de atribución, negación, modalidad y aproximación en resumen yclaims; si un detalle no cabe con sus reservas, se omite. Los claims correctos no compensan un resumen afirmativo incorrecto.
- El cliente añade al prompt anclas de incertidumbre extraídas de frases reales del propio texto, acotadas y tratadas como datos, sin ejemplos del corpus real ni respuestas de validación. No altera el texto de entrada ni inventa etiquetas.
- Muestreo editorial con temperatura0 para reducir variación; chat yRAG no se han cambiado.
- La fiabilidad se fundamenta en evidencia interna y no en reputación, prestigio o popularidad del medio. La voz valorativa se distingue de una inclinación ideológica.
- Los riesgos de interpretación no pueden atribuir al autor soluciones o políticas que no formule expresamente; explicación y primer paso no equivalen automáticamente a recomendación.
- Citas completas: se retira el corte automático de24palabras y se conservan espacios internos y comillas. El máximo de4citas continúa vigente y el prompt pide fragmentos breves.
- Las citas deep se contrastan con el título ycontenido efectivamente recibidos. Una cita repuntuada o no literal se omite con aviso explícito qualityNotice yshould_escalate; no se presenta como evidencia válida. Los recibos conservan la salida bruta saneada para que esa defensa no oculte el fallo generado al evaluar.
- El caso de uso conserva ese aviso también en caché. La versión efectiva registrada por el cliente, no solo el encabezado del prompt, es1.2.3.

Archivos principales:gemini.client.ts,analysis.prompt.ts y la conservación del aviso en analyze-article.usecase.ts. Se conservaron todos los cambios previos, incluida la apertura Deep aportada por David. Los ejemplos añadidos son sintéticos y genéricos; no se enseñaron al modelo los resultados esperados de las noticias de calibración.

## Comprobaciones offline

Backend completo:102archivos,1664/1664pruebas. TypeScript correcto. Suite específica de reutilización/transporte:46/46. Nuevas regresiones: cita superior a24palabras intacta, espacios/comillas, arraymáximo4, objetos legacy, aviso explícito ante puntuación alterada, incertidumbre en prompt, temperatura0editorial, versión observada1.2.3 y aviso conservado por caché sin proveedor. Diffcheck correcto.

La corrección no consiste en afirmar que un prompt garantiza fidelidad: se distinguen los controles deterministas del cumplimiento observado del modelo.

## Candidata intermedia v2

Ensayo nuevo current-editorial-calibration-20261116-v2, preservando el ensayo15Nov sin reescribir ni repetir su autorización cerrada. Mismos5artículos y7operaciones, mismas referencias/rúbrica aceptadas; prompt+parser cambiados explícitamente.7/7STOP,uso conciliado,0formatError,0reintentos/reparaciones. Reserva259180microEUR.

Revisión preliminar del asistente:4/7cumplirían la rúbrica frente a3/7anteriores. Persistía la identificación afirmativa del robot y aparecían citas con puntuación alterada. El comentario bruto de fiabilidad dejó de usar reputación del medio; las citas emitidas ya llegaban completas al parser. Por tanto no se abrió validación ni se dio por resuelta toda la calidad.

No se atribuye mejora causal solo al prompt: cambiaron prompt yparser. Esta revisión no es aceptación humana ni tasa poblacional.

## Diagnóstico dirigido v3 de la versión final

Se reforzaron los dos mecanismos esenciales y se ejecutó current-editorial-targeted-20261116-v3:solo Robots/standard yEconomía/deep. No se repitieron las otras5salidas ni se consultó el conjunto de validación. Nuevo protocolo identificado,2peticiones máximo,sin reintentos/reparación, dentro del remanente del MISMO techo500000microEUR de esta ronda de corrección. Reserva74282microEUR.

| Caso | Resultado observado | Revisión provisional del asistente |
| --- | --- | --- |
| Robots/standard |Conserva la identificación tentativa. Omite del resumen el porcentaje que no podía expresar sin atribución/aproximación; los claims mantienen esos matices. La autenticidad se atribuye al autor. |9/10,sin crítico observado. Falta explicitar que el análisis no observa el vídeo. |
| Economía/deep |No atribuye una solución inexistente.4/4citas brutas literales y completas,de16,19,18y24palabras; salida idéntica sin recorte ni comillas rotas. |10/10,sin crítico observado. |

Ambas entradas coinciden por hash con las referencias congeladas. Esto acredita2/2comprobaciones dirigidas de la versión final, no7/7en esa versión. No se combinan los casos aprobados de versiones distintas para declarar una calibración completa superada.

Las fuentes actuales se comprobaron de nuevo para acceso yH1sin bypass. En4/5el cuerpo actual coincidía con el snapshot; uno difería. No se sustituyó ningún cuerpo del ensayo: el cliente recibió exactamente los5textos congelados/aceptados y el diagnóstico usó sus2casos correspondientes. La diferencia de extracción actual no se presenta como prueba de cambio editorial ni como comparación de noticias distintas.

## Contabilidad de la ronda

| Concepto | Importe reservado |
| --- | --- |
| Candidata intermedia v2,7llamadas |0,259180EUR |
| Diagnóstico dirigido v3,2llamadas |0,074282EUR |
| Total corrección,9llamadas |0,333462EUR |
| Techo de esta ronda |0,500000EUR |
| Acumulado campaña |1,600647EURde4EUR |
| Disponible campaña |2,399353EUR |

Se conciliaron las9reservas propias por attemptId del ledger:todos response_received.605intentos históricos respondidos. Son reservas conservadoras,no factura; no se reinició ni devolvió presupuesto. No hubo gasto en validación,Jina,embeddings o un modelo juez.

## Evidencias y estado de aplicación

Bajo tmp/v1-reuse/v1-news-snapshot-20261115-v1/current-access-v1/ se conservan por separado ambos runs con started,recibos,answers yreport. El diagnóstico final incluye correction-round-summary.json ycorrection-results.html. Los hashes de datos,aceptación,rúbrica y código fijan cada versión; las correcciones posteriores no cambian los resultados históricos.

Los ensayos usan cliente/parser reales sobre snapshots; no son nuevas peticiones de extremo a extremo de laUIaObserver. No se importaron las9salidas aUAT ni se reinició su sesión; el proceso manual persistente mantiene su configuración previa y tendrá que actualizarse de forma controlada antes de probar estos cambios desde la interfaz. No se modificaronV1,mainoVPS ni se creó commit/publicación.

## Siguiente puerta

Repetir la calibración completa con la receta final1.2.3antes de abrir validación. Conservar referencias,criterios,inputs y presupuesto acumulado; identificar cada ejecución nueva. El afinado general con noticias actuales y uso en despliegue controlado sigue previsto, sin dar por cerradosHito4/RAG/operación o calidad poblacional por estas dos comprobaciones dirigidas.


## Repetición completa posterior

A petición de David se ejecutó la receta final completa en current-editorial-full-20261116-v4:7/7respuestas técnicas,5/7cumplirían provisionalmente la rúbrica. La validación sigue cerrada por una cita bruta alterada y una atribución personal sin respaldo. [Informe completo](hito4-calibration-full-v123.md). Esta evidencia reemplaza la condición de «calibración completa pendiente» por una repetición realizada, todavía no aprobada editorialmente.


## Seguimiento posterior: receta 1.2.4 — 2026-11-16

Se corrigieron las instrucciones/ayuda de atribución y copia literal y se ejecutó otro lote completo: 7/7 respuestas técnicas, 5/7 conformes provisionalmente. No reaparece la atribución a Montero, pero persisten citas brutas alteradas. Dos huecos adicionales del parser se corrigieron después sin nuevas llamadas, conservando el ensayo original. La validación permanece cerrada. [Informe vigente, pruebas y presupuesto](hito4-calibration-attribution-v124.md).
