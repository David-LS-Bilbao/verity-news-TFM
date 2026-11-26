# Hito4: primera evaluación con fuentes y modelos reales

Fecha:2026-11-14. Base cc79a0c más diff local, sin commit ni despliegue. [Protocolo y límites](hito4-real-sources-protocol.md). [Metodología aportada por David](../../architecture/METODOLOGIA_ANALISIS_IA.md). Este informe distingue sonda de acceso, cliente de IA y cadena completa: no declara toda la aplicación validada con datos reales.

## Fuentes comprobadas

| Fuente | RSS | Acceso observado |
| --- | --- | --- |
| RTVE, endpoint legacy /api/noticias.rss |404 | Feed concreto no disponible; no implica fallo de todos los feeds RTVE. |
| BBC World |200,27 entradas en la sonda | Un candidato HTML de3708 caracteres; vídeo con557, tratado como corto. |
| Guardian World |200,45 entradas | Candidatos de2024/9862 caracteres en primera sonda. |
| elDiario |200,105 entradas | Un artículo restringido excluido y uno público candidato de3313 caracteres; las últimas entradas cambiaron después. |

Se usaron rss-parser/Cheerio instalados, GET HTTPS limitados, dominios cerrados y sin bypass. HTTP200 y longitud no acreditan integridad del cuerpo: bodyCompletenessVerified permanecefalse. No se ejecutó Jina ni ingesta de aplicación en estas sondas. Los informes guardan metadatos/hashes, no cuerpos.

## Correcciones deterministas previas

- Deep pedía un JSON que el parser no consumía íntegramente: contrato alineado sin pérdida silenciosa de campos.
- Indicadores citados contrastados con título/contenido seleccionado; citas inventadas o duplicadas no cuentan como tres señales independientes.
- Magnitud normalizada derivada de abs(biasRaw)/10; metadatos de calidad presentes en las cuatro variantes.
- Respaldo interno separado de verdad externa, sin afirmar recuperación externa inexistente.

Las modificaciones previas de David en la apertura del prompt deep se conservaron. No se cambiaron etiquetas, umbrales ni mezcla heurística40/60. Los archivos congelados de la evaluación RAG anterior no se tocaron; esta prueba editorial no sustituye aquella evaluación.

## Dos ensayos de IA realmente completados

Identificadores: real-editorial-baseline-20261114-v1 y real-editorial-candidate-20261114-v1. Dos artículos, uno de elDiario y otro de Guardian; sus hashes coincidieron exactamente entre ensayos. Cada ensayo generó standard/deep en ambos artículos y clasificación MBA sobre sus titulares/metadatos:6 llamadas por ensayo,12 totales, todas STOP, con contadores reconciliados y modelVersion gemini-2.5-flash. No se ejecutó generación sobre reservado ni se seleccionó un modelo nuevo.

Perfil fijo: thinking0, salida máxima4096, un candidato, sin herramientas. El perfil acotado no equivale automáticamente al perfil de producción. El cliente real y parser de cada módulo se usaron directamente, sin DB ni servidor: no acredita permisos/cuotas/persistencia/Observer o ingesta real de extremo a extremo.

| Observación | Base | Candidata comparada |
| --- | --- | --- |
| Declaraciones políticas atribuidas | Deep conservó3 señales y asignó tendencia del artículo; MBA LEFT/confianza0,8. | Se abstiene de inferir voz editorial solo por protagonista/partido; MBA UNCLEAR/confianza0. |
| Noticia meteorológica de control | Standard presentó atribuciones de fuentes como3 indicadores. | No presenta esas atribuciones como indicios de sesgo. |
| Formato, magnitud y alcance factual |4/4 análisis utilizables/coherentes/no_determinable. |4/4 utilizables/coherentes/no_determinable. |
| Límites deep | Presentes en los2 ejemplos. | Ambas respuestas omitieron unknown/risks, pese a conservar otras secciones. |
| Resumen MBA | Revisión de alcance necesaria. | En un caso inventó una entrevista no aportada por el titular. |

Las diferencias son observaciones exploratorias, no tasas de exactitud ni etiquetas humanas definitivas. El caso meteorológico es un control negativo del proveedor MBA directo; el flujo político de la aplicación normalmente debe filtrarlo antes de clasificar ideología.

## Últimos ajustes y límites de validación

Verity1.2.1 exige al menos un límite en unknown y un riesgo de interpretación en risks, sin inventar peligros del suceso. MBA1.1.1 prohíbe inferir entrevista/reunión/lugar u otras circunstancias ausentes del titular. Pruebas offline correctas. La tentativa dirigida real-editorial-candidate-20261114-v2 abortó antes del marcador y de cualquier reserva porque ambos cuerpos habían cambiado respecto al ensayo base. La comprobación posterior de solo lectura confirmó hashes distintos. No se generó esa variante ni se afirma mejora real de esos dos últimos ajustes.

