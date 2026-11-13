# ADR-004: muestra histórica y fechas observadas en MBA

Fecha: 2026-11-13. Estado: adoptada para presentación del MVP local al continuar D4. Sin autorización de despliegue, IA o cambios de clasificación.

## Decisión D4

Se conserva el mínimo de cinco análisis completados con etiqueta sobre artículos políticos y la regla de dominancia existente. Es una regla funcional del MVP, no garantía de representatividad o fiabilidad estadística. No se cambia el proveedor, el prompt o la entrada de título/URL/fecha.

La muestra sigue siendo histórica acumulada: todos los análisis COMPLETED con etiqueta no nula de artículos marcados políticos del medio. No se introduce una ventana temporal o selección por actualidad que altere sus recuentos o etiquetas.

Se presentan fechas observadas, sin clasificar automáticamente el perfil como vigente, reciente o caducado. El periodo corresponde al mínimo/máximo de publishedAt de los artículos de esa misma cohorte que tengan fecha válida. La última fecha de análisis conocida es el máximo analyzedAt válido de la cohorte. Se informa por separado cuántos registros tienen fecha de publicación y de análisis, sobre el total completado con etiqueta.

Si faltan fechas, los extremos solo describen el subconjunto fechado. No se infiere que la última fecha conocida sea el último análisis de todos los registros. Sin fechas se indica desconocido; no se sustituyen por createdAt, updatedAt, comprobación de feed o la hora actual. Los periodos de dos medios pueden diferir y no se presentan como una ventana común.

## Contrato y compatibilidad

El perfil añade sample con scope fijo all_completed_labeled_political_articles; publicationFrom/publicationTo, publicationDatedCount, lastAnalyzedAt y analysisDatedCount. Backend usa Date|null y JSON serializa ISO UTC; el proxy valida fechas, orden y cobertura y proyecta los campos públicos. Catálogo y reglas de resumen conservan su contrato.

Ante una API anterior sin sample, la UI conserva los recuentos válidos e indica fechas desconocidas. Metadatos proporcionados contradictorios no se corrigen inventando datos. No se modifica esquema, historial o fuentes; son agregados de lectura sobre campos ya existentes.

## Actualización y límites

La lectura no inicia sincronización, clasificación o análisis. Las operaciones ya existentes siguen reservadas a administración; no se añade actualización automática ni un SLA temporal. Cambiar el mínimo, ponderar antigüedad o fijar caducidad requerirá una evaluación de muestras y una decisión versionada, en lugar de elegir un número de días sin evidencia.

Se escoge la alternativa de mostrar fechas sin etiqueta automática de antigüedad frente a umbral fijo o ventanas por medio. D4 queda definida para este MVP con esta política de presentación; no certifica calidad IA ni resuelve D3, D5, Firebase real o entrega.
