# Resultado del diagnóstico de evidencia v1

Fecha: 2026-11-13. Estado: una propuesta ejecutada, sin reintentos. Se localiza el rechazo en la validación de uso de tokens; no se identifica el contador concreto ni se evalúa calidad.

## Autorización y evidencia

El usuario autorizó «Autorizar hasta 0,002 USD» para una sola propuesta sin verificación ni repetición del ensayo. Se ejecutó sobre `5fff023` tras comprobar la huella `9a742f7cfda5a277bb7dd3633f9b0bfe05d4a77792ef3ce0cbdcc458d760f37c` y la ausencia de una ejecución previa. La clave se suministró privadamente al proceso y se restauró su entorno después.

| Concepto | Resultado |
| --- | --- |
| Llamadas de generación | 1, sin reintentos. |
| HTTP | 200. |
| Candidatos / partes | Un candidato y una parte con únicamente el campo `text`. |
| Finalización | `STOP`. |
| JSON del texto del modelo | Se pudo analizar antes de comprobar el consumo. |
| Rechazo local | `unexpected_token_usage`. |
| Verificaciones | 0. |
| Reserva | **0,001229 USD**. |
| Facturación real / tokens concretos | Desconocidos. |
| Calidad / selección / reservado | No evaluados; sin selección ni cambios del producto. |

El [resumen saneado](../../../tools/embedding-eval/results/evidence-diagnostic-v1.summary.json) conserva las huellas SHA-256 de los registros originales. El ledger y resultado permanecen intactos en `tmp/phase3/evidence-diagnostic-v1/`, fuera de Git. La ejecución es única y su permiso queda cerrado; el margen nominal no autoriza más llamadas. No se solicita ni se ejecuta una repetición en este lote.

## Qué demuestra y qué no

Esta llamada sí confirma respuesta de generación HTTP 200 y JSON interno analizable. El transporte la rechazó exclusivamente al comprobar las condiciones locales de `usageMetadata`. La [documentación oficial](https://ai.google.dev/api/generate-content) distingue contadores de entrada, candidatos y thinking: son datos distintos del contenido de la propuesta.

El código aplicado exigía entrada entera no negativa de hasta 8192, salida entera no negativa de hasta 1024 y thinking ausente, nulo o cero. El diagnóstico no conservó esos valores cuando falló: no sabemos cuál faltó, tenía un tipo inesperado, superó el límite o indicó thinking. La presencia de `usageMetadata` no resuelve esta incertidumbre. No hay evidencia para concluir que el guard sea incorrecto o relajar límites. Tampoco se puede atribuir retrospectivamente esta misma causa al primer ensayo, cuyo registro era genérico.

El adaptador no llegó a validar el contrato de la propuesta. Un HTTP 200 y un JSON analizable no acreditan contenido correcto, evidencia suficiente, abstención o calidad semántica.

## Corrección local posterior

Persistía una carencia de diagnóstico: los contadores solo se guardaban tras aceptarlos. Se corrige el registro para guardar antes del guard únicamente presencia/tipo y enteros seguros no negativos de una lista cerrada de seis contadores. Valores de texto, objetos, propiedades accesoras y nombres desconocidos no se conservan; de estos últimos solo se guarda el número. Nunca se guardan respuestas completas, claves o firmas.

Se añade un motivo específico: metadatos ausentes/inválidos, contador de entrada/salida inválido, exceso de entrada/salida, thinking inválido o thinking inesperado. El informe de futuros diagnósticos incluye este detalle. Se mantienen las restricciones del guard y las reservas; no se permite continuar cuando falla. No se rellenan retrospectivamente los valores desconocidos del resultado original.

Pruebas: **184 del harness superadas**, incluidas las regresiones de contadores ausentes, nulos, strings, negativos, fraccionarios, fuera del rango seguro, sobre límites y thinking inesperado, y exclusión de datos sensibles. Las 28 del transporte forman parte de ese total. Todas las comprobaciones posteriores al diagnóstico usan respuestas simuladas. No se vuelven a ejecutar suites de aplicación o DB porque no cambia el producto; sus resultados previos mantienen su alcance histórico.

## Estado y continuación

D3 continúa abierta. `main`, el chat, el modelo e índice activos y el conjunto reservado permanecen sin cambios; sin servicios nuevos, publicación, merge o despliegue. Los planes históricos conservan sus huellas de autorización, aunque el código posterior cambie.

El siguiente paso técnico será observar los contadores saneados en una comprobación de generación acotada o en evidencia que facilite el proveedor para esta petición. Cualquier llamada nueva necesita un plan y autorización propios. Solo tras entender y corregir la incompatibilidad se debe proponer otra evaluación de calidad. Este resultado no se presenta como una corrección funcional del proveedor ni como una selección de modelo.
