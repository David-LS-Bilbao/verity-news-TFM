# Fase 2 — RSS reales, persistencia y acceso a artículos

**Estado: abierta.** Corte del 9 de diciembre de 2026 en `v2/local-validation`, desde `c1de1d1`. Cambios de código probados en `2c12b62`, `2d7ab13`, `ea5bdd0` y `a8a678d`. La [matriz de 168 referencias configuradas](phase2-feed-matrix.csv) es una fotografía de este corte, no una garantía de disponibilidad futura. No se usaron V1, producción, VPS ni datos de usuarios.

## Catálogo y lectura

El catálogo estático contiene 83 referencias Verity en 11 categorías y 85 referencias MBA en 43 medios de cinco países; son 154 URL distintas. El barrido seguro leyó 123/154 URL y clasificó 31 fallos. Por módulo, ese lector procesó 59/83 referencias Verity y 76/85 MBA. El adaptador que realmente utiliza Verity procesó **67/83** y falló en **16/83**; las once categorías devolvieron noticias con URL y fecha válidas. Las diferencias entre los dos lectores figuran en columnas separadas de la matriz: un rechazo del lector seguro no se atribuye automáticamente al producto.

Las 16 incidencias de Verity en el adaptador fueron: tres HTTP 403, dos 404, una 406, una 410, una 412, seis feeds de formato inválido y dos errores genéricos que una comprobación directa identificó como RSS no reconocido (Bolsamanía) y XML mal formado (WebConsultas). Los nueve fallos MBA fueron dos de El Confidencial, uno de The Guardian, dos de The Independent, dos timeouts de The Washington Post y dos de CBS News. Son estados observados, no medios declarados cerrados definitivamente.

Entre los feeds que sí se leen, **cinco** tenían una última fecha observada anterior a siete días: Expansión, La Vanguardia/Salud, Metro Politics y dos de CNN. **Dos** feeds de Le Parisien proporcionaron 100 elementos cada uno sin fecha de publicación; MBA los comprobó pero descartó los 200, sin inventar una fecha. La matriz separa disponibilidad, antigüedad y artículos realmente insertados.