Para la siguiente validación hay que congelar un corpus autorizado reproducible y un conjunto independiente antes de calibrar, con revisión humana. No repetir ensayos consumidos ni cambiar hashes esperados para forzar comparabilidad. No activar reanálisis de cachés de producción por cambiar el prompt.

El taxímetro legacy estimaba con0,075/0,30USD pese a usar Gemini2.5Flash; corregido a0,30/2,50USD/M para texto, conservando conversión monetaria y controles existentes. Pruebas monetarias independientes y cobertura100% del taxímetro. Esto no modifica reservas históricas ni factura.

## Gasto y comprobaciones finales

- Primera reserva nueva:164435 microEUR. Segunda:172588. Total añadido337023; acumulado938170 de4000000 y disponible3061830. Son reservas máximas conservadoras, no factura; no hay reembolsos automáticos.
- Backend Verity:99 archivos,1594/1594 pruebas. MBA backend:34 archivos,270/270. Herramientas dirigidas nuevas:60/60. TypeScript backend correcto según ejecución; taxímetro100% de sentencias/ramas/funciones/líneas. No se declara nueva cobertura total del proyecto por estos resultados.
- Permanecen avisos previos Vitest sobre vi.unmock anidados; no son fallos de esta pasada. Diff --check correcto.
- UAT manual sigue encendida con datos sintéticos y no se reinició en esta tanda. Sin nuevas dependencias, cambios en main, publicación o VPS.

## Configuración privada comunicada después

David añadió backend/.env con claves de V1. Es un archivo (no carpeta), excluido de Git. Se verificó presencia de JINA_API_KEY sin mostrar valores; no se conectaron bases de V1 ni se importó esa configuración al servidor manual.

David confirmó después que su cuenta Jina es gratuita y autorizó continuar. La tarifa comunicada por el usuario no se presenta como una comprobación de facturación del proveedor. Las llamadas posteriores mantienen límites y reservas nominales en el presupuesto canónico; no se realizó ninguna compra ni recarga.

Siguiente ronda: configurar solo el extractor necesario en un proceso aislado, fijar su coste/límite y probar artículo público/bloqueado/error; después ingesta real → extracción → análisis → persistencia/caché → permisos/cuotas → Observer y RAG, sin habilitar jobs o reindexaciones implícitas. La aceptación humana y el cierre de Hito4 continúan pendientes en su alcance factual.

