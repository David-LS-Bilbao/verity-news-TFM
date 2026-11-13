# Evidencia RAG: diagnóstico y calibración V3

Fecha:2026-11-13. Ensayos de esta campaña bajo autorización acumulada4EUR. [Resumen saneado](../../../tools/embedding-eval/results/evidence-v3-calibration.summary.json). No se cambian modelo, índice, rutas del producto ni partición reservada.

El nuevo diagnóstico V2 reprodujo HTTP200/STOP y el rechazo por thoughtsTokenCount=2: prompt449+candidates36+thoughts2=total487. Se conserva como rechazado. El protocolo V3 exige contabilidad exacta y salida conjunta candidates+thoughts<=1024, sin ampliar la reserva. Registra la desviación de thinkingBudget0 en lugar de excluir esos tokens del coste. El diagnóstico V3 nuevo sí superó transporte y contrato del adapter. Fuentes/contrato y pruebas en [EVIDENCE_V3](../../../tools/embedding-eval/EVIDENCE_V3.md).

| Candidato | Positivos correctos | Negativos con abstención | No respaldadas / malformadas / indisponibles | Resultado |
| --- | --- | --- | --- | --- |
| gemini-001-768 | 16/16 | 16/16 | 0/0/0 | Elegible para revisión de calibración |
| gemini-2-768 | 16/16 | 16/16 | 0/0/0 | Elegible para revisión de calibración |

64 casos sintéticos en total y96 llamadas, sin reintentos (máximo previsto128). Diez llamadas de calibración registran desviación de razonamiento, manteniendo todos los contadores dentro del límite conjunto. La reserva acumulada incluye ambos diagnósticos:98 llamadas,150626microsEUR=0,150626EUR; saldo conservador3,849374EUR. No es una factura; no se devuelve la diferencia entre máximo reservado y uso observado.

El resultado es calibration_eligible_for_review, selected=null, validationEvaluated=false y releaseApproved=false. Las métricas usan cobertura literal de la referencia: no constituyen revisión humana de groundedness, estimación poblacional ni aprobación de entrega. No se puntúa el conjunto reservado, no se selecciona por observación posterior y no se retocan etiquetas/umbrales para lograr estos resultados.

## Puertas que siguen abiertas

TD-RAG-001 tiene incompatibilidad identificada y transporte corregido con ejecución real; permanece pendiente la revisión factual y validación independiente de la propuesta completa. TD-RAG-002 exige decidir modelo/espacio/recetas, preparar validación congelada y migración paralela con backfill reanudable, hashes y retorno probado. Los vectores históricos no adquieren procedencia por compartir dimensión. Ningún dato real fue reindexado.

La siguiente decisión revisable es la selección y congelación del candidato y su protocolo de validación, junto con la revisión de etiquetas/muestra permitida. Los permisos de los ensayos históricos permanecen cerrados; el saldo de esta campaña no autoriza por sí solo cambiar alcance del producto o usar datos reales.
