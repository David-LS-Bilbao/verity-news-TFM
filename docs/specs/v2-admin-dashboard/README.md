# Dashboard administrativo de Verity V2

Estado: preparación documental de la propuesta aprobada por David el 10 de diciembre de 2026. **No implementado**: rutas, claims adicionales, entidades y pruebas son contratos objetivo. La tarea actual comprende consolidar la base, crear la rama y preparar el expediente; no implementa funciones ni cambia cuentas.

- Rama de feature: `feature/v2-admin-dashboard`.
- Rama de regreso: `v2/local-validation`.
- Base consolidada: `6487805b41094e1ccaa07a94ffcb06eef9aff056`.
- Antecedente aprobado: [proposal.md](proposal.md); sus recuentos y SHA describen el diagnóstico anterior a la consolidación.
- Entorno: aplicación local, Firebase staging `verity-news-staging-768c7`, IA apagada y bases persistentes V2 dedicadas. Sin cambios en V1, main o VPS.

## Objetivo

Unificar en `/admin` resumen, usuarios/accesos, planes/cuotas, noticias/RSS, MBA, AI Observer, sistema/datos, seguridad/auditoría y configuración. Reutilizar Observer, mantener backends y bases separados y Firebase como autoridad del rol. Lecturas fiables primero; después escrituras pequeñas auditadas con resultado real.

## Documentos

| Documento | Uso |
| --- | --- |
| [spec.md](spec.md) | Alcance, datos, límites e invariantes. |
| [permissions.md](permissions.md) | Extensión objetivo de D2, propietario y permisos por operación. |
| [contracts.md](contracts.md) | API propuesta, métricas y trabajos. |
| [plan.md](plan.md) | Paquetes A-F, dependencias y evidencias. |
| [acceptance.md](acceptance.md) | Criterios ADM y pruebas positivas/negativas. |
| [AGENTS.md](AGENTS.md) | Reglas específicas para agentes. |

Leer también [AGENTS raíz](../../../AGENTS.md), la [campaña V2](../v2-local-validation/README.md), [persistencia](../v2-local-validation/local-persistence.md), [Firebase](../v2-local-validation/firebase-local-auth.md), [D2](../../adrs/ADR-001-firebase-administrative-identity.md) y [deuda técnica](../verity-ecosystem/technical-debt.md).

## Estado y primera tarea

A está cerrada en su alcance documental y de base, con evidencia en [preparation.md](preparation.md). B-F están pendientes. La primera tarea funcional será B: lecturas y navegación sin mutaciones ni IA.

`owner: true` y capacidades delegadas aún no están configurados por esta especificación. La cuenta personal de David conserva su rol actual; no se promueve ni revoca desde pruebas automáticas.

## Límites

- Máximo IA único acumulado de 4 EUR para todo Verity, incluida V2. Sin reiniciar/copiar registro, ampliar techo o borrar reservas.
- Corpus y favoritos conservados. Retención en preview; sin purga automática ni restore sobre activo.
- Sin SQL/shell arbitrario, socket Docker web, edición de `.env`, claves en navegador o exposición del portal 3166/accesos de prueba.
- Modelos/prompts solo consulta inicialmente. Metadatos no acreditan cambio del runtime.
- Lecturas no generan RSS, IA, indexación, correos o mantenimiento.

## Retorno al itinerario

Feature transversal ADM, sin renumerar fases 0-10. Tras F y aceptación de David, reintegrar con revisión a `v2/local-validation`, retomar pendientes de fase 2 y continuar MBA, uso por roles, modelos/prompts, RAG, Observer, seguridad, dispositivos y candidata local. Despliegue fuera de alcance.


## Cierre de preparación A

La base, rama, expediente y evidencia de revisión están registrados en [preparation.md](preparation.md). A queda cerrada en ese alcance; B-F y criterios funcionales siguen pendientes. Extensión de permisos: [ADR-006](../../adrs/ADR-006-administrative-capabilities.md), diseño sin cambio de claims reales.
