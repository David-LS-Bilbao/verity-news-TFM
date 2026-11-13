# Hito 3 cerrado técnicamente en local

Fecha: 13 de noviembre de 2026. Rama: integration/verity-ecosystem. Estado: **V2-03 completado como integración técnica local**. La aceptación humana corresponde al Hito 4; la candidata, el CI remoto y el despliegue mantienen sus propias puertas.

[Resumen verificable con hashes](../../../tests/harness/results/hito3-closure.summary.json). [Protocolo independiente congelado](hito3-qualification-protocol-v2.md). [Resultado saneado del ensayo real](../../../tools/embedding-eval/results/qualification-v2.summary.json).

## Resultado de la evaluación real

| Comprobación | Resultado | Criterio previo |
| --- | --- | --- |
| Calibración positiva | 16/16 correctas | 16/16 |
| Calibración negativa | 16/16 abstenciones | 16/16 |
| Validación positiva independiente | 31/32 correctas; una abstención | Al menos 30/32 |
| Validación negativa independiente | 32/32 abstenciones | 32/32 |
| Respuestas sin respaldo, formato inválido e indisponibilidad | 0 en las tres categorías | 0 |
| Búsqueda positiva, calibración y validación | Recall@3 = 1; MRR@3 = 1 | >=0,90 y >=0,85 |

Se utilizaron 32 artículos ficticios nuevos, 64 fragmentos y 96 preguntas, con calibración y validación separadas. Las etiquetas no intervienen en el ranking ni se envían al proveedor. El mínimo positivo conserva la proporción original aprobada de 15/16; no se rebajó tras medir. La validación se abrió únicamente después de superar la calibración.

La ejecución realizó 304 peticiones reales sin reintentos: 160 embeddings y 144 generaciones/verificaciones. Su reserva fue de 0,282928 EUR. El máximo acumulado de la campaña sigue siendo 4 EUR: **0,601147 EUR reservados y 3,398853 EUR disponibles**, 571 peticiones recibidas. Las reservas son conservadoras; no representan una factura. No se reinició ni devolvió presupuesto.

La evidencia es limitada al corpus sintético y a cobertura literal de referencias, con verificación independiente. No certifica exactitud poblacional ni sustituye la revisión factual de David. La abstención positiva restante se conserva en el resultado; no se ha corregido el modelo ni ajustado criterios sobre ese conjunto después de evaluarlo.

## Implementación y decisión D3 local

Se adopta para el entorno local de pruebas Gemini Embedding001, 768 dimensiones y L2, con generación Gemini 2.5 Flash-Lite. El descriptor y las recetas se vinculan al namespace 9d45054381772042006f1052ab96dc3f6175a4bb1875eaac2461b3192c10ee86. El plan ejecutado es b4679c23362eb5f1c8871a55d15921287ccdf45c2f461f3a9c2600fc15c21c83.

La propuesta evidence-sentences/v1 selecciona entre una y tres frases contiguas mediante identificadores. La aplicación obtiene los offsets y el texto literal del snapshot. El título puede resolver la entidad o anáfora dentro de la misma fuente; no aporta hechos ausentes ni autoriza conocimiento externo. Se mantiene el verificador evidence-prompts/v1. El resultado sigue siendo una cita atribuida o una abstención explícita, sin respuesta general de reserva.

El índice paralelo, su procedencia, hash de fuente, filtros y estados durables se mantienen separados de la columna legacy. La indexación no repite el análisis editorial. El backfill confirma antes de avanzar y no vuelve a enviar automáticamente trabajo incierto o dejado en curso tras una interrupción. Los artículos que exceden el límite de fragmentos se rechazan de forma transparente, sin truncar silenciosamente el resto.

La activación queda confinada a staging local, base desechable y guard de pruebas. Se ensaya la composición paralela y el retorno off sin intentar el proveedor retirado. El valor predeterminado sigue apagado. Esto acredita corte/retorno local; no autoriza tráfico, reindexación o migración productivos.

## Integración, calidad y persistencia

