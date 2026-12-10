# Preparación A del dashboard administrativo

Fecha: 10 de diciembre de 2026. Estado: **cerrada en su alcance documental y de base**. B-F y ADM01-ADM18 funcionales siguen pendientes. No se implementaron rutas, pantallas, entidades, claims o APIs del dashboard en esta preparación.

## Base y rama

| Dato | Valor |
| --- | --- |
| Rama origen | `v2/local-validation` |
| HEAD antes de consolidar | `71d41aa3361b68df1e4c5df48fb72b3ec50d4a35` |
| Base consolidada | `6487805b41094e1ccaa07a94ffcb06eef9aff056` |
| Rama de feature creada | `feature/v2-admin-dashboard` |
| Retorno previsto | `v2/local-validation`, pendientes de fase 2 y después fases 3-10 |
| Publicación | Preparación local; no push, PR, merge, etiqueta o despliegue en esta tarea |

## Commits de la base

| Commit | Contenido |
| --- | --- |
| `998e9e5` | Lockfile raíz: nombre y metadatos peer, sin cambios de versiones/integridades. |
| `5cb74eb` | RSS, categorías, imagen, frescura/lectura y conservación de contenido/paywall. |
| `7e0768d` | Perfil local persistente, backups verificados, cuota/preview y exclusión de copia completa. |
| `ed323b8` | Firebase explícito, login/verificación/recuperación y helpers de prueba compatibles. |
| `6487805` | Documentación, evidencias y límites de la base local. |

La [revisión de base](../v2-local-validation/base-consolidation-2026-12-10.md) detalla dos correcciones, la recuperación segura de locks propios de UAT y las comprobaciones: backend completo 1.907 pruebas antes del último ajuste y 44 del repositorio después; frontend 544; harness 773; tipos de tres módulos; integración PostgreSQL 145 correctas/2 omitidas con cleanup; adaptación posterior de helpers 12+32 pruebas. No se atribuyen gates no ejecutados, E2E nuevo o resultados históricos a otro SHA.

## Expediente preparado

[README](README.md), [propuesta aprobada](proposal.md), [spec](spec.md), [plan](plan.md), [permisos](permissions.md), [contratos](contracts.md), [aceptación](acceptance.md), [AGENTS](AGENTS.md) y [ADR-006](../../adrs/ADR-006-administrative-capabilities.md). Se actualizan los índices/instrucciones y el itinerario para registrar ADM como trabajo transversal, sin renumerar o cerrar las fases existentes.

Revisión documental: fuentes y límites contrastados, enlaces relativos resueltos, marcador de base sustituido, distinción diseño/implementación visible, diff revisado y secretos fuera del expediente. No se escribieron tests que solo repitan Markdown. El commit que incorpora este cierre identifica el SHA documental final mediante Git; no se introduce su propio hash circular en este archivo.

## Próximo paquete B

Concretar el primer lote de lecturas: DTOs y fuentes de `/api/admin/overview`, autorización reutilizada, estados de disponibilidad/procedencia y estructura `/admin`. Reutilizar Observer. No adelantar escrituras, nuevas concesiones, migraciones o acciones locales por preparar los contratos. Las métricas sin instrumentación deben quedar declaradas no disponibles.

Antes de cada lote se fijan archivos/dueño, contrato, entorno/destinos, pruebas, límites y condición de parada. Conservar bases persistentes, favoritos y cuentas; no usar la identidad de David como fixture. `owner` y `adminCapabilities` siguen sin configuración real. Ledger único de 4 EUR intacto y IA apagada.

## Límites residuales de la base

TD-OPS-003 registra ACL de destinos alternativos: el D: actual está preparado; otra ruta exige preparación/verificación explícitas antes de usarla. Se conserva el resto de deuda/cobertura en el expediente V2. La preparación no certifica el producto para producción ni modifica V1/VPS/main.
