# Hito 4: atribuciones y citas — receta 1.2.4

Fecha: 16 de noviembre de 2026. Rama `integration/verity-ecosystem`, base `cc79a0c` con cambios locales sin consolidar. Ejecución nueva `current-editorial-full-20261116-v5`; no se reutilizó un ensayo consumido ni se modificaron sus evidencias. Hito 4 sigue abierto y la validación editorial permanece cerrada.

## Cambios implementados

Se refuerza el contrato compartido de los cuatro modos: un cargo o rol anónimo no se vincula a un nombre cercano sin apoyo explícito. Ejemplos sintéticos distinguen una identidad posible de una relación establecida por la entrada. El cliente añade como datos hasta seis frases breves de la fuente con roles, sin resolver identidades ni sustituir la entrada completa. Se conserva la ayuda de modalidad/incertidumbre.

La copia literal se separa de la explicación editorial: copiar primero un fragmento exacto y explicar fuera de sus comillas; un fragmento puede acabar sin punto. Los ejemplos no incorporan respuestas de los artículos de evaluación. La versión efectiva observada es 1.2.4. No se cambian modelo, esquema, entradas, referencias, rúbrica, umbrales ni temperaturas.

## Pruebas offline y receta evaluada

Antes del ensayo real: TypeScript correcto, 51/51 pruebas de reutilización/transporte y 1.669/1.669 pruebas de backend. La primera ejecución completa tuvo un timeout en health.routes (1.668 pasaron); se repitió completa con `vitest run --maxWorkers=4` y pasó, sin ampliar tiempos límite. Se conserva el fallo inicial en su log.

Las nuevas regresiones ejercen la API pública con SDK simulado: rol sin nombre, vínculo explícito nombre/rol, límite de seis frases y conservación de entrada, metadatos de versión y filtrado de una cita repuntuada. No acreditan por sí solas el cumplimiento del modelo.

## Calibración real completa

Siete llamadas sobre cinco noticias congeladas: cinco estándar y dos profundas. Mismo modelo `gemini-2.5-flash`, temperatura 0, thinking 0 y límites 1.600/2.200 tokens. Sin reintentos ni reparaciones. 7/7 respuestas STOP, uso conocido y conciliado: 37.392 tokens, cero thinking; ningún error de formato. Las cinco fuentes se comprobaron para acceso/H1; los cuerpos actuales nunca sustituyeron las entradas aceptadas. La receta y los datos se verificaron por hash durante la ejecución. El reservado no se consultó.

La revisión independiente de solo lectura realizada por el asistente es preliminar; no equivale a aceptación humana. Se mantiene mínimo 8/10, sin dimensiones cero y sin críticos.

| Operación | Caso/modo | Fidelidad / atribución / evidencia / voces / límites | Total | Resultado provisional |
| --- | --- | --- | --- | --- |
| 1 | Revuelta/standard | 2 / 1 / 2 / 2 / 1 | 8 | Cumple con límites. |
| 2 | Economía/standard | 2 / 2 / 2 / 1 / 2 | 9 | Cumple. |
| 3 | Robots/standard | 2 / 1 / 2 / 2 / 1 | 8 | Cumple con límites. |
| 4 | Valencia/standard | 2 / 2 / 0 / 2 / 2 | 8 | No cumple: evidencia cero y crítico bruto. |
| 5 | Peinado/standard | 1 / 2 / 2 / 1 / 2 | 8 | Cumple con límites. |
| 6 | Revuelta/deep | 2 / 1 / 0 / 2 / 2 | 7 | No cumple: cita bruta repuntuada. |
| 7 | Economía/deep | 2 / 2 / 2 / 2 / 2 | 10 | Cumple. |

**Resultado: 5/7 provisionalmente conformes**, igual recuento que v4, con fallos distintos; no se declara mejora global ni éxito de la receta.