| Área | Evidencia final |
| --- | --- |
| Backend | 1538/1538 pruebas, 97 archivos; tipos y compilación correctos. |
| Cobertura global backend | 87,52% sentencias; 87,44% ramas; 88,34% funciones; 87,57% líneas. |
| Zona crítica revisada | 14 archivos completos y 21 funciones Gemini con 100% de elementos instrumentados; sin bajar umbrales ni excluir código. |
| Arnés completo | 467/467; cero fallos y cero omitidas. |
| PostgreSQL desechable con replay | 145 pruebas correctas; 64 vectores reales guardados y 96 consultas verificadas; cero llamadas nuevas de IA. |
| Replay histórico V1 | Una prueba omitida explícitamente: su ensayo no superó calidad. El replay actual V2 sí se ejecutó. |
| Navegador y Firebase staging reales | 67 checkpoints correctos; identidades efímeras propias, ambas APIs/DB y Observer, fallos/roles/aislamiento y limpieza completa. IA apagada en esa cadena. |

La comprobación SQL liga el hash de cada petición real con el vector guardado, los inputs y el namespace. Importa únicamente la cohorte sintética propia, comprueba ranking, deduplicación y scores, repite el backfill sin llamadas adicionales y conserva la columna legacy. Se retiraron los recursos desechables.

Observer conserva usuario, petición, correlación, modelo, versión del prompt y contadores validados en las nuevas operaciones. El contexto se aísla por solicitud concurrente. Ausencia de uso o precio mantiene null; fallos de telemetría no alteran la respuesta ni duplican el proveedor. Estas propiedades se verifican con persistencia real y HTTP simulado; la cadena Firebase y la evaluación IA real se acreditan por separado. No se presenta ninguna de ellas individualmente como una petición completa real de navegador a proveedor.

QA-02 queda cerrado en su alcance crítico local. El caso de uso de análisis completo, paywall, auth, cuotas, taxímetro, contratos y adaptadores de evidencia, transporte/presupuesto y Observer nuevos alcanzan el 100% indicado. En Gemini se detallan las funciones de parseo, repair, limpieza, contabilidad y reintentos: el archivo mixto completo conserva otras capacidades y no se declara cubierto al 100%.

La cola inalcanzable de reintentos se eliminó conservando los límites internos positivos de dos/tres intentos; se verifica agotamiento y rechazo sin coste exitoso inventado. El fallo operativo EPERM al reemplazar el presupuesto temporal en Windows quedó reproducido. La corrección conserva el lock y los bytes de ambos estados y permite únicamente cinco esperas locales de 25 ms; el callback HTTP se ejecuta una sola vez. El journal acumulativo evita sustituir un archivo de progreso abierto y cierra los descriptores incluso si falla la primera escritura. El guard canónico y su nonce, formato, reservas y techo se conservan.

## Antecedentes preservados

El [primer informe de Hito 3](hito3-local-results.md) conserva el reservado detenido en el caso 13, sin puntuación ni repetición. La [cualificación V1 posterior](../../../tools/embedding-eval/results/qualification-v1.summary.json) permanece rechazada: 13/16 positivas, 16/16 negativas. Motivó una corrección de selección/contexto, comprobada con datos nuevos más amplios; no se volvió a puntuar ni reutilizó como validación. No se afirma conocer el razonamiento interno exacto de los modelos cuyas respuestas crudas no se guardaron.

## Próximo hito y puertas pendientes

Corresponde iniciar Hito 4 con el [guion de pruebas de uso](v2-acceptance-matrix.md): revisión factual y comprensión, escritorio/móvil/teclado, perfiles y favoritos A/B, cuotas, MBA, Observer y estados de error. David realiza la aceptación y una segunda ronda verifica las correcciones. Las pruebas que llamen a proveedores deben mantener el presupuesto acumulado y su alcance explícito; el guard de esta campaña no habilita consumo productivo.

TD-RAG-001/002 disponen de cierre técnico local, con aceptación del producto y corte/migración reales pendientes. TD-OPS-002 conserva importe/periodo y coordinación global antes de habilitar IA productiva compartida. TD-OPS-001 conserva programación/alertas y autorización antes de purga real. Los avisos de dependencias TD-DEP-001/002 requieren revisión de candidata. Después siguen SHA final/CI remoto, inventario V1/VPS, backup/restauración, ensayo y sustitución controlada.

Referencias locales: 0364cbf (presupuesto Windows), 8fdc002 (frases/contexto), e5ff083 (protocolo cualificado y replay). El código y el arnés se acreditan sobre e5ff083; el cierre documental posterior conserva esas fuentes sin cambios.

Todo permanece en commits locales. main continúa en f081f4c; no se han publicado estos commits, fusionado código, modificado V1 ni desplegado en IONOS.
