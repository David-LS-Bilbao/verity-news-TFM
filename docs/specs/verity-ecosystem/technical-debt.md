# Deuda técnica y bloqueos de entrega

Registro vigente: 2026-11-13. El usuario autoriza aplazar el bloqueo de RAG y avanzar con MBA. No autoriza publicar RAG sin resolver sus bloqueos ni consumir presupuesto nuevo.

| ID | Estado / prioridad | Bloquea | Responsable / objetivo |
| --- | --- | --- | --- |
| TD-RAG-001 | Abierta, P1 | Validación y activación del nuevo RAG con evidencia. | Desarrollo Verity, sin asignación individual; antes de publicar ese RAG. |
| TD-RAG-002 | Abierta, P1 | Declarar búsqueda/RAG listos para producción. | Desarrollo Verity, sin asignación individual; antes de la entrega final de RAG. |
| TD-OPS-001 | Abierta, P1 | Certificar o activar retención efectiva de observabilidad. | Desarrollo/operación; antes de su activación productiva. |
| TD-OPS-002 | Abierta, P1 | Habilitar IA compartida de pago con techo monetario global. | Desarrollo/operación y presupuesto de David; antes de habilitar ese consumo. |

## TD-RAG-001 — contadores del proveedor

Una propuesta obtuvo HTTP 200, STOP y JSON interno analizable, pero el transporte rechazó usageMetadata. No se conservaron los contadores originales, por lo que no se identifica cuál falló ni se demuestra que la validación sea errónea. Ya se registran contadores saneados y motivo específico antes del guard. Los límites no se relajan. [Evidencia](phase3-evidence-diagnostic-results.md).

Mitigación: prototipo de evidencia sin rutas ni activación en el producto; límites y estados de abstención/indisponibilidad conservados. No seleccionar modelo, puntuar reservado o reintentar ensayos cerrados.

Cierre: evidencia saneada que identifique la incompatibilidad mediante un protocolo autorizado; corrección real sin consumo implícito; regresión de límites/formatos y evaluación real versionada de evidencia/abstención. Los tests simulados no cierran calidad. Toda llamada nueva requiere presupuesto propio.

## TD-RAG-002 — embeddings soportados y migración evaluada

El código activo conserva text-embedding-004, cuya retirada ya documenta D3. No se ha seleccionado sustituto ni cambiado el índice. El ensayo no encontró umbral que cumpliera recuperación y abstención en calibración. [Diagnóstico](phase3-readiness.md), [resultado](phase3-validation-results.md) y [migración pendiente](../../adrs/ADR-002-embedding-migration-draft.md).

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

Las cuatro deudas permanecen abiertas. El [roadmap revisado](roadmap-v2.0.md) asigna TD-RAG-001/002 a R1/R2 desde el diseño temprano y como condición de AC01/AC12 antes de candidata. TD-OPS-002 se coordina con el contrato de consumo 02E y se cierra antes de habilitar gasto IA compartido. TD-OPS-001 tiene diseño/prueba de mantenimiento O1 antes de certificar retención y preparar operación; activar una purga real es una operación aparte. Esta asignación no autoriza nuevos presupuestos ni acepta una reducción de alcance.
