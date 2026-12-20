# Documentación de `docs/`

Este directorio está organizado por tipo de documento. Los informes de sprints y cierres históricos mantienen su fecha, SHA y alcance; no sustituyen las evidencias de la campaña actual.

## Documentación vigente de V2 local

La rama `v2/local-validation` verifica Verity News, MBA y AI Observer en local, con RSS y medios reales. Las fases 0 y 1 están cerradas. La fase 2 sigue abierta mientras se trabaja en `feature/v2-admin-dashboard`. No incluye despliegue ni cambios en la V1 del VPS.

| Documento | Uso |
| --- | --- |
| [Estado del proyecto y ramas](ESTADO_PROYECTO.md) | Revisión del 18 de diciembre, commits locales y remotos, evidencias y pendientes. |
| [README de la campaña](specs/v2-local-validation/README.md) | Punto de entrada y estado actual. |
| [Dashboard administrativo](specs/v2-admin-dashboard/README.md) | A–E implementados en local. [Resultados de E](specs/v2-admin-dashboard/package-e-results.md). [Cierre local de F](specs/v2-admin-dashboard/package-f-final.md). |
| [Plan](specs/v2-local-validation/plan.md) | Fases 0–10, orden y puertas de salida. |
| [Criterios de aceptación](specs/v2-local-validation/acceptance.md) y [protocolo](specs/v2-local-validation/test-protocol.md) | Calidad, seguridad, coste, roles y evidencia. |
| [Persistencia y mantenimiento local](specs/v2-local-validation/local-persistence.md) | Arranque, conservación de datos, copias, preview de retención y control de espacio. |
| [Avance de fase 2](specs/v2-local-validation/phase2-progress.md) y [matriz RSS](specs/v2-local-validation/phase2-feed-matrix.csv) | Resultados con noticias reales, correcciones y pendientes. |
| [Especificación del ecosistema](specs/verity-ecosystem/spec.md) y [deuda técnica](specs/verity-ecosystem/technical-debt.md) | Contratos compartidos y límites todavía abiertos. |
| [Metodología de análisis IA](architecture/METODOLOGIA_ANALISIS_IA.md) | Criterios para las futuras evaluaciones; el perfil persistente mantiene la IA apagada. |

El perfil habitual se inicia desde la raíz, en PowerShell de Windows, con `node --env-file=backend/.env.local tools/local/local.cjs start`. La aplicación y su dashboard administrativo comparten el puerto 3164. El 3166 corresponde al acceso local de pruebas. Las API de Verity y MBA usan 3160 y 3162. El cierre con `node tools/local/local.cjs stop` conserva noticias y cuentas.

Las bases persistentes `verity-v2-local` usan puertos 55434/55435 y volúmenes propios; los arneses desechables siguen en 55432/55433. No compartir destinos ni ejecutar resets de pruebas contra datos persistentes. Se han verificado migración, restauración y reinicio conservando los datos. La política prepara una retención de 30 días en **preview**, sin borrado automático y protegiendo favoritos.

Las copias en `D:\VerityNewsV2-Local\backups` conservan siete diarias y cuatro semanales verificadas mediante restauración. Se realizan mientras el lanzador permanece abierto y recuperan lo pendiente al siguiente arranque; aún falta una copia externa al PC. El presupuesto lógico conjunto es de 40 GiB: avisos al 70 %, revisión de retención al 85 % y bloqueo de ingesta al 95 %, o con menos de 5 GiB libres. No constituye una cuota física ni elimina noticias al alcanzar un umbral. Véanse los límites y comandos completos en el runbook.

## Estructura recomendada

- `docs/` (core): documentos principales (`MemoriaTFM.md`, `ESTADO_PROYECTO.md`, `CALIDAD.md`, `FEATURE_PAYWALL_JINA_JSON_REPAIR.md`, `AI_RULES.md`, etc.).
- `docs/specs/`: especificaciones, planes y evidencias por campaña.
- `docs/adrs/`: decisiones de arquitectura y sus límites.
- `docs/architecture/`: arquitectura técnica e integraciones.
- `docs/incidents/`: análisis de incidencias, correcciones y validaciones técnicas.
- `docs/runbooks/`: procedimientos operativos y guías manuales.
- `docs/audits/`: auditorías técnicas o de seguridad.
- `docs/archive/`: snapshots documentales históricos; no contiene las copias PostgreSQL privadas.
- `docs/sprints/`: entregables y resúmenes por sprint.
- `docs/refactors/`: documentos de refactorización y deuda técnica.

## Convenciones

- Usar nombres claros y consistentes con la carpeta de destino.
- Mantener enlaces relativos dentro de `docs/`.
- Evitar documentos nuevos sueltos en la raíz de `docs/` si pertenecen a una categoría existente.
- No versionar credenciales, dumps PostgreSQL ni resultados con datos sensibles.

[Firebase y usuarios reales](specs/v2-local-validation/firebase-local-auth.md) registra el login Google, la configuración local, administración personal, pruebas y límites antes de ampliar UAT.
