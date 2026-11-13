# Deuda técnica y bloqueos de entrega

Registro vigente:2026-11-13. Hito3 cerrado técnicamente en local según el [expediente](hito3-closure.md). Las deudas distinguen esa evidencia de aceptación humana y activación productiva; ninguna aprobación permite repetir ensayos consumidos o reiniciar el techo acumulado4EUR.

| ID | Estado / prioridad | Bloquea | Responsable / objetivo |
| --- | --- | --- | --- |
| TD-RAG-001 | Cierre técnico local acreditado; aceptación factual/productiva pendiente | Declarar calidad poblacional o activar producto sin revisión. | Desarrollo Verity, sin asignación individual; antes de publicar ese RAG. |
| TD-RAG-002 | Cierre técnico local acreditado; migración/corte productivos pendientes, P1 de entrega | Declarar búsqueda/RAG listos para producción. | Desarrollo Verity, sin asignación individual; antes de la entrega final de RAG. |
| TD-OPS-001 | Abierta, P1 | Certificar o activar retención efectiva de observabilidad. | Desarrollo/operación; antes de su activación productiva. |
| TD-OPS-002 | Abierta, P1 | Habilitar IA compartida de pago con techo monetario global. | Desarrollo/operación y presupuesto de David; antes de habilitar ese consumo. |

## TD-RAG-001 — contadores del proveedor

Antecedente: una propuesta obtuvo HTTP200/STOP y JSON analizable, pero se rechazó usageMetadata sin conservar sus contadores. El nuevo diagnóstico autorizado identificó prompt449+candidates36+thoughts2=total487 pese a thinkingBudget0; su rechazo V2 se conserva. La V3 cuenta toda la salida facturable dentro del mismo techo, exige totales exactos y registra la desviación. Un diagnóstico nuevo y64 casos de calibración reales superan el protocolo; ambos candidatos16/16 positivos y16/16 negativas, sin reservado evaluado ni selección/activación. [Resultado vigente](phase3-evidence-v3-results.md). El fallo contable está corregido; la validación independiente y revisión factual antes de activación permanecen ligadas a D3/TD-RAG-002. [Antecedente histórico](phase3-evidence-diagnostic-results.md).

Mitigación: prototipo de evidencia sin rutas ni activación en el producto; límites y estados de abstención/indisponibilidad conservados. No seleccionar modelo, puntuar reservado o reintentar ensayos cerrados.

Cierre: evidencia saneada que identifique la incompatibilidad mediante un protocolo autorizado; corrección real sin consumo implícito; regresión de límites/formatos y evaluación real versionada de evidencia/abstención. Los tests simulados no cierran calidad. Toda llamada nueva requiere presupuesto propio.

## TD-RAG-002 — embeddings soportados y migración evaluada

La composición local utiliza001/768/L2 con índice paralelo y frases verificadas; el modo predeterminado quedaoff y no recurre al modelo retirado. La columna y adaptadores legacy se conservan aislados. El antiguo ensayo de umbral no resolvió recuperación/abstención, y se mantiene como antecedente; la evidencia vigente separa recuperación temática y verificación factual. [Diagnóstico](phase3-readiness.md), [resultado](phase3-validation-results.md) y [migración pendiente](../../adrs/ADR-002-embedding-migration-draft.md).

Mitigación: no mezclar espacios, reindexar ni declarar RAG listo para producción. La indisponibilidad debe seguir siendo explícita.

Cierre: modelo soportado elegido con evaluación y referencia revisada; espacio y recetas identificados; índice paralelo y backfill reanudable probados en datos aislados; compatibilidad, corte y retorno comprobados; activación y validación integrada autorizadas. AC01/AC12 y D3 siguen abiertos.

## Continuación acordada

Se avanza en fase 4, navegación y lectura MBA, con contratos y datos separados. Estos bloqueos se revisarán antes de certificar RAG y la entrega final; no desaparecen por cerrar MBA, compilar o pasar tests. D4 y el alcance local de Firebase real ya tienen evidencia; RAG, operación efectiva, aceptación conjunta y CI remoto conservan sus pendientes según el [roadmap v2.0](roadmap-v2.0.md). Sin fecha de calendario acordada; el hito obligatorio es anterior a publicación de RAG.

## TD-OPS-001 — cumplimiento efectivo de retención

Abierta, P1 antes de certificar la retención operativa en producción. Responsable: desarrollo/operación Verity, sin asignación individual. Los servicios disponen de plazos validados y vista previa, pero no hay job/caller de limpieza de observabilidad activo. La expiración almacenada no equivale por sí sola a borrado.

Cierre: procedimiento de mantenimiento con identidad y destino explícitos, preview, respaldo/retorno aplicable, programación y alerta de fallos; validación con datos aislados y autorización antes de activar una purga real. Los métodos de limpieza existentes no se invocan implícitamente. [ADR-005](../../adrs/ADR-005-operational-controls.md).

## TD-OPS-002 — presupuesto global de IA operativa

Abierta, P1 antes de certificar un techo monetario de operaciones IA en producción. Las cuotas de usuario y límites de peticiones/concurrencia ya existen; no garantizan un presupuesto global entre módulos, reinicios o réplicas. No se ha elegido un importe de producción ni se inventa como decisión técnica.

Cierre: importe y periodo aprobados, reserva atómica antes de proveedor, tratamiento de coste desconocido/fallos, contabilidad persistente y pruebas de concurrencia. Hasta entonces no presentar los rate limits como un límite de factura; cualquier ensayo real sigue limitado a su autorización independiente. El alcance inicial de despliegue es una instancia por backend; escalar requiere coordinación compartida. No bloquea completar vistas lectoras sin IA.

