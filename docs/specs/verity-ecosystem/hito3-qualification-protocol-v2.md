# Hito 3: cualificación independiente de frases y contexto

Fecha: 2026-11-13. Alcance autorizado: continuar hasta concluir el hito técnico local dentro del máximo acumulado de 4 EUR aprobado por David. Este protocolo nuevo consume su propia autorización una sola vez; no reanuda ni vuelve a puntuar ningún ensayo anterior.

## Hipótesis y cambio de implementación

La cualificación anterior permanece rechazada: 13/16 respuestas positivas frente a un mínimo de 15, 16/16 negativas y cero respuestas sin respaldo. Sus tres abstenciones incorrectas motivan una corrección general de diseño, no una rebaja de criterios: seleccionar frases breves y proporcionar el título como contexto explícito para referencias como «la serie» o «las becas». No se conservó la respuesta cruda de cada modelo, por lo que no se afirma haber demostrado su razonamiento interno.

El nuevo adaptador evidence-sentences/v1 entrega el título y frases identificadas por fuente. El proveedor elige inicio/fin de un intervalo de una a tres frases contiguas. La aplicación recupera los offsets exactos del snapshot, con un máximo de 1000 unidades UTF16; no reescribe, corrige ni normaliza citas. El contexto solo puede resolver la entidad o referencia dentro de la misma fuente; todos los datos que responden deben seguir explícitos en el intervalo seleccionado. No se permite completar hechos ausentes con otras noticias, fechas de publicación o conocimiento externo. Se conserva el verificador independiente evidence-prompts/v1 sin modificar su instrucción.

No se cambia de modelo después del resultado: siguen Gemini Embedding001/768/L2 y Gemini 2.5 Flash-Lite. La receta real del índice sigue siendo título hasta 200 bytes UTF8, entrada hasta 1000 bytes, fragmentación por párrafos/codepoints y rechazo de fuentes que excedan 64 fragmentos. El namespace vincula qualification-protocol:rag-qualification/v2; no mezcla índices ni vectores anteriores.

## Muestra nueva y criterios previos

32 artículos ficticios nuevos e independientes, exactamente dos fragmentos cada uno. Calibración: 16 preguntas positivas y 16 negativas. Validación: 32 positivas y 32 negativas. En total, 64 fragmentos y 96 consultas. Los hechos incluyen unidades, fechas, negaciones y referencias resueltas por título; las referencias manuales pueden ocupar una o dos frases contiguas. Las etiquetas se mantienen separadas del ranking y de los inputs del proveedor.

Calibración exige 16/16 positivas correctas y 16/16 abstenciones negativas. Validación exige al menos 30/32 positivas correctas y 32/32 abstenciones negativas. El mínimo positivo conserva exactamente la proporción 15/16 del protocolo anterior; duplicar la muestra no rebaja el umbral. Se admiten cero respuestas sin respaldo, formatos inválidos o indisponibilidades. Búsqueda positiva: recall@3 >= 0,90 y MRR@3 >= 0,85; sin duplicados ni documentos fuera del catálogo. Chat conserva ámbito del artículo; búsqueda utiliza todo el catálogo.

La corrección se decide por la referencia literal completa, con citas vinculadas al fragmento, la fuente y la petición verificada. Solo se puntúan splits completos. Si calibración falla, no se ejecuta validación. Error de transporte/contrato detiene la ejecución sin reintentos. No se ajustan prompts, modelo, recetas, referencias o criterios tras comenzar. No se selecciona de nuevo entre candidatos ni se usa una colección anterior como validación.

## Límites económicos y de ejecución

160 embeddings como máximo: 64 fragmentos y 96 consultas. Hasta 192 generaciones/verificaciones. Máximo total: 352 peticiones, con pausa de 2100 ms antes de cada una. Reserva: 385 microEUR por embedding y 1537 microEUR por generación; techo de esta ejecución 356704 microEUR (0,356704 EUR), dentro del límite nominal propio de 0,50 USD y del total de 4 EUR. Son reservas conservadoras, no factura. Se mantienen contadores desconocidos en null; no se reinicia ni devuelve presupuesto.

[Tarifas oficiales](https://aistudio.google.com/docs/pricing) reconfirmadas el 13 de noviembre de 2026: Embedding001, 0,15 USD/M tokens de entrada; Flash-Lite2.5, 0,10 USD/M entrada y 0,40 USD/M salida incluido razonamiento. Sin herramientas ni caché. El guard canónico persiste reservas antes de HTTP y el protocolo conserva un bloqueo permanente incluso tras fallar.

El progreso se conserva en un journal acumulativo con fsync y un registro separado de vectores; el ledger terminal se crea una sola vez de forma exclusiva. No se reemplaza repetidamente un archivo de progreso abierto. Las simulaciones conservan un turno real del bucle de eventos entre despachos, como la pausa del ejecutor real, sin efectuar esperas de pago. La instrumentación de una simulación demostró EPERM al reemplazar el presupuesto temporal en Windows. El guard conserva el bloqueo y comprueba que ambos archivos mantienen exactamente sus bytes; solo para EPERM/EACCES/EBUSY en Windows permite hasta cinco esperas locales de 25 ms antes de fallar cerrado. Es una finalización acotada del commit de archivo, nunca una repetición del callback HTTP. No cambia nonce, formato, reservas ni techo. Se verifica con errores transitorios y permanentes, manipulación de archivos, persistencia previa, cancelación y ejecución única del proveedor.

Plan y CLI exigen huellas actuales de código, versión de Node24.11.0 y los límites explícitos. El plan no interpreta etiquetas ni contacta proveedores. Artefactos locales ignorados por Git: plan, ledger, vectores sintéticos, decisiones y hashes. No se guardan claves, respuestas crudas ni prompts interpolados. La prueba SQL posterior puede reutilizar vectores obtenidos sin nuevas llamadas; solo se permite si esta cualificación completa supera las dos puertas.

## Alcance del resultado

La muestra sintética y la métrica literal aportan evidencia técnica limitada, no certificación de exactitud poblacional ni aceptación humana. Hito4 mantiene revisión factual, pruebas de uso, móvil/teclado y aceptación de David. RAG queda apagado por defecto fuera del entorno de pruebas autorizado; no se configura presupuesto productivo por inferencia. Las puertas de CI remoto, candidata, inventario V1/VPS, backup/restauración, retención operativa y despliegue permanecen posteriores. El protocolo no autoriza producción ni publicación.
