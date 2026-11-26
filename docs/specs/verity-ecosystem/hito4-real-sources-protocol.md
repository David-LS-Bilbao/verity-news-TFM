# Hito4: fuentes reales y evaluación editorial

Fecha:2026-11-14. Referencia metodológica: [METODOLOGIA_ANALISIS_IA.md](../../architecture/METODOLOGIA_ANALISIS_IA.md). Autorización: pruebas locales con fuentes reales y modelos bajo el máximo acumulado de4EUR; no producción. La aceptación funcional comunicada por David no acredita calidad factual de los análisis sintéticos anteriores.

## Orden de trabajo

1. Comprobar RSS y acceso real con peticiones limitadas a medios oficiales, sin credenciales, ingesta automática ni bypass. Distinguir RSS/HTML válido, vídeo, extracto, bloqueo y candidato de cuerpo; HTTP200 no acredita integridad del artículo.
2. Corregir contratos deterministas antes de gastar: deep debe coincidir con el parser; citas deben estar en la entrada; magnitud normalizada debe cumplir abs(raw)/10; las variantes deben recibir los metadatos de calidad. Conservar las modificaciones locales previas del usuario y los pesos de posprocesado.
3. Ejecutar una línea base exploratoria con clientes reales Verity/MBA y perfiles acotados. Registrar por separado salida del modelo, resultado final, versión/hash, entrada real, métricas y reserva. No confundir MBA titular/URL/fecha con lectura del cuerpo.
4. Revisar errores y después comparar candidatos de prompt sobre exactamente el mismo contenido/configuración. Separar artículos de calibración y validación antes de generarlos; no puntuar reservado durante el ajuste. Ninguna evaluación sintética anterior se repite ni se reclasifica como validación real.
5. Conectar ingesta, extracción de la aplicación, persistencia, permisos/cuotas, índice/RAG y Observer en una ronda controlada separada. La sonda HTML y el cliente directo de IA no acreditan todavía esa cadena completa. Luego realizar revisión humana y congelar candidata.

## Piloto editorial inicial

Ejecutor: tools/real-sources/pilot.cjs; sin argumentos/plan no conecta. Identificador único real-editorial-baseline-20261114-v1, marcador antes de generación y reservas canónicas irrepetibles. Dos artículos públicos candidatos de elDiario/Guardian, standard y deep en cada uno; MBA sobre los mismos titulares/metadatos. Hasta8 despachos totales contando reparaciones, techo operativo0,50EUR incluido en los4EUR acumulados. No se autoriza gastar0,50 adicionales al máximo acumulado.

Perfil diagnóstico: gemini-2.5-flash; salida máxima4096, thinkingBudget0, un candidato, sin herramientas ni grounding. La configuración puede diferir de la habitual del producto: debe constar en el resultado y mantenerse fija al comparar prompts. Cada despacho reserva previamente un máximo conservador usando1USD/M entrada y5USD/M salida, bytes UTF8 como cota de entrada,1024tokens de sobrecarga y1024de margen de salida, conversión conservadora5/4. No es factura ni devolución automática de la diferencia. La reserva permanece consumida incluso si la respuesta falla.

Los textos públicos se mantienen en memoria durante el piloto; los informes guardan metadatos/hashes y análisis seleccionados, no el cuerpo ni razonamiento interno. El resto de candidatos se registra como reservado sin generar ni puntuar. Un fallo de transporte termina el ensayo y no autoriza repetirlo. Las fuentes deben seguir en la lista cerrada HTTPS; se respetan restricciones y límites de red. No se activa la IA legacy en el servidor manual ni en el VPS.

## Criterios de revisión

- Resumen fiel a la entrada, cifras y atribuciones conservadas; ninguna afirmación externa añadida.
- Citas literales presentes y distintas en la entrada seleccionada; puntuación normalizada coherente.
- Incertidumbre y escalado apropiados ante entrada incompleta. No tratar respaldo interno como verdad externa.
- Contrato JSON y secciones deep utilizables, sin pérdida silenciosa de datos.
- Revisar por separado puntuaciones crudas y mezcla heurística40/60. No atribuir esa mezcla solo al modelo.
- MBA: abstención y confianza acordes al escaso contexto. La ideología atribuida al medio no es la etiqueta correcta de un artículo. Dos resultados no permiten validar un perfil ni su representatividad; el mínimo funcional sigue siendo5.
- Coste conocido/desconocido, versión de modelo, modo solicitado/efectivo y límite de gasto explícitos.

Esta línea base no tiene muestra suficiente para una tasa estadística ni declara calidad general aceptada. La revisión factual humana y la cadena completa siguen abiertas.

## Disponibilidad, precios y caducidad

Preflight real de models/gemini-2.5-flash devuelve200 y admite generateContent; no hubo generación en ese preflight. Las tarifas oficiales consultadas el14 de noviembre son0,30USD/M entrada textual y2,50USD/M salida con pensamiento. El transporte reserva por encima de esas tarifas. El taxímetro legacy y los catálogos por defecto se corrigieron después a las tarifas del modelo; el transporte conserva sus reservas conservadoras independientes.

