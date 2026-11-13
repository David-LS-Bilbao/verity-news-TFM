# D4: muestra y fechas observadas, validación local

Fecha: 2026-11-13. Estado: política D4 e implementación validadas localmente. Referencia anterior ace03a2; código y pruebas corresponden al lote consolidado con este informe. Sin despliegue, publicación o consumo IA.

## Comportamiento resultante

Se adopta [ADR-004](../../adrs/ADR-004-mba-sample-dates.md): mínimo de cinco análisis y dominancia existentes, cohorte histórica acumulada sin ventana temporal nueva. Se muestran el rango de publicación y la última fecha de análisis conocidos, con cobertura de fechas respecto al total de análisis completados con etiqueta. No se aplican etiquetas automáticas de vigente/reciente/caducado ni se inicia actualización al leer.

La cohorte temporal es exactamente la de la distribución: análisis COMPLETED con etiqueta no nula, sobre artículos políticos del medio. Se excluyen fechas de registros sin etiqueta. Fechas nulas o inválidas no se sustituyen por creación, actualización, hora actual o comprobación de RSS. Cuando falta alguna, los extremos y la última fecha solo representan el subconjunto fechado, no necesariamente toda la muestra.

El perfil añade `sample` con scope, publicationFrom/publicationTo, publicationDatedCount, lastAnalyzedAt y analysisDatedCount. El backend calcula agregados sobre campos ya existentes y serializa las fechas en ISO UTC. No se añaden migraciones. Catálogo, recuentos, reglas de clasificación y mínimo permanecen iguales.

El proxy valida el scope, fechas canónicas, orden y coherencia de cobertura antes de proyectarlas. Una API anterior sin metadatos sigue mostrando perfil y fechas desconocidas. Metadatos proporcionados contradictorios no se corrigen con fechas inventadas. La UI muestra UTC, cobertura parcial y advertencia de periodos distintos en comparación; el mínimo del MVP no se presenta como garantía estadística.

## Validación ejecutada

| Comprobación | Resultado |
| --- | --- |
| MBA backend unitarias | 160 superadas en 24 archivos. |
| MBA backend tipos y build | Correctos. |
| Frontend unitarias | 354 superadas en 43 archivos. |
| Frontend tipos y build | Correctos. |
| ESLint de los siete archivos frontend modificados | Sin errores. |
| Harness | 190 pruebas superadas. |
| Navegador → Next → proxy → MBA → PostgreSQL, sin mocks API | Cinco recorridos superados. |
| Integración MBA existente sobre DB desechable | Catorce pruebas superadas. |

Las regresiones cubren rango real, máximo conocido, registros sin etiqueta, fechas ausentes/inválidas/futuras, cobertura parcial, API antigua, coherencia del DTO y ausencia de sustitución por RSS. Las fechas futuras se presentan como valores registrados, sin calificarlas como recientes o vigentes.

## Datos reales de prueba e integridad

Se creó únicamente la DB MBA del compose separado, loopback 55433, comprobando nombre/propietario antes de preparar las cinco migraciones existentes. El fixture continúa siendo sintético, sin proveedores: ocho artículos/análisis ya calculados. Para Diario Norte, publicaciones del 1 al 6 de noviembre de 2026, última fecha de análisis conocida el día 9 y cobertura de análisis 5/6. Para Revista Sur, publicaciones del 7 al 8, última fecha conocida el día 9 y cobertura 1/2. RSS se comprobó el día 10: la prueba distingue explícitamente esos conceptos.

Los snapshots de las ocho tablas de aplicación coinciden tras fixture, arranque y recorrido lector. Los tres contadores de intentos salientes fetch/http/https quedaron en cero. Después de cerrar el servidor lector se ejecutaron por separado las catorce regresiones existentes, que crean y eliminan fixtures de forma intencionada. La afirmación de ausencia de cambios corresponde a la fase de lectura, no a las escrituras deliberadas de esa suite o de preparación.

Se retiraron Next3144, MBA3142, contenedor y red desechables; se comprobó ausencia de listeners en esos puertos y 55433. No se tocaron bases o entornos privados de desarrollo/producción. Los análisis ya presentes son fixtures, no inferencias nuevas.

[Resumen saneado versionado](../../../tests/harness/results/mba-sample-dates-v1.summary.json). Logs: tmp/d4-backend/ (backend unitarias/tipos/build), tmp/d4/ (frontend unitarias/tipos/build y harness), tmp/d4-integrated/ (snapshots, red, navegador, integración y retirada). Capturas de escritorio/móvil revisadas, sin desbordamiento horizontal. No se suben logs completos, credenciales o datos privados.

## Pendientes de entrega

D4 queda definida y validada para el MVP de fechas observadas, sin prometer un SLA de actualización o representatividad estadística. Nuevos umbrales de caducidad, ventanas o mínimos exigirían otra decisión y evaluación. Permanecen D5, CI, validación administrativa Firebase real y preparación de entrega. [TD-RAG-001/002](technical-debt.md) siguen abiertas y D3 no se cierra. Esta validación no acredita inferencia IA real, producción, carga o coverage global.