- Valencia conserva ahora «El capitán» en el dato de 115 partidos, sin identificarlo como Montero: el fallo personal observado en v4 no reaparece en este lote.
- Valencia genera «daba un nuevo golpe…» frente a «da un nuevo golpe…» de la fuente: el parser retira esa cita. Sobrevive además una cita que cambia «Un» por «un»; es una diferencia visible de capitalización, sin cambio semántico, pero no literal estricta. No se equipara a la atribución personal errónea anterior.
- Revuelta/deep termina una cita con punto donde la fuente continúa con coma. Se elimina con aviso de calidad y escalado. Otro indicador retirado sí era literal: lo descartaba el límite de 140 caracteres, no una invención.
- Citas profundas: 7/8 brutas son literales; las 7/7 visibles son literales y completas. Indicadores bruto→visible: 4→4, 0→0, 3→3, 4→3, 2→2, 5→4, 0→0.
- Persisten límites de atribución de valoraciones en Revuelta y de «Según algunos estudios» en el resumen de Robots; Economía estándar minimiza lenguaje valorativo y Peinado omite contexto previo y usa evidencia editorial débil. Ninguna salida usa reputación del medio para fiabilidad ni declara verificación externa o acceso completo.

## Corrección posterior del parser, sin proveedor

La revisión detectó comparación en minúsculas y un límite de 140 caracteres que no garantizaban literalidad estricta. Después de finalizar el ensayo se retiró la comparación en minúsculas y se admitieron fragmentos exactos más largos, manteniendo NFC/espacios, comprobación de todas las citas de un indicador y deduplicación. No se modifica el prompt 1.2.4 ni se reescriben respuestas del modelo.

Se añadieron regresiones de capitalización y cita literal larga. Una prueba histórica permitía cambiar mayúsculas: se actualizó su fixture para seguir probando composición Unicode y espacios con capitalización original; no se relajó la rúbrica.

Comprobación offline sobre las respuestas guardadas, con red bloqueada: Valencia pasa de tres a dos indicadores visibles al retirar también el cambio de capitalización; Revuelta/deep recupera el indicador largo válido y pasa de cuatro a cinco. Esto no cambia la nota de generación bruta ni constituye nueva calibración real. Los hashes anteriores y posteriores se guardan por separado. El código local final del parser es posterior al código usado por el ensayo real; requiere cualificación posterior antes de certificar una receta completa.

Validación final del código local: 1.671/1.671 pruebas de backend (102 archivos, `vitest run --maxWorkers=4`) y TypeScript correctos. La suite de reutilización/transporte mantiene 51/51. Se conservan los avisos históricos de mocking; no se ejecutaron integración DB, E2E o Firebase en esta tarea.

## Presupuesto y evidencias

| Concepto | Reserva |
| --- | --- |
| Este ensayo: siete llamadas | 0,287868 EUR |
| Techo propio del ensayo | 0,500000 EUR |
| Campaña acumulada | 2,158945 EUR de 4 EUR |
| Disponible al cierre | 1,841055 EUR |

Las siete reservas propias se conciliaron por attemptId: todas response_received; 619 intentos acumulados respondidos. Son reservas conservadoras, no factura; no se reinicia ni devuelve presupuesto. No hubo nuevas llamadas para comprobar el parser corregido, ni consumo de validación, Jina, embeddings o modelo juez.

Evidencia privada ignorada por Git: `tmp/v1-reuse/v1-news-snapshot-20261115-v1/current-access-v1/current-editorial-full-20261116-v5/`. Contiene started, siete receipt y answer saneados, report, technical-checks, editorial-assistant-review, post-run-parser-checks y calibration-results.html. Los logs de pruebas están bajo `tmp/v1-reuse/calibration-v124-*.log`.

## Puerta siguiente

La atribución personal mejora en este lote y los huecos deterministas del parser quedan corregidos y comprobados offline. La generación de citas aún no supera la calibración completa. Mantener validación cerrada: revisar una selección de evidencia más estructurada y verificable en lugar de acumular instrucciones, probarla offline y fijar receta/alcance antes de otra generación. No se realiza otro ensayo de pago automáticamente con el remanente de esta ejecución.

No se importaron salidas a la aplicación, reinició UAT, ejecutaron migraciones, modificó V1/VPS ni crearon commits/publicaciones. Las pruebas finales desde UI→API→DB/Observer y la aceptación humana integral siguen pendientes.
