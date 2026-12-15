# Paquete D · Resultados de la validación local

15 de diciembre de 2026 · `feature/v2-admin-dashboard` · Base `add1f13` · Implementación y pruebas `6e93a7152df8f6b750925330c96710184d4fb250`.

**Resultado técnico local**. ADM11 y ADM12 implementados y probados. Ya se puede gestionar el catálogo efectivo de Verity y administrar medios y fuentes de MBA en la misma interfaz. Las bases y los historiales siguen separados. Quedan pendientes la aceptación del usuario, corregir la cobertura del catálogo y probar la calidad editorial con una muestra real mayor. Consulta la [guía de uso y límites](package-d-contract.md) y la [matriz de aceptación](acceptance.md).

## Qué se comprobó en la aplicación

- En [Noticias y RSS](http://127.0.0.1:3164/admin/sources) se comprobó el filtrado por categoría, la búsqueda, la revisión y la confirmación de una sincronización de portada de El País. La petición atravesó Next, el servidor y el proceso de ingesta hasta PostgreSQL persistente V2. La operación terminó con HTTP 200 y COMPLETED. El histórico, la auditoría y la lectura posterior coincidieron.
- En [Media Bias Atlas](http://127.0.0.1:3164/admin/mba) se consultaron los dos países, dos medios y dos fuentes del perfil local. Se revisó y canceló una sincronización antes de confirmar. La base conservó sus ocho artículos de ejemplo. La prueba real de inserción se realizó en otra base, descrita más abajo.
- Playwright con Chromium a 1440 × 1000 y 390 × 844 emulado. Sin desbordamiento horizontal en las vistas probadas. Se utilizó una identidad temporal de Firebase de pruebas con administración y solo la capacidad de sincronización. No se ofreció edición de catálogo a esa cuenta. Una única escritura explícita de ingesta, ninguna inesperada. Se retiraron la identidad y su perfil temporal y se conservó la auditoría. Sin cambios en cuentas personales.
- Los dos servidores y la entrada web respondieron tras el arranque. Las consultas anónimas directas y a través de Next devolvieron 401. Se verificaron permisos, concurrencia, idempotencia, versiones obsoletas, pausas, edición de URL y protección de destinos mediante pruebas automatizadas. Las ediciones de catálogo se probaron en aislamiento. No se cambiaron las fuentes persistentes del usuario.

## Cobertura real de Verity

La ronda automática del 15 de diciembre, hacia las 00:25 en Madrid, recorrió **83 referencias en 11 categorías y 81 URL distintas**. Completó 61 referencias y registró 22 fallidas. El [CSV por referencia](package-d-feed-checks.csv) recoge solo esa ronda. Las horas están en UTC. Las celdas vacías de recuentos indican datos desconocidos. La última columna registra el diagnóstico posterior de los fallos, sin modificar la primera medición.

| Operación | Elegibles | Seleccionadas | Nuevas | Repetidas | Artículos en Verity al terminar |
| --- | ---: | ---: | ---: | ---: | ---: |
| Antes de ingerir | — | — | — | — | 2.691 |
| Ronda automática | 2.870 | 550 | 223 | 327 | 2.914 |
| El País, manual | 153 | 50 | 23 | 27 | 2.937 |

Las elegibles se cuentan por referencia antes del límite de 50 por categoría o sincronización individual. Una misma noticia puede aparecer en varias fuentes. Las 246 nuevas explican el crecimiento de la tabla. Al corte se observaron 62 intentos completados, 22 fallidos y ninguno pendiente, incluida la prueba manual.

### Diagnóstico de las 22 incidencias

En el primer recorrido hubo 21 casos de RSS_UNAVAILABLE y uno de ENTRIES_REJECTED. Una segunda lectura pública bajo las mismas restricciones, sin insertar artículos, permitió separar los casos. Es una observación puntual y no determina si el problema será permanente.

| Segunda lectura | Referencias | Qué revisar al retomar la fase 2 |
| --- | ---: | --- |
| RSS_HTTP | 7 | Comprobar la dirección publicada y la respuesta HTTP del medio. |
| RSS_XML | 7 | Revisar respuestas incompletas o con declaraciones DTD o ENTITY rechazadas por el lector. |
| UNSAFE_FEED_URL | 3 | Verificar URL, resolución y redirecciones. Mantener el bloqueo hasta encontrar una ruta pública válida. |
| RSS_SIZE | 3 | Buscar una versión más acotada del RSS. El límite es 2 MiB. |
| RSS_TIMEOUT | 1 | Repetir en otra ventana para separar una demora puntual de un fallo sostenido. |
| XML_OK con entradas rechazadas | 1 | SPORT devolvió 50 enlaces y ninguna fecha válida en los campos leídos. Revisar formato y posible campo alternativo antes de admitirlos. |

No se asignó la hora actual a noticias sin fecha. Queda pendiente contrastar alternativas oficiales por medio y repetir el recorrido completo. Los porcentajes de rondas anteriores corresponden a otras fechas y reglas de lectura.

## Prueba de ingesta real de MBA

Se creó un país, medio y fuente de prueba en PostgreSQL desechable y se ejecutó el servicio de administración contra la portada pública de El País. La primera sincronización aceptó 100 entradas y guardó 100. La segunda encontró las mismas 100 y añadió cero. Dos repeticiones con las mismas claves devolvieron los resultados previos. En total hubo dos lecturas de red, 100 artículos únicos pendientes de clasificación y cero rechazados. El entorno de prueba se retiró al acabar.

Se comprobó además la descarga aislada del RSS con el perfil local, la política de red del servidor activa e IA desactivada, sin escribir en MBA. La base persistente sigue con medios de ejemplo. Incorporar el catálogo real de MBA y evaluar clasificación, sesgo, tamaño y fechas de las muestras queda para la campaña de validación local.

## Verificación reproducible

Desde la raíz, con las dependencias del proyecto y las bases desechables reservadas por el arnés de integración.

| Comando | Superadas | Omitidas |
| --- | ---: | ---: |
| `node tools/ci/checks.cjs run root unit` | 838 | 0 |
| `node tools/ci/checks.cjs run verity-backend unit` | 2.145 | 0 |
| `node tools/ci/checks.cjs run mba-backend unit` | 366 | 0 |
| `node tools/ci/checks.cjs run verity-frontend unit` | 721 | 0 |
| `node tools/ci/integration.cjs run verity` | 166 | 2 |
| `node tools/ci/integration.cjs run mba` | 19 | 0 |
| **Total sin contar repeticiones** | **4.255** | **2** |

Las dos omisiones pertenecen a los ensayos condicionados de reproducción de RAG (`rag-qualified-replay` y `rag-qualified-replay-v2`). Sin fallos en las ejecuciones finales. Pasaron también los controles `types` de los tres módulos modificados, la compilación, ESLint en los archivos de interfaz modificados y la retirada de las bases desechables de 55432 y 55433. Las pruebas exploratorias de navegador y RSS se contabilizan aparte.

## Datos, coste y alcance pendiente

Antes de aplicar las dos migraciones aditivas se verificó una copia restaurada en aislamiento. Todas las tablas de datos anteriores conservaron sus huellas al migrar. Véase el [registro de persistencia](../v2-local-validation/local-persistence.md). Las escrituras de noticias descritas se hicieron después.

Cero llamadas a modelos, **0 € adicionales** y registro de presupuesto sin cambios. Se mantiene el límite total de 4 €. Sin publicación, despliegue, operaciones en V1 ni cambios en el VPS.

Una operación reclamada que quede pendiente tras una interrupción requiere comprobación supervisada antes de repetir. La recuperación de operaciones inciertas, TOTP real, Firefox, WebKit, dispositivos físicos y la aceptación final siguen abiertos. El [plan](plan.md) continúa con E, políticas y operación, y F, revisión y reintegración local.

## Corrección posterior de búsqueda RSS · 15 de diciembre

Base local bdb4ea2. Revisados el controlador, el cliente Gemini y el menú lateral de la copia local de V1, y el filtro de directorio del frontend anterior de MBA. Se reprodujo el error HTTP 500 del lateral de V2 con «El Pais» en Chromium antes del cambio. La IA de la sesión estaba desactivada. El [buscador por nombre](package-d-contract.md#buscar-un-rss-por-nombre) consulta ahora fuentes y directorios públicos existentes. No inicia una búsqueda web abierta.

- Pruebas independientes de esta corrección, sin sumarlas a los totales históricos. Pasaron 2.151 pruebas de backend y 723 de frontend de Verity, comprobaciones de tipos, compilación web, ESLint de los archivos afectados y regeneración comprobada del directorio. Se corrigieron dos casos durante la validación. Cinco Días compartía dominio con El País y una recarga de la lista de MBA descartaba las sugerencias tras preparar el medio.
- Tras reiniciar el perfil persistente se probó el flujo de interfaz con una identidad temporal autorizada en Firebase de pruebas, retirada al acabar. En la primera repetición se bloqueó el navegador de automatización tras la búsqueda sin coincidencias. Se cerró esa instancia, se confirmó la limpieza y se repitió el recorrido con imágenes, fuentes tipográficas y multimedia bloqueadas. El recorrido final pasó en Chromium de escritorio y móvil emulado. Alcance funcional, sin validación visual de recursos externos.
- El menú lateral devolvió ocho direcciones de El País sin introducir la tilde y dos de BBC News. Se añadió una sola dirección de la BBC en el navegador temporal. Un nombre inexistente devolvió 404 y un aviso de catálogo vacío. En administración se comprobó la preparación del medio El País y de una fuente de El Correo, cancelando antes de guardar. El explorador devolvió resultados para The Guardian y El Mundo antes y después de seleccionar país.
- Sin escrituras administrativas de catálogo, cambios de cuentas personales, cambios de esquema ni gasto de IA. La presencia en el directorio no acredita la disponibilidad de las 185 referencias complementarias. Las incidencias de la ronda inicial siguen su propio seguimiento.