## Auditoría V2-01 — 2026-11-13

El [backlog de auditoría](v2-backlog.md) registra16 incidencias nuevas con IDs V2-AUD, evidencia y condiciones de cierre. Se mantienen separadas de TD-RAG/OPS para no duplicar las deudas existentes. La [matriz AC](v2-acceptance-matrix.md) continúa abierta; el diagnóstico no autoriza desplegar o aplazar los bloqueos identificados.

## Planificación tras la auditoría — revisión2

Las cuatro deudas mantienen sus puertas de cierre; TD-RAG-001 ya identifica y corrige la incompatibilidad y dispone de calibración real, sin equivaler a la entrega de RAG. El [roadmap revisado](roadmap-v2.0.md) asigna TD-RAG-001/002 a R1/R2 desde el diseño temprano y como condición de AC01/AC12 antes de candidata. TD-OPS-002 se coordina con el contrato de consumo 02E y se cierra antes de habilitar gasto IA compartido. TD-OPS-001 tiene diseño/prueba de mantenimiento O1 antes de certificar retención y preparar operación; activar una purga real es una operación aparte. Esta asignación no autoriza nuevos presupuestos ni acepta una reducción de alcance.

## Ejecución local autorizada posterior — 2026-11-13

David autoriza hasta4EUR **acumulados** para pruebas de esta campaña y mantener los controles de gasto previos. El [guard de pruebas](../../../tools/test-budget/README.md) reserva por petición antes de enviar, persiste fuera de los worktrees, no reinicia ni devuelve reservas inciertas. No es el presupuesto global de producción: TD-OPS-002 continúa abierta y no se inventa importe ni periodo productivo.

O1 cuenta con pruebas de preview, límites exactos y aplicación idempotente en bases nuevas de ambos módulos. Esa evidencia prepara el mantenimiento; no activa borrado real ni cierra programación/alertas de producción. R1 dispone de un diagnóstico nuevo con contadores saneados y protocolo v3 de contabilidad reconciliada, preservando los ensayos rechazados. Resultados y puertas aún pendientes se recogen en el [informe local](v2-local-validation.md). TD-RAG-002 no se cierra por validar el transporte: modelo/espacio, evaluación y migración paralela siguen siendo requisitos independientes.

## Dependencias residuales detectadas en QA-05

El [lote de seguridad](v2-dependency-security.md) elimina todos los críticos reportados por npm en los cuatro módulos. Persisten dos avisos altos condicionados, además de moderados/bajos; no se aceptan silenciosamente ni se declara QA-05 cerrado.

- TD-DEP-001: @grpc/grpc-js1.9.15 transitivo de Firestore del SDK Firebase frontend. La aplicación importa app/auth; no se observó uso de Firestore ni servidor gRPC/getAuthContext. No forzar override fuera del rango del padre ni activar nuevas capacidades Firebase afectadas sin revisar este bloqueo. Próximo cierre: versión del padre compatible y corregida o demostración de exclusión del artefacto/runtime, con regresión de autenticación.
- TD-DEP-002: Zod3.25.76 en MBA backend. No se encontraron esquemas de colecciones asociados al advisory; el cuerpo JSON conserva límite100KiB. Requiere migración revisada a Zod4 y pruebas de contrato de errores o evidencia aplicable que resuelva el aviso. La mitigación observada no es una aceptación productiva de la deuda.

Ambas son incidencias de revisión de entrega, no prueba de explotación confirmada. Los parches compatibles de esta fase y sus hashes están en la evidencia saneada; la aceptación residual corresponde a la revisión de candidata, antes de publicación.


## Actualización de R1/R2 tras la evaluación reservada de Hito3

TD-RAG-001 sigue abierta: el transporte completa19HTTP200, pero la propuesta del caso13 es rechazada después y el ensayo termina sin puntuación. No se conserva texto crudo; la causa exacta del rechazo contractual no es demostrable. Preparar diagnóstico por causas enumeradas, sin texto ni secretos, y un protocolo independiente revisado; no repetir ni puntuar parcialmente el conjunto consumido. Se conserva la referencia congelada y el bloqueo permanente de la autorización.

TD-RAG-002 tiene implementación y ensayo local de migración aditiva, namespace, frescura, concurrencia, backfill, interrupción y retorno apagado. Continúa abierta: no hay validación completa de calidad, aprobación de la receta multi-fragmento, inventario/backfill de datos reales ni corte productivo. El candidato del ensayo no es una selección productiva aceptada. La IA compartida de pago sigue cerrada sin el presupuesto operativo de TD-OPS-002; los4EUR son solo pruebas. [Informe de Hito3](hito3-local-results.md).


## Cierre técnico local de R1/R2 — Hito3

Cualificación independiente V2:calibración16/16+16/16; validación31/32positivas y32/32negativas,0sin respaldo/malformadas/indisponibles; búsquedaRecall@3/MRR@3=1. Replay SQL64vectores/96consultas sin nuevas llamadas. QA-02 crítico, rutas, composición, permisos y cadena Firebase acreditados; runtime paralelo local y retornooff probados. [Expediente](hito3-closure.md). Los ensayos anteriores permanecen rechazados/cerrados, sin repetición.

El defecto contable original está resuelto y la selección literal/contextual tiene nueva evaluación válida; no se certifica factualidad poblacional. TD-RAG-001/002 conservan revisión humana y puertas productivas antes de publicar. OPS-001/002 y dependencias residuales mantienen sus condiciones; ninguna purga ni presupuesto productivo se activa. La reserva acumulada de pruebas es0,601147EUR de4EUR, no factura.
