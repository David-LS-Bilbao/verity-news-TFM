# Hito 4: auditoría offline del corpus histórico V1

Fecha:15 de noviembre de2026. Estado: auditoría técnica completada; propuesta de corpus pendiente de revisión y etiquetas humanas. Sin IA, red, base de datos, importación UAT o cambios de aplicación durante la auditoría.

## Alcance y procedencia

Se auditó el snapshot inmutable de4646 metadatos y176 textos de la copia V1. SHA256:
`710d2f84f76a0e27c8580beaac803fe21caa3ae8968941b7977f8fb4b9ce2b7e`.
Los resultados nuevos son derivados; no se modificó el snapshot, sus análisis ni la base original. Las fechas del conjunto van de2017 a marzo2026: es material histórico, no actualidad de noviembre.

Herramienta reproducible: `tools/v1-reuse/audit.cjs`; plan inerte y ejecución offline explícita. Usa Cheerio instalado para extraer texto sin ejecutar HTML ni descargar recursos. Elimina elementos de navegación/scripts/estilo y decodifica entidades para medir longitud textual. Esto es preparación derivada del corpus: no acredita que el proceso de producción envíe HTML al modelo ni corrige su código por inferencia.

## Hallazgos de textos y metadatos

| Comprobación | Resultado | Interpretación |
| --- | --- | --- |
| Muestra |176 textos de21 fuentes | Selección histórica, no muestra representativa ni aleatoria. |
| HTML presente |79/176 | El número de caracteres almacenados no equivale a texto editorial. |
| Texto limpio inferior a la mitad del bruto |46/176 | Mucho marcado; no implica por sí solo noticia inutilizable. |
| Menos de300 caracteres limpios |51/176 | Casos prioritarios de entrada insuficiente/abstención. |
| Entre300 y799 |31/176 | Revisión individual; no tratarlos como cuerpo completo por defecto. |
|800 o más |94/176 | Pueden ser candidatos; longitud no demuestra integridad. |
| Bajaron de800 al limpiar HTML |37 | El umbral sobre longitud bruta daba una impresión excesiva de contenido. |
| Coinciden exactamente con descripción |53/176 | Señal objetiva de cuerpo limitado al extracto disponible. |
| Más de8000 caracteres limpios |8/176 | Revisar la receta de selección de entrada y su límite; no truncar silenciosamente para evaluar citas. |
| URLs equivalentes tras normalización propuesta |15 grupos;19 registros adicionales | Se retiraron fragmentos y parámetros de tracking conocidos. Revisar antes de deduplicar; no se borró nada. |
| Títulos iguales normalizados |39 grupos;46 adicionales | Pueden representar duplicados, actualizaciones o sindicación; no prueba automática de error. |
| Cuerpos idénticos normalizados en muestra |2 pares | No deben repartirse entre calibración y validación. |
| Fechas no analizables |0/4646 | No acredita exactitud histórica de cada fecha. |
| Sin topicId |2377/4646 | Normalizar/asignar según el alcance de importación, sin perder categoría legacy. |
| Referencias topicId inexistentes |0 | Consistencia referencial con las8 categorías copiadas. |
| category distinta del slug del topic |75 | Revisar la correspondencia; no se ha demostrado que sean clasificaciones erróneas. |

No se activó la bandera de dos o más señales textuales de boilerplate tras limpieza. Esa heurística limitada no certifica ausencia de ruido ni sustituye revisión visual del texto.

### Idioma y restricciones

La heurística de palabras frecuentes devuelve120 posibles textos españoles y56 indeterminados. En5 de los indeterminados hay300 caracteres o más. No se fuerza una clasificación de idioma ni se añade un detector nuevo como dependencia. La inspección de dos ejemplos observa gallego y euskera pese a estar etiquetadoses; se registran como controles de idioma, no como aceptación de David. La propuesta principal exige indicio español y excluye los indeterminados.

Los176 textos requieren comprobar acceso actual, incluidos los4 etiquetadosPUBLIC en V1. Los172UNKNOWN no se convierten en públicos por estar guardados. No hay cuerpos marcadosPAYWALLED/RESTRICTED ni bloqueados en la muestra. El registro restringido conserva solo metadatos en el inventario general.

## Análisis históricos: límites de reutilización

Hay64 resultados históricos.50/64 tienen menos de800 caracteres limpios guardados,41/64 menos de300 y43/64 coinciden solo con la descripción. No se conserva evidencia suficiente del texto original exacto enviado al modelo, la plantilla y todos los pasos de extracción de cada resultado. Por ello, una cita que no aparece en la copia no prueba por sí sola invención del proveedor.

Estos resultados se conservan como referencia legacy, no como etiquetas correctas ni como generaciones de Verity1.2.1/MBA1.1.1. La estructura y las escalas deben revisarse por versión; el signo del sesgo editorial tampoco equivale automáticamente a la etiqueta ideológica MBA. El análisis interno no verifica verdad externa.

### Revisión de contratos, escalas y citas

Los64 análisis son objetos JSON válidos, con IDs distintos y campos básicos de resumen/sesgo/indicadores. Hay10 con campos modernos,31 legacy con biasRaw/factCheck pero sin normalización explícita y23 legacy mínimos. Su versión sigue siendo desconocida en los64;36 contienen usage solo con costEstimated, insuficiente para reconstruir tokens, proveedor o modelo.

La validación directa contra el esquema Zod local acepta39 y rechaza25, estos últimos por mainTopics con más de3 elementos. La aceptación no demuestra que todo el contrato actual esté presente: tiene campos opcionales. Es una incompatibilidad de datos históricos para revisar, no una prueba de que el runtime actual falle.

