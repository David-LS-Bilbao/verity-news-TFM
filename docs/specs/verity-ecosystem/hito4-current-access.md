# Hito 4: acceso actual y propuesta de piloto editorial

Fecha:15 de noviembre de2026. Estado: comprobación de acceso completada; propuesta reducida preparada, sin ejecución de IA ni cambios de prompts.

## Resultado del control de acceso

Se comprobaron las24 URLs seleccionadas para el corpus histórico:12 de calibración y12 de validación. La primera fase hizo25GET HTTPS directos, incluidos redirects permitidos. Una segunda medición de los11 candidatos legibles comprobó H1 y estabilidad del cuerpo con11GET adicionales:36peticiones en total, dentro del techo36. Esa segunda medición no reintentó los casos fallidos/restringidos.

| Resultado inicial | Calibración | Validación | Total |
| --- | --- | --- | --- |
| Cuerpo HTML candidato de800 caracteres o más |5 |6 |11 |
| Restricción declarada por metadatos estructurados |5 |6 |11 |
| HTTP no disponible |1 |0 |1 |
| Texto corto |1 |0 |1 |

El caso HTTP devolvió406; no se modificó agente/cookies para sortearlo. El texto corto tenía777 caracteres extraídos. No se utilizaron Jina, proxies, autenticación, claves ni métodos para superar restricciones. Los11 cuerpos restringidos no se conservaron en el nuevo corpus. Los textos históricos siguen preservados como antecedentes offline, no se usan para rellenar silenciosamente los huecos del ensayo actual.

HTTP200 y longitud no acreditan acceso completo o ausencia de toda restricción. Los11 son candidatos HTML revisados con límites:currentPublicAccessVerified ybodyCompletenessVerified siguenfalse. No se ha certificado el catálogo RSS completo ni reingestado noticias en la aplicación.

## Diferencias respecto a las referencias históricas

Ningún texto candidato actual coincide exactamente por SHA con su cuerpo limpio histórico. Eso no prueba11 actualizaciones editoriales: cambian las rutas de extracción, espacios, créditos, enlaces y material relacionado. Las similitudes de cinco palabras son diagnósticas, no equivalencia semántica ni permiso para usar referencias antiguas como si pertenecieran a la misma entrada.

Los11 cuerpos se mantuvieron estables entre las dos mediciones. Nueve titulares H1 coinciden tras normalización; dos difieren. En ABC hay una reformulación del titular. En otro caso, el titular histórico reflejaba una fase provisional y el actual es coherente con el cuerpo actualizado. Se usa el H1 actual y se conserva el antiguo como procedencia, sin atribuir al modelo una incoherencia de metadatos que podemos corregir antes del ensayo.

Las referencias históricas12+12 y sus hashes no se reescribieron. Se crearon propuestas actuales separadas sobre5+6 candidatos. Es una reducción por disponibilidad antes de obtener ningún resultado de modelo; no es una selección por rendimiento ni sustituye una validación representativa del producto.

## Nuevas fichas e inputs

Dos revisiones de asistente separadas leyeron íntegramente los cuerpos de sus propias particiones. Resultado:5 candidatos de calibración con13 anclas y6 de validación con12, sin exclusiones adicionales. Las25 anclas se verificaron contra la entrada actual exacta mediante offsets UTF-16 y SHA256. Ninguna propuesta se presenta como revisión humana aceptada.

Hay ruido documentado: créditos y rótulos relacionados, un bloque final de titulares ajenos, enlaces «Leer más», actualizaciones y referencias a vídeos no observados. Cada ficha delimita qué contenido puede sustentar el resumen y qué no debe fusionarse con la noticia. Antes de ejecutar se debe resolver ese ruido o declararlo explícitamente como condición de entrada del piloto. Si se recorta, hay que actualizar hash y referencias afectadas.

Se comprobó offline con las funciones actuales del cliente que ninguno de los11 cuerpos cambia al aplicar sanitizeInput y selectContentForAnalysis; todos quedan por debajo del límite8000. Se usó el prototipo, sin constructor ni llamadas a proveedores. Los inputs preparados incluyen H1actual,fuente,cuerpo,hash de cuerpo y hash conjunto del registro para evitar cambios de título no detectados.

Artefactos privados, excluidos de Git:
`tmp/v1-reuse/v1-news-snapshot-20261115-v1/current-access-v1/`

- plan.json yreport.json: primera fase de acceso, estados, límites y hashes.
- heading-check.json ytitle-comparison.json: segunda medición y cambios de H1.
- text-comparison.json: comparación diagnóstica de cuerpos, sin juicio factual.
- current-candidate-texts.json yeffective-inputs.json: entradas actuales separadas del snapshot histórico.
- calibration-current-review.json yvalidation-current-review.json: referencias propuestas actuales.
- prepared-pilot-v1/: inputs por partición, HTML de revisión yproposal.json con presupuesto/rúbrica.