Se sustituyeron **12 URL obsoletas** de Verity tras comprobar el nuevo feed con el parser: cuatro de EL PAÍS/Cinco Días, tres de Xataka/Genbeta/Applesfera y cinco de Invertia, SINC, El Plural, EL PAÍS/Salud y FormulaTV. Las páginas de [RSS de EL PAÍS](https://elpais.com/info/rss/), [Xataka](https://www.xataka.com/xataka/suscribete-a-xataka), [Genbeta](https://www.genbeta.com/genbeta/suscribete-a-genbeta), [Applesfera](https://www.applesfera.com/general/suscribete-a-applesfera) y [SINC](https://www.agenciasinc.es/Sobre-SINC/RSS) dieron enlaces primarios; los demás candidatos se aceptaron solo después de devolver XML actual y artículos fechados. La atribución de Naukas y WebConsultas dejó de confundir `as.com` dentro de sus dominios con el medio AS; Invertia y Vanitatis también conservan su identidad.

## Bases aisladas e idempotencia

El ensayo directo `run-live` creó PostgreSQL nuevos en Docker, migró sus esquemas con guardas de identidad, llamó una vez a los 168 feeds mediante el cliente Verity y el `SafeFeedReader` de MBA y retiró las bases al terminar. Verity recibió 1.010 elementos entre categorías y guardó **958 URL distintas**, sin enlaces ni fechas inválidos y sin fuente `Unknown`. MBA comprobó los 85 feeds, registró **2.366 artículos** de los 76 XML leídos y marcó nueve fallos. Solo **74** feeds MBA aportaron artículos; los dos de Le Parisien quedaron en cero por falta de fecha. `cleanup=completed`.

El ensayo separado `run` reinyectó dos metadatos de RSS reales por feed legible en bases nuevas: **115** noticias Verity y **141** artículos MBA. La segunda pasada creó **cero** artículos nuevos en ambos módulos; una corrección simulada del titular de una URL existente se actualizó en la misma fila de Verity. Esta prueba de repetición usa metadatos previamente capturados; la pasada directa confirma además que ambos lectores reales llegan a sus respectivas bases.

**Incidencia funcional pendiente:** 52 elementos de la pasada directa de Verity tenían una URL ya introducida por otra categoría. El `upsert` evita duplicados, pero la columna escalar `category` toma la última categoría procesada. Una noticia compartida puede desaparecer del filtro de su categoría anterior. Requiere representar pertenencia a varias categorías o fijar una política explícita y repetir API/UI; la fase 2 sigue abierta por este defecto propio.

## Extracción y paywall

Una noticia pública actual de The Guardian se extrajo con el cliente Jina de la aplicación: HTTP 200, 6.907 caracteres y 1.432 tokens informados por el proveedor. En una noticia actual de EL PAÍS, el HTML público declaró `isAccessibleForFree=false`; siete enlaces adicionales devolvieron 403. Un único ensayo Jina de esa noticia obtuvo HTTP 200 y 5.397 caracteres en memoria. El detector de Verity respondió **PAYWALLED**, `analysisBlocked=true`, por la señal textual de suscripción. Ninguno de los dos ensayos guardó el cuerpo del artículo ni llamó a Gemini.

Se corrigió el flujo para interpretar también `isAccessibleForFree=false` si Jina o contenido estructurado lo entregan. Jina no transmitió esa bandera en el artículo ensayado (`metadataFlags=null`), por lo que la detección real dependió de la señal textual. Verity ahora decide el acceso **antes** de persistir el texto extraído; una regresión verifica que una respuesta restringida no guarda el cuerpo y no llega a Gemini. El ensayo real de Jina ejercitó cliente y detector sin escribir en la base; falta comprobar el flujo HTTP completo de análisis con un artículo restringido real en la fase de uso por roles.

## Repetición y coste

```text
cd media-bias-atlas/backend
node -r ts-node/register scripts/phase2-catalog-probe.ts plan
node -r ts-node/register scripts/phase2-catalog-probe.ts run
cd ../..
node tools/real-sources/phase2-db.cjs plan
node tools/real-sources/phase2-db.cjs plan-live
node tools/real-sources/phase2-db.cjs run <informe-catalogo-local>
node tools/real-sources/phase2-db.cjs run-live <informe-catalogo-local>
```

El informe final de catálogo quedó en `tmp/real-sources/catalog-phase2-2026-12-09T17-28-31-371Z.json`, el replay en `phase2-db-2026-12-09T17-29-01-308Z.json` y la última pasada directa en `phase2-db-2026-12-09T17-45-14-896Z.json`. Son archivos locales ignorados por Git. Los sondeos Jina tuvieron identificadores únicos, sin reintentos; sus informes saneados están en ese mismo directorio. La reserva nueva fue **0,020000 EUR**. El guard canónico suma **3,216341 EUR** reservados y deja **0,783659 EUR** del máximo total de 4 EUR; no es una factura.

Pruebas del código: 9 pruebas RSS y 82 de Jina/paywall/análisis en Verity, 3 del sincronizador MBA y 36 del arnés de fuentes/Jina; `tsc --noEmit` en ambos backends. La pasada directa y el replay terminaron con `status=passed` y `cleanup=completed`. Las comprobaciones de formato usaron `git -c core.whitespace=cr-at-eol diff --check` porque el archivo RSS ya estaba versionado con CRLF.

## Condiciones para cerrar la fase

1. Resolver la pertenencia de una URL a varias categorías y repetir ingesta, filtros API y presentación con noticias compartidas.
2. Decidir y probar el tratamiento de feeds legibles pero antiguos o sin fechas. MBA debe mostrar fechas de muestra reales; no se sustituirán por la fecha de consulta.
3. Mantener el seguimiento feed por feed de los 16 fallos Verity y nueve MBA. Los bloqueos de un medio no se sortearán; los 404/410 o formatos obsoletos se sustituirán solo con RSS público vigente y comprobado.
4. Probar en la fase de uso local el artículo restringido a través de API/UI y confirmar que no aparece contenido ni análisis privado. Esta prueba complementa el bloqueo del cliente y del caso de uso ya verificado.

El catálogo aquí evaluado es el estático. Las búsquedas dinámicas de Google News, feeds descubiertos localmente, calidad de modelos, MBA editorial, RAG, Observer y navegación móvil conservan sus fases posteriores. No se ha desplegado ni se ha probado la V2 en el VPS.
