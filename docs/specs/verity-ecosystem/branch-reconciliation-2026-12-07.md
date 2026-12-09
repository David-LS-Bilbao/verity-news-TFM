# Conciliación local de ramas antes de la candidata V2

Fecha: 7 de diciembre de 2026. Base: `integration/verity-ecosystem` en `ebb0e33`, sin cambios de trabajo al iniciar la revisión. Referencias de `origin` actualizadas; GitHub mostraba diez ramas y ninguna pull request abierta. Esta revisión es documental y local: no fusiona, cambia de rama, etiqueta, publica ni despliega.

## Comparación

`main` está en `f081f4c` e integración en `ebb0e33`. Comparten ancestro `bc9c416`; `main` tiene **1** commit exclusivo e integración **110**. Una diferencia de historial no equivale por sí sola a una función ausente.

| Referencia y commit exclusivo | Evidencia frente a integración | Decisión |
| --- | --- | --- |
| `main`: `f081f4c`, README de AI Observer | `README_AI_OBSERVER.md` tiene exactamente el mismo blob Git en ambas puntas (`735f322`). El texto conceptual es anterior al panel V2 y enumera algunas funciones ya implementadas como futuras. | No incorporar el commit ni fusionar `main` ahora. Añadir nota de vigencia al README de integración y usar la especificación y pruebas V2 como estado actual. La divergencia histórica se resolverá al preparar el merge final. |
| `feat/media-bias-atlas-bootstrap`: `471112b`, runbook de otro equipo | `docs/RUNBOOK_OTRO_EQUIPO_AGENTE.md` tiene el mismo blob (`981f630`) en integración. Sus puertos, rama y pasos de migración/seed son históricos. El MBA lector de V2 ya está integrado por código posterior. | No incorporar el commit. Marcar el runbook histórico y dirigir al plan y las reglas actuales. |
| `release/v1.0.0`: `feb16ba`, ruta raíz de salud para Render | El parche tiene el mismo `git patch-id --stable` (`3e96b0b`) que `7ea06fb` en integración. Las rutas `/`, `/health` y `/health/readiness` ya existen en el backend V2. | No repetir el parche ni fusionar la rama de release. `d1cbe48` es un merge histórico amplio de V1, no un lote pendiente de V2. Tampoco se presume que la rama describa exactamente lo instalado en IONOS. |
| `feat/clawbot-secure-ops`: `56e3315`, Clawbot/n8n | Añade un stack de staging distinto, Dockerfile, contratos de webhook y documentación Clawbot. No es ancestro de integración; el paquete V2 actual usa `deploy/v2/compose.staging.yml` y no incluye Clawbot. | Mantenerlo separado. Su incorporación requeriría una decisión de producto, análisis de seguridad y pruebas propias; no es requisito para cerrar la candidata Verity/MBA/Observer. No reutilizar su Compose como paquete V2. |

`feat/ai-observability-audit`, `feat/moderate-mode-leaning-comments`, `feat/premium-deep-analysis`, `feat/verity-ecosystem-launchers` y `fix-ai-observability-admin-ui-local-access` son ancestros de integración: no tienen commits exclusivos que trasladar. `release/v1.0.0` mantiene además el commit de `main` y el merge histórico mencionado; ninguno justifica una fusión indiscriminada.

## Resultado y siguiente trabajo local

No se identifica código funcional pendiente de copiar desde esas ramas para el alcance aprobado de V2. Se conservan las ramas remotas y `main` sin cambios. Las notas de vigencia evitan usar documentación anterior como procedimiento actual. El siguiente paso local es revisar el SHA candidato: matriz de aceptación, privacidad/configuración, deuda residual, artefactos y pruebas afectadas. Esta conciliación no cierra por sí sola las puertas editoriales, RAG, retención, presupuesto ni aceptación de la candidata descritas en [V2-05](hito5-release-readiness.md).
