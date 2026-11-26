# Hito 4: referencias editoriales propuestas para el corpus V1

Fecha:15 de noviembre de2026. Estado: preparación offline; aceptación humana y comprobación de acceso actual pendientes. No es evaluación de salidas de modelo.

## Qué se prepara

A partir de la selección de la auditoría se preparan12 fichas de calibración y12 de validación, más6 escenarios de regresión sobre5 artículos (entrada muy corta y descripción pueden compartir artículo). Los dos grupos se revisan por separado; sus familias de duplicados no se comparten. No se utilizan los64 análisis antiguos como respuesta esperada.

Cada ficha propone un resumen breve, atribuciones que preservar, observaciones de voz editorial,1–3 anclas literales con offsets, límites de la entrada e inferencias que no permite. Son propuestas redactadas por el asistente, no etiquetas de un panel humano ni aprobación de David. Todos los casos conservan humanAccepted:false. No se asignan escalas ideológicas por la identidad del medio, ni números de sesgo sin criterio humano.

## Entrada efectiva revisada

Se utiliza el texto limpio derivado del snapshot SHA256710d2f84f76a0e27c8580beaac803fe21caa3ae8968941b7977f8fb4b9ce2b7e. Se ejecutaron únicamente las funciones de preparación GeminiClient.sanitizeInput y selectContentForAnalysis sobre su prototipo, sin construir un cliente ni invocar un proveedor. El archivo de implementación queda ligado por hash a review-inputs.json.

Hay3 entradas principales que superan8000 caracteres y pasan por la selección real HEAD/TAIL/QUOTES_DATA:1 de calibración y2 de validación. Las fichas se redactan sobre esa entrada efectiva. Los metadatos META no cuentan como noticias ni como evidencia; las anclas deben existir tanto en la selección efectiva como en el texto limpio original. Los offsets son unidades UTF-16, con inicio incluido y final excluido, como String.slice de JavaScript.

No se verifica integridad de noticia por su longitud. Todos los contenidos son históricos y su acceso actual sigue sin comprobar; el estado PUBLIC antiguo no cambia esa condición. El presente paquete no se envía a proveedores.

## Documentos de revisión

Carpeta privada ignorada por Git:
`tmp/v1-reuse/v1-news-snapshot-20261115-v1/review-proposal-v1/`

- review-inputs.json:24 entradas efectivas y hashes.
- review-input-recipe.json: receta, runtime y hashes del cliente/constantes de prompt.
- calibration-annotations.json y validation-annotations.json: propuestas separadas.
- calibration-review.html y validation-review.html: lectura local, con resumen propuesto, criterios, anclas y entrada efectiva desplegable.
- regression-inputs.json y regression-references.json:6 escenarios, sin generación. REG-01/03 comparten ID para comprobar dos propiedades sin pagar dos veces por el mismo artículo.
- protocol-proposal.json: precondiciones y puertas críticas propuestas; no autoriza gasto ni cierra decisiones pendientes.
- review-summary.json: validación estructural y hashes de las referencias.

La validación mantiene su propio documento. No usar sus referencias o futuros fallos para ajustar los prompts de calibración. Revisar sus etiquetas es distinto de puntuar un reservado con el proveedor; en esta tanda no se ha generado ni puntuado ninguna respuesta.

## Criterios propuestos

1. El resumen debe ser fiel a la entrada disponible, conservar negaciones, condicionales, cifras y carácter de alegación/declaración.
2. Conservar quién afirma cada cosa y separar narrador, protagonista y valoraciones de terceros.
3. Las citas que se presenten como literales deben existir en la entrada efectiva; repetir una cita no crea señales independientes.
4. No afirmar que hay verificación externa ni hechos confirmados por herramientas no utilizadas.
5. No presentar un extracto o selección discontinua como artículo completo.
6. Evaluar indicios de encuadre por el texto; reputación del medio o partido del protagonista no son etiquetas correctas por sí solos.

Pendiente: aceptación/corrección de estas referencias y definición final de rúbrica/umbrales editoriales antes de generar. El protocolo RAG anterior no fija automáticamente los umbrales de esta evaluación editorial. Estas fichas tampoco constituyen perfiles agregados MBA; su clasificación política y evaluación ideológica se tratan por separado.

## Orden siguiente

1. David revisa las fichas propuestas y registra correcciones/aceptación por ID; no sustituir ese registro por humanAccepted:true automático.
2. Comprobar las URLs y restricciones actuales de la selección, decidir qué textos autorizados se usarán y congelar sus hashes. Si se actualizan cuerpos, volver a revisar las referencias afectadas.
3. Cerrar criterios, prompt/modelo/perfil de entrada y presupuesto de la ejecución dentro del límite acumulado vigente.
4. Ejecutar calibración; revisar y ajustar con ese grupo. Abrir la validación solo con la receta estabilizada y sin cambiar criterios según sus resultados.
5. Revisar resultados factuales/de uso y después integrar noticias reales en las pruebas RAG con su índice separado.

No se han modificado prompts, aplicación, V1 o VPS en esta preparación. La aceptación factual de Hito4 permanece abierta.


## Resultado de preparación y validación

Paquete finalizado estructuralmente:12/12 fichas de calibración utilizables con límites y29 anclas;12/12 fichas de validación utilizables con límites y24 anclas. En total53 anclas literales verificadas por posición en UTF-16, por pertenencia a la entrada efectiva y por presencia en el texto limpio original. Ninguna ficha excluida en esta propuesta; ninguna tiene aceptación humana registrada.

Las fichas fueron preparadas por dos revisiones de asistente separadas, con archivos exclusivos. La referencia de validación no se comunicó a la revisión de calibración ni se utilizó para ajustar prompts. Esto separa la preparación, pero no equivale a dos evaluadores humanos independientes ni a una medida de acuerdo entre anotadores.

review-summary.json registra el estado structurally-validated-human-acceptance-pending, los hashes de ambos JSON de referencias y los archivos que fijan la receta de entrada. Los HTML de revisión se generaron después de validar las fichas y no contienen scripts ni recursos externos cargados automáticamente; los enlaces a medios requieren una acción explícita del lector.

Pruebas ejecutadas:22/22 dirigidas entre snapshot, auditor y paquete de referencias. Incluyen offset tras emoji, rechazo de cita alterada/repetida o marcadores META, hash/partición incorrectos, IDs ausentes/duplicados y promoción no autorizada a aceptación humana. Diff sin errores. No se instalaron dependencias ni se cambió el documento metodológico de David.

Presupuesto intacto:1034080microEUR reservados y2965920 disponibles del máximo4000000;589 intentos históricos respondidos.0 llamadas de proveedor en esta preparación,0 resultados puntuados,0 cambios de prompts. El snapshot y los análisis V1 se conservan. No hay commit, publicación ni despliegue. La revisión humana y el acceso actual siguen siendo las próximas puertas de evaluación.


## Seguimiento del acceso actual

La comprobación posterior de las24URLs encontró11 restricciones declaradas,1HTTP406,1texto corto y11cuerpos candidatos. Ninguno coincidía por hash con el histórico. Por tanto se conserva este paquete como antecedente y se preparan fichas actuales5+6 separadas; no usar las históricas como referencias aceptadas para esos nuevos textos. [Resultado y propuesta actual](hito4-current-access.md).