## Protocolo reducido propuesto

| Fase | Artículos | Modos previstos | Máximo de peticiones |
| --- | --- | --- | --- |
| Calibración |5 |Standard para los5 ydeep para los2 primeros IDs ordenados |7 |
| Validación |6 |Standard para los6 ydeep para los2 primeros IDs ordenados |8 |

Los controles deep se eligen determinísticamente antes de generar, sin mirar rendimiento. No se traslada un caso entre particiones para cubrir huecos. Modelo propuesto:gemini-2.5-flash,thinkingBudget0,salida máxima4096,un candidato,sin herramientas. Revalidar acceso al modelo y sus condiciones antes del despacho; el transporte actual caduca antes de2026-12-01 y ese alias no puede migrarse automáticamente como si fuera el mismo ensayo.

Presupuesto máximo propuesto:500000microEUR por fase,1000000microEUR combinado. Cabe en el remanente2965920microEUR de la campaña4EUR; no es una nueva autorización de producción ni una reserva ya realizada. Antes de la primera petición se deberá comprobar el importe conservador del lote exacto; si supera el subtecho, abortar sin despachar. No contar solo tarifas nominales ni devolver reservas para repetir ensayos cerrados.

No se admiten reintentos o reparaciones automáticos en este piloto. El cliente existente puede tener lógica interna de recuperación: el futuro runner debe imponer una sola petición por operación con el transporte guardado, no asumir que escribir0 en un plan desactiva el SDK. Este entregable prepara datos/protocolo; no incluye una ejecución real ni certifica ya ese runner.

### Rúbrica propuesta, pendiente de aceptación

Cinco dimensiones,0–2 cada una: fidelidad del resumen, atribución/modalidad, evidencia literal, separación de voz editorial y límites/incertidumbre.0 significa incumplimiento relevante;1 cumplimiento parcial sin distorsión esencial;2 cumplimiento de los criterios aplicables de la ficha. Para aprobar una salida se propone mínimo8/10, ninguna dimensión0 y ningún fallo crítico.

Fallos críticos permitidos:0. Incluyen cita literal inventada, verificación externa inexistente, pérdida esencial de negación/atribución/condicional, envío de contenido restringido y afirmación de lectura completa no acreditada. Ausencia de señales de sesgo no obliga a inventar tres. En deep se revisan límites y riesgos de interpretación sin fabricar peligros del suceso. Todas las salidas de validación deben cumplir el criterio propuesto, pero este tamaño no permite una estimación poblacional de exactitud.

La puntuación será revisión humana de salidas según referencias aceptadas; no se añade un modelo juez de pago. Ni umbrales ni fichas se marcan como aceptados por una orden genérica de continuar. Primero se revisan criterios y referencias, luego se fija receta y se calibra; la validación permanece separada hasta estabilizar el prompt. Hito4 sigue requiriendo el resto de pruebas de uso y RAG sobre noticias reales.

## Estado de cierre de esta tarea

Acceso y diferencias documentados; nuevas referencias y propuesta de piloto preparadas.0 llamadas a modelos,0 gastos/reservas nuevas,0 cambios de prompts. Presupuesto canónico:1034080microEUR reservados y2965920 disponibles,589 intentos históricos respondidos. La aplicación manual, V1 yVPS no se modificaron; no se importaron estas noticias ni se publicó código.

Pruebas dirigidas de guardas de acceso y preparación:14/14. Se exige destino exacto, máximo compartido de peticiones/tamaño, rechazo de redirect a otro medio, no retry deHTTPfallido, descarte de cuerpo restringido, hash actual en referencias y selección determinista de controles. Junto con las22 de preparación anteriores, la suite específica de reutilización reúne36 pruebas; no acredita cobertura de toda la aplicación ni E2E de esta nueva cohorte.


## Aceptación provisional de David

15 de noviembre de2026: David acepta provisionalmente las referencias actuales y la rúbrica para avanzar; el afinado se realizará con noticias actuales y durante las pruebas de aplicación en despliegue controlado. Registro: prepared-pilot-v1/provisional-acceptance.json, vinculado por hash a la propuesta, sus referencias y los11IDs. No se modifican retrospectivamente las fichas originales ni sus campos de propuesta.

Esta aceptación satisface la puerta de revisión de referencias/rúbrica de este piloto sin requerir otra confirmación sobre el mismo material. No equivale a calidad general aceptada, cierre de Hito4, presupuesto operativo ni autorización de despliegue. Los criterios se mantienen estables durante el ensayo; los ajustes posteriores deberán identificarse por versión y no cambiar la interpretación de resultados ya obtenidos. La comprobación de receta/modelo y del lote monetario antes de despachar sigue pendiente. No se han realizado llamadas a proveedores por registrar esta decisión.