Google anuncia redirección automática del alias gemini-2.5-flash a gemini-3.5-flash-lite desde2026-12-01, con cambio de tarifas/perfil. El transporte del piloto caduca estrictamente en esa fecha; no convierte el cambio en una migración aceptada. Fuentes oficiales: [precios y aviso de migración](https://aistudio.google.com/docs/pricing#gemini-2.5-flash), [documentación de thinking](https://firebase.google.com/docs/ai-logic/thinking). La migración/modelo final requiere su propia evaluación antes del despliegue.

## Ajuste del preflight antes del primer despacho

La muestra basada en «las primeras dos noticias» de elDiario dejó de ser admisible al actualizarse el feed: ambas eran restringidas. El intento se detuvo antes de crear marcador y antes de reservar:571 intentos/601147 microEUR, sin variación. La revisión automática bloqueó una comprobación que habría vuelto a invocar run; las inspecciones posteriores fueron de solo lectura y confirmaron ausencia de marcador, informe y reservas nuevas.

Se fija ahora editorial-sources-v1.json con las URLs que habían sido públicas en las sondas ya guardadas. Antes de generar se vuelven a comprobar esas dos páginas (máximo4GET incluyendo redirecciones), las restricciones y los hashes actuales; el protocolo/modelo/texto se congela después. No se elude ningún bloqueo. El comando preflight de pilot.cjs solo comprueba esas fuentes y guarda metadatos, no carga modelos ni usa presupuesto. No se ha reinicializado ni reutilizado ningún ensayo consumido.

## Primer resultado real, antes de afinación

Línea base completada con6 llamadas reales y sin reparaciones:4 análisis Verity (standard/deep en dos artículos) y2 clasificaciones MBA de metadatos. Todas terminan STOP, con uso reconciliado y modelVersion gemini-2.5-flash. Las4 respuestas Verity conservan JSON utilizable, magnitud coherente y factualidad no_determinable; las2 deep conservan secciones. Los hashes de código de la línea base siguieron estables. Reserva nueva164435 microEUR; acumulado765582 y remanente3234418 de4000000. Es reserva conservadora, no factura.

Hallazgos para una candidata de prompt: declaraciones políticas atribuidas pueden confundirse con encuadre editorial del artículo; nombres/atribuciones de fuentes aparecen como supuestos indicadores de sesgo incluso con puntuación0. Se añade distinción entre voz del protagonista, voz del narrador y atribución verificable, sin cambiar escalas ni forzar abstención cuando sí existe valoración editorial observable. MBA debe reconocer que solo dispone del titular/metadatos y no inferir ideología editorial por el partido o identidad del protagonista. No se modifica la verdad factual de ninguna afirmación ni se usa la reputación del medio como etiqueta correcta.

La mezcla heurística40/60 también produce diferencias grandes respecto al modelo crudo y entre idiomas; queda separada de la afinación de prompts. El artículo meteorológico sirve de control no político del proveedor MBA directo: la aplicación normalmente debe filtrarlo antes del análisis político. Dos ejemplos no acreditan perfil agregado de medio.

La candidata tendrá identificador nuevo real-editorial-candidate-20261114-v1, mismo modelo/perfil y subtecho0,50EUR dentro del techo acumulado. Requiere que el hash actual de ambos cuerpos coincida exactamente con el de la línea base antes del primer despacho; si cambia alguno, aborta sin comparar ni sustituir muestra. No se repite el ensayo base ni se puntúa validación reservada.

La configuración privada Jina quedó disponible y David confirmó su modalidad gratuita. La siguiente ronda usa solamente su campo JINA_API_KEY en un proceso aislado: no importa la configuración V1 ni activa jobs. Los resultados y limitaciones de esa ronda se registran en el informe enlazado.


## Cadena acotada de aplicación

`tools/real-sources/application-chain.cjs` es un ensayo de sesión UAT propia, no una ingesta global ni una herramienta de producción. Comprueba marcador de propiedad y DB local; máximo2 noticias,2 extracciones y4 llamadas de generación por montaje, con reserva máxima220000microEUR y techo acumulado4EUR. Usa router/controlador/autenticación/caso de uso/repositorio reales y consulta el Observer servido por Next. La ingesta se limita a entradas de un RSS real mediante adaptador cerrado; no certifica todo el catálogo de feeds. No escribe vectores legacy ni activa indexación paralela.

La idempotencia actual responde409 ante una clave ya comprometida; una petición distinta puede leer la caché. Se deben distinguir cuota de petición, generación nueva y reserva monetaria. Un error del guion no autoriza repetir un ensayo consumido: se conserva su informe y, si es necesario continuar, se comprueba sesión, artículos y análisis ya persistidos antes de cualquier llamada adicional. Los cuerpos reales permanecen solo en la DB desechable; los informes guardan metadatos/hashes y resultados resumidos. No se afirma corpus congelado o aceptación factual general.