Las escalas comprobadas son aritméticamente coherentes:10/10 pares raw-normalized y41/41 pares raw-biasScore cumplen abs(raw)/10;64/64 columnas de puntuación coinciden con el análisis. Se observan1 formatError:true,2 false y61 sin ese campo; ausencia no equivale a resultado correcto.

En41 resultados hay factCheck, con veredictos históricos12Verified,17Unproven,2Mixed y10InsufficientEvidenceInArticle. Los tres primeros son etiquetas legacy y no demuestran comprobación externa de hechos. Los indicadores contienen41 fragmentos entrecomillados,38 localizados literalmente tras normalizar en título/descripción/texto copiado. Esto no determina si son evidencia válida de sesgo.

Los8 deep tienen known/unknown/risks no vacíos;3 tienen quotes vacío. De20 citas deep,6 se localizan y14 no se localizan en los textos copiados, concentradas en4 artículos. Esos casos requieren recuperar/verificar entrada, no concluir automáticamente alucinación. Ocho textos de menos de300 caracteres limpios tienen fiabilidad interna de85 o más: patrón para revisión editorial, sin demostrar error por el número aislado.

Estos controles están registrados en historical-analysis-checks.json y no reescriben los resultados ni suministran respuestas esperadas a los nuevos conjuntos.

## Catálogo MBA

Auditoría estructural de los cinco catálogos locales contrastados previamente con GitHub:43 medios y85 feeds (ES9/18,FR8/16,DE8/15,GB9/18,US9/18). URLs HTTP/HTTPS analizables,0 inválidas y0 duplicadas dentro de cada país. No se hicieron peticiones a esos feeds: disponibilidad, actualización, contenido político y restricciones siguen pendientes. Tampoco son artículos ya analizados ni perfiles agregados validados.

## Propuesta de pruebas preparada

Se generan12 casos de calibración y12 de validación, con7 y6 fuentes respectivamente y12 categorías legacy en conjunto. La selección es determinista y equilibra categoría/fuente; parte de92 textos que cumplen los filtros iniciales. No es un diseño estadístico definitivo. Se agrupan duplicados de URL, título y cuerpo de forma transitiva para no compartir familia entre ambas partes. La pertenencia a una categoría no sirve como etiqueta de sesgo o factualidad.

Otros6 casos sirven para regresión: texto muy corto, texto corto, solo descripción, idioma indeterminado, mucho marcado y entrada que excede8000 caracteres. Los casos pueden solaparse entre tipos de regresión y requieren revisión del propósito.

Los manifiestos no contienen respuestas esperadas ni puntuaciones. Cada caso lleva expectedEditorialLabels:null, providerReady:false y revisión pendiente. Las hojas CSV reservan columnas vacías para resumen esperado, atribuciones, citas, límites/abstención y revisor. No se ha abierto ni reutilizado un conjunto reservado de Hito3, ni se ha ajustado un prompt sobre estos24 casos.

Artefactos privados ignorados por Git, bajo:
`tmp/v1-reuse/v1-news-snapshot-20261115-v1/quality-audit-v2/`

- audit.json: resultados por artículo y contadores.
- cleaned-texts.json: textos derivados con hashes; snapshot original intacto.
- candidate-protocol.json: propuesta de selección y familias de duplicados.
- calibration-review.csv y validation-review.csv: plantillas de revisión vacías.
- language-review.json: dos observaciones de idioma separadas de las etiquetas originales.
- relation-and-history-checks.json: controles complementarios de relaciones y longitud histórica.
- historical-analysis-checks.json: contratos, escalas y citas de los64 resultados legacy.

La primera pasada quality-audit-v1 se conserva como antecedente. La v2 añade incertidumbre lingüística explícita y la excluye de la propuesta principal; no sobrescribe los resultados previos.

## Acciones siguientes y criterios de cierre

1. Revisar la selección y los textos derivados; resolver idiomas, navegación, duplicados y correspondencia categoría/topic. No borrar ni corregir V1 como parte de esta auditoría.
2. Definir referencias humanas según METODOLOGIA_ANALISIS_IA.md: fidelidad del resumen, distinción narrador/protagonista, citas literales, soporte interno e incertidumbre. Evaluar MBA por separado y solo tras clasificación política.
3. Comprobar acceso actual de las URLs seleccionadas, decidir qué texto autorizado utilizar y congelar su hash. Si el texto cambia, no afirmar comparación pareada con el original.
4. Aprobar protocolo y criterios antes de generar. Calibrar con su conjunto y conservar la validación independiente para después. Mantener recetas de entrada/modelo/versiones y guard monetario.
5. Ejecutar la validación real y revisión de uso; RAG sobre noticias reales conserva su puerta propia y no se activa por disponer del corpus.

Prioridad inmediata: calidad de entrada y referencias humanas, antes de afinar prompts a partir de resultados históricos incomparables. No hay una incidencia productiva nueva declarada solo por medir esta copia.

## Comprobaciones de cierre

13/13 pruebas dirigidas del auditor/snapshot superadas: limpieza sin ejecución HTML, URL normalizada sin perder identidad, idioma incierto, separación transitiva de duplicados y conjuntos sin etiquetas inventadas, además de guardas de copia. Checksum de origen conservado. No se instalaron dependencias.

UAT continúa lista en3164; no se importó esta muestra. Sin llamadas IA ni variación del presupuesto:1034080microEUR reservados y2965920 disponibles de4000000. Sin commit, publicación o cambios de main/VPS. Hito4 permanece abierto.
