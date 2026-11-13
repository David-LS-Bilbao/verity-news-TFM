# ADR-005: límites y retención operativa del MVP

Fecha: 2026-11-13. Estado: configuración y previsualización adoptadas para el lote local. No autoriza activar limpiezas de datos reales, gasto de IA, publicación o despliegue.

## Límites de operación

Se conservan 10 escrituras administrativas por minuto e identidad y una operación pesada simultánea por proceso. Las variables VERITY_ADMIN_WRITES_PER_MINUTE / MBA_ADMIN_WRITES_PER_MINUTE admiten 1–1000; VERITY_ADMIN_MAX_CONCURRENT_OPERATIONS / MBA_ADMIN_MAX_CONCURRENT_OPERATIONS admiten 1–10. Los defaults siguen siendo 10 y 1. Configuraciones numéricas inválidas, también por opciones programáticas, se rechazan en lugar de desactivar las comparaciones. Un trabajo conserva su plaza hasta terminar aunque el cliente se desconecte.

Son controles por proceso, no una reserva monetaria global o cola distribuida. El alcance de operación inicial se limita a una instancia por backend; antes de aumentar réplicas habrá que usar un coordinador compartido. No se cambian cuotas de suscripción, entitlements o monetización. Los ensayos IA requieren su plan y presupuesto propios; sus permisos cerrados no se reutilizan.

## Retención de observabilidad

Se preservan los plazos existentes: 180 días para ejecuciones y 30 para debug saneado. Nuevas variables de cada backend: VERITY_AI_RUN_RETENTION_DAYS / MBA_AI_RUN_RETENTION_DAYS (1–180) y VERITY_AI_DEBUG_RETENTION_DAYS / MBA_AI_DEBUG_RETENTION_DAYS (1–30, no mayor que ejecuciones). Ausencia conserva default; una variable vacía, fraccionaria, con espacios, salto de línea o fuera de límites es error. La política se lee y congela al crear el servicio; requiere reinicio para cambios.

Los días son intervalos de 24 horas desde instantes UTC. Cambiar debug afecta expiraciones nuevas; no reescribe fechas de expiración ya almacenadas. La política no se aplica a noticias, favoritos, usuarios, perfiles MBA, backups o logs de infraestructura. La limpieza de noticias existente conserva su comportamiento independiente.

## Vista previa antes de una operación destructiva

previewRetentionPolicies(referenceDate) solo consulta recuentos: ejecuciones con createdAt estrictamente anterior al corte y payloads cuya expiración es estrictamente anterior a la referencia, excluyendo las ejecuciones que se borrarían. El método existente de aplicación comparte esos filtros. En el límite exacto no se elimina ni se vacía todavía el registro.

Se validan y copian fechas antes de acceder a DB. La vista previa devuelve referencia y corte explícitos, sin payloads. No es autorización ni garantía de que el conjunto de filas no cambie después. El servicio conserva su función de aplicación ya existente, pero no se instala un job, cron o ruta nueva que la invoque. Activar el cumplimiento efectivo sobre datos reales sigue pendiente de revisión operativa, preview y autorización aplicable.

## Estado de D5

Topología local, valores por defecto, configuración válida y vista previa quedan concretados. La aplicación automática de retención y un presupuesto monetario global de operaciones de IA siguen pendientes antes de certificarlos en producción; los rate limits no los sustituyen. Se registran en el [registro de deuda](../specs/verity-ecosystem/technical-debt.md). Ningún resultado de pruebas implica habilitar gasto o purgas reales.
