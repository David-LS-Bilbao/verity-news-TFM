# Dashboard administrativo de Verity V2

Estado al 20 de diciembre de 2026: A/B cerrados técnicamente y C implementado, migrado y probado en local y con identidades efímeras de Firebase staging. D y E implementados en local. [F cerrado para la validación local](package-f-final.md). El primer propietario personal se activó tras autorización separada de David, con auditoría y lectura de confirmación el 14 de diciembre de 2026. La delegación amplia exige TOTP verificado y permanece bloqueada mientras falte. Evidencia: [B](package-b-results.md), [C](package-c-results.md), [D](package-d-results.md) y [E](package-e-results.md).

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
| [permissions.md](permissions.md) | Extensión de D2, propietario y permisos vigentes por operación. |
| [contracts.md](contracts.md) | Diseño inicial y referencias a los contratos implementados de B a E. |
| [plan.md](plan.md) | Paquetes A-F, dependencias y evidencias. |
| [acceptance.md](acceptance.md) | Criterios ADM y pruebas positivas/negativas. |
| [package-b-contract.md](package-b-contract.md) | Contrato ejecutado del lote de consultas. |
| [package-b-results.md](package-b-results.md) | Resultados técnicos, entorno y limitaciones de B. |
| [package-c-contract.md](package-c-contract.md) | Contrato ejecutado de políticas, auditoría y mutaciones. |
| [package-c-results.md](package-c-results.md) | Pruebas, migración conservadora y límites de C. |
| [package-c-focus-fix.md](package-c-focus-fix.md) | Corrección UAT de pérdida de detalle/formulario al recuperar foco y regresiones. |
| [package-c-owner-self-access.md](package-c-owner-self-access.md) | Plan/concesiones propios del propietario, con autoridad protegida y auditoría. |
| [package-c-origin-fix.md](package-c-origin-fix.md) | Corrección de falsa denegación de origen y guardado real de extremo a extremo. |
| [package-d-contract.md](package-d-contract.md) | Uso de los catálogos, rutas, permisos, límites e historial. |
| [package-d-results.md](package-d-results.md) | Pruebas y límites de Verity RSS y MBA. |
| [package-d-feed-checks.csv](package-d-feed-checks.csv) | Resultado por referencia RSS, con 61 completadas y 22 incidencias. |
| [package-e-results.md](package-e-results.md) | Cuotas, pausa, copias, vista previa, auditoría y pruebas pendientes. |
| [Primera validación de F](package-f-results.md) | Regresión, integración, navegadores y conformidad visual de David. |
| [Candidata local de F](package-f-candidate.md) | Historial, privacidad, pruebas repetidas y condiciones de reintegración. |
| [Cierre de F](package-f-final.md) | Sesiones reales, seguridad y retorno a la fase 2 local. |
| [Auditoría de privacidad y seguridad](package-f-privacy-audit.md) | F-01 a F-03 corregidas y verificadas en local. Falta validar la candidata final. |
| [Estado del proyecto](../../ESTADO_PROYECTO.md) | Comparación de ramas locales y remotas al cierre del trabajo de E. |
| [AGENTS.md](AGENTS.md) | Reglas específicas para agentes. |

Leer también [AGENTS raíz](../../../AGENTS.md), la [campaña V2](../v2-local-validation/README.md), [persistencia](../v2-local-validation/local-persistence.md), [Firebase](../v2-local-validation/firebase-local-auth.md), [D2](../../adrs/ADR-001-firebase-administrative-identity.md) y [deuda técnica](../verity-ecosystem/technical-debt.md).

## Estado y siguiente tarea

A está cerrada en su alcance documental y de base, con evidencia en [preparation.md](preparation.md). B incorpora las nueve secciones en `/admin`, resumen Verity/MBA, cuentas paginadas, políticas mensuales, catálogo RSS, configuración y snapshots locales; reutiliza Observer. Los datos no medidos se indican explícitamente. C añade versiones/motivo/confirmación, concesiones temporales, bloqueo/reactivación, revocación y auditoría durable. David confirmó el guardado en C. D añade gestión del catálogo efectivo, medios MBA y sincronización individual auditada. E incorpora cuotas mensuales versionadas, pausa de IA y mantenimiento local auditado. En F se completó la integración pendiente con PostgreSQL y la primera revisión del panel en tres motores de navegador. David dio su conformidad al recorrido visual y funcional del panel local el 18 de diciembre. El [cierre local de F](package-f-final.md) documenta las comprobaciones de sesión y los límites pendientes.

`owner` y `adminCapabilities` están implementados por política. La propiedad personal fue asignada por el procedimiento privilegiado autorizado; publicar código no concede autoridad. `tools/firebase/local-owner.cjs` prepara un procedimiento privilegiado de primer propietario, con plan inerte e inspección de solo lectura. El grant requiere aprobación explícita, perfil local activo, cuenta habilitada/verificada y ausencia de otro propietario. No se crean cuentas ni se modifica el plan.

## Límites

- Máximo IA único acumulado de 4 EUR para todo Verity, incluida V2. Sin reiniciar/copiar registro, ampliar techo o borrar reservas.
- Corpus y favoritos conservados. Retención en preview; sin purga automática ni restore sobre activo.
- Sin SQL/shell arbitrario, socket Docker web, edición de `.env`, claves en navegador o exposición del portal 3166/accesos de prueba.
- Modelos/prompts solo consulta inicialmente. Metadatos no acreditan cambio del runtime.
- Lecturas no generan RSS, IA, indexación, correos o mantenimiento.

## Retorno al itinerario

La rama local `v2/local-validation` incorpora el dashboard. Se retoma la fase 2 con el catálogo RSS. Las fases 3 a 10 conservan su numeración y alcance. El despliegue queda fuera de esta campaña.


## Cierre de preparación A

La base, rama, expediente y evidencia de revisión están registrados en [preparation.md](preparation.md). A queda cerrada en ese alcance; los resultados de B a E se recogen en sus informes. La [extensión de permisos](../../adrs/ADR-006-administrative-capabilities.md) se diseñó en A. La activación real de propiedad se documentó por separado en C.
