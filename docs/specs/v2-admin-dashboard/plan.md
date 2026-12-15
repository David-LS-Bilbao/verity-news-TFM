# Plan de ejecución ADM

Fecha: 10 de diciembre de 2026. Base `6487805b41094e1ccaa07a94ffcb06eef9aff056`; rama `feature/v2-admin-dashboard`; retorno `v2/local-validation`. La propuesta está aprobada. A/B están cerradas técnicamente y C tiene implementación/evidencia de API, DB y staging; la activación personal de propiedad se completó el 14 de diciembre tras autorización explícita; D implementado en local el 15 de diciembre. [E implementado en local](package-e-results.md). TOTP real, F y cierre global siguen pendientes. Véase [package-c-results.md](package-c-results.md). Véase [package-b-results.md](package-b-results.md).

## Paquetes

| Paquete | Trabajo | Puerta y evidencia |
| --- | --- | --- |
| A. Base y especificación | Revisar avances, corregir bloqueantes, consolidar commits por alcance, fijar SHA, crear rama/expediente. | Estado Git, base heredada, diff sin secretos, fuentes/enlaces revisados y comprobaciones ejecutadas registradas. |
| B. Lecturas y navegación | Implementado: `/admin`, nueve secciones, consultas por dominio, Observer reutilizado y adaptador de snapshots. | Evidencia técnica en [package-b-results.md](package-b-results.md); aceptación visual de David y pruebas ampliadas de F separadas. |
| C. Auditoría y acceso | Implementado: D2/capacidades, bitácora durable, consulta UID, planes/concesiones, bloqueo/reactivación/revocación y administración protegida. | Evidencia técnica en [package-c-results.md](package-c-results.md); primer propietario real activado con aprobación explícita y auditoría; TOTP cloud y recuperación de incertidumbre conservan sus puertas. |
| D. Fuentes y MBA | Implementado en local según [contrato D](package-d-contract.md). Catálogo efectivo, historial por ejecución y fuente, medios y sincronización de MBA. | ADM11 y ADM12 con [evidencia y límites](package-d-results.md). |
| E. Políticas y operación | Cuotas versionadas, pausa, vista previa y copia comprobada en el perfil persistente. Véase [evidencia y límites](package-e-results.md). | ADM13-ADM15: sin ampliar dinero, sin purga, copias concurrentes exclusivas, política aplicada y fallos seguros. |
| F. Cierre y reintegración | Regresión, integración desechable, seguridad/concurrencia, dispositivos, UAT David, docs y revisión diff/SHA. | ADM16-ADM18 y matriz completa; cero P0/P1. Reintegración revisable y regreso fase 2; sin despliegue. |

Orden A→B→C. D puede preparar contratos/instrumentación tras fijar autorizaciones; escrituras requieren C. E depende de auditoría/permisos y adaptador seguro. F exige los paquetes completos y candidata congelada. No fusionar por una suite parcial.

## Lotes concretos

Antes de cada lote: archivos/dueño, contrato, datos/destino, casos positivos/negativos, límites, parada y evidencia. Agentes solo en ámbitos independientes con archivos exclusivos y recursos coordinados. Un worktree no aísla puertos, bases, locks/builds.

B empieza por DTO/fuentes, layout y lecturas sin nuevas escrituras. No simular listo con fixtures. Si falta instrumentación, mostrar no disponible y registrarla para D/E. No consultar `.env` o devolver claves para llenar tarjetas.

C mantiene cerrada gestión de roles hasta demostrar coordinador/último propietario. La concesión inicial owner a David es una operación separada, explícita y posterior a implementar guardas; nunca seed o prueba de la suite. No hay transacción atómica Firebase/PostgreSQL.

## Pruebas

Consultar [AGENTS raíz](../../../AGENTS.md), [calidad](../../CALIDAD.md), [aceptación](acceptance.md) y [protocolo V2](../v2-local-validation/test-protocol.md). Referencias a ejecutar cuando el paquete lo requiera y los recursos estén aislados; no son resultados obtenidos:

| Ámbito | Comprobación prevista |
| --- | --- |
| Docs | Revisar fuentes/contratos, enlaces, estado Git y git diff --check; sin tests espejo de Markdown. |
| Unitarias/tipos | `node tools/ci/checks.cjs run verity-backend unit`, equivalente types/frontend/MBA enumerado en plan CI; entorno inerte sin DB/proveedores reales. |
| Integración DB | `node tools/ci/integration.cjs run verity` o `run mba`, solo bases nuevas propias en 55432/55433; nunca persistentes en 55434/55435. |
| Firebase real | Protocolo específico staging con identidades efímeras propias; no bloquear/revocar a David para probar bajas. Dobles no acreditan cloud. |
| Navegador | Build/proceso aislados sin compartir .next activo; matriz rol/UI/API/móvil, registrando emulación. |
| Cierre | Gates aplicables antes de reintegrar según calidad; mantener coverage/lint y no declarar gate no ejecutado. |

Tests de coste con dobles/ledger temporal. Llamadas reales permanecen bloqueadas hasta lote específico dentro del techo acumulado. Implementar dashboard no necesita IA.

## Datos protegidos

Perfil `verity-v2-local`, bases dedicadas en 55434/55435 y corpus/favoritos conservados. Sin seeds/resets/purga/restauración sobre activo. Copias fuera Git/OneDrive según [runbook](../v2-local-validation/local-persistence.md). Staging compartido por ambos backends; V1/VPS fuera de tests.

## Cierre y retorno

Registrar por paquete SHA, entorno, comando, resultado, limitación y repetición afectada. Aceptación humana aparte. P2 requiere mitigación/revisión explícita; ninguna P0/P1 para F.

Cierre: diff revisado, docs/estado/matriz actualizados, controles operativos preservados, reintegración a `v2/local-validation`, comprobar resultado y retomar fase 2. Seguir fases 3-10 originales. Dashboard no cierra calidad editorial, RAG o presupuesto. No desplegar ni sustituir V1.


## Cierre de preparación A

La base, rama, expediente y evidencia de revisión están registrados en [preparation.md](preparation.md). A queda cerrada en ese alcance; el avance posterior de B, C y D se recoge en sus informes y en la matriz. Extensión de permisos: [ADR-006](../../adrs/ADR-006-administrative-capabilities.md), diseño sin cambio de claims reales.