Fuentes primarias de operación: [precios/aviso de Gemini](https://aistudio.google.com/docs/pricing#gemini-2.5-flash), [precios Jina y tarifas heredadas](https://jina.ai/api-dashboard/pricing/), [presupuestos de tokens Reader](https://docs.jina.ai/api.md). El alias Gemini2.5Flash cambia a partir del1 de diciembre de2026; el transporte preparado caduca antes y la migración productiva requiere evaluación.


## Extracción Jina y protección de caché: segunda tanda

Dos sondas reales cerradas, sin reintentos: `jina-public-extraction-20261114-v1` alcanzó el límite de4000 tokens y devolvió12443 caracteres con navegación; `jina-article-body-20261114-v1`, limitada al cuerpo público de Guardian, devolvió631 tokens y3059 caracteres. HTTP200 en ambas. La segunda evita analizar menús como noticia; no demuestra integridad editorial completa (`bodyCompletenessVerified:false`). Los cuerpos no se guardan en los informes.

El cliente de aplicación aplica el selector verificado únicamente a los hosts exactos Guardian; no se extiende por inferencia a otros medios. Si no hay cuerpo utilizable, conserva el error sin reintento a página completa.19 pruebas del cliente y19 del transporte pasan, incluidos rechazo de URL ajena, cabeceras no autorizadas, restricciones, exceso de tamaño/tokens y presupuesto. Las dos llamadas tienen reserva nominal total20000microEUR aunque la cuenta se declaró gratuita: acumulado958170 y remanente3041830 antes de la cadena de aplicación.

Se detectó y corrigió una fuga de campos premium en caché compartida: FREE podía obtener secciones deep generadas por PREMIUM. Ahora un proyector común filtra por el plan/entitlement actual en noticias, detalle, búsquedas y POST; limita afirmaciones/indicadores a5 para FREE y retira razonamiento interno para todos. Conserva la procedencia real del análisis. Administración no concede premium. El panel también espera a que se resuelvan los permisos. Regresión offline con caso de uso cacheado real, sin nueva generación:82 pruebas backend y12 frontend dirigidas; tipos de ambos correctos.

El catálogo de precios por defecto de Observer también se alinea con Gemini2.5Flash:285000/2375000 microEUR por millón de tokens de entrada/salida, con la conversión existente. Se conservan las versiones y costes históricos.46 pruebas monetarias de Verity/MBA, cobertura100% en ambos servicios afectados; no se afirma cobertura total nueva.


## Cadena de aplicación con dos noticias reales

Se ejecutó la ingesta acotada de dos entradas reales de Guardian y, mediante router/controlador/caso de uso/repositorio reales con Firebase de staging, un standard y un deep. Se conservaron ambos resultados y las dos extracciones en la base desechable. Los análisis no escribieron vectores legacy. El deep nuevo incluye unknown/risks; es evidencia funcional de un caso del último prompt Verity, no una evaluación estadística ni prueba del último MBA. Continúa pendiente el corpus independiente y la aceptación factual humana.

Trazabilidad del montaje: v1 abortó por clave vaciada en el entorno aislado antes de proveedores, sin gasto; v2 ingirió ambos artículos y completó el standard, después falló por esperar200 donde la idempotencia vigente responde409. v3 tuvo un ReferenceError de montaje antes de proveedores. v4 continuó desde las filas existentes, sin repetir el standard; completó el deep y se detuvo por un campo equivocado del guion (entitlements vive en preferences, no es columna User). Se corrigieron esos supuestos; informes y marcadores previos permanecen sin reescribir ni devolver reservas. Estas interrupciones no se contabilizan como una cadena totalmente superada.

Llamadas de esta cadena:2 Jina y2 Gemini, las cuatro respondidas; reservas nuevas75910microEUR. Sumadas las dos sondas Jina previas, esta tanda añadió95910: acumulado1034080 de4000000, remanente2965920,589 intentos todos response_received. No son factura. Observer persistió2321/4212 tokens y estimaciones2204/5268microEUR de los dos análisis.

La verificación posterior sin proveedores confirmó: datos persistidos, invitado sin cuerpo/análisis, análisis bloqueado antes de la solicitud propia, FREE sin deep tanto en POST cacheado como detalle y PREMIUM con límites deep. Reveló una incompatibilidad adicional: el backend sanea requestId/correlationId a null por privacidad, pero el agregador exigía strings y descartaba Verity cuando había filas reales. No se soluciona reexponiendo identificadores privados; se ajusta el contrato y su regresión.

Se prepara una transferencia temporal local ignorada, limitada a las dos noticias, precios/prompts y dos trazas (sin usuarios ni credenciales), para conservar estas generaciones durante la recompilación UAT. Tras restaurar se elimina ese archivo; las cuentas se renuevan. Los informes de verificación guardan estados/metadatos, no cuerpos.


## Verificación final completada

`real-application-cache-20261114-v6.report.json`: passed, etapa completed. Las dos noticias/análisis se restauraron transaccionalmente en la nueva sesión propia; el temporal de transferencia fue eliminado. Las cuentas de prueba antiguas se retiraron y se renovaron las tres de3166. Las identidades adicionales del ensayo se eliminaron al concluir cada comprobación.

Servidor real3160: invitado sin cuerpo ni análisis; identidad propia sin desbloqueo obtiene análisisnull; solicitud standard sobre deep cacheado funciona sin proveedor y omite deep para FREE; detalle posterior conserva esa proyección; al pasar la identidad propia a PREMIUM aparecen unknown/risks. Agregador Next3164: Verity/MBA disponibles,2/2 trazas reales presentes y precios/tokens conservados. Presupuesto idéntico antes/después de la verificación:1034080 reservados,2965920 disponibles.

Evidencia compuesta: ingesta+standard en v2, deep en v4 y verificación final sin proveedores en cache-v6. No se declara un run monolítico pasado ni se ocultan los intentos fallidos del montaje. La aplicación permite revisar la caché de los dos artículos; el resto de36 entradas siguen siendo sintéticas. No hay nuevo E2E visual declarado, corpus independiente, certificación global de feeds o RAG de estos dos artículos. Estos puntos y la revisión factual humana mantienen abierto Hito4.

Resultados de regresión: backend completo1621/1621; frontend completo452/452 antes del último arreglo de contrato, seguido de53/53 pruebas dirigidas de éste y TypeScript; harness de fuentes/transportes82/82. Compilación/arranque UAT correctos y diff sin errores. Sin nuevas dependencias, commit, publicación, main ni VPS.
