# Paquetes locales del presupuesto global de V2

Estos Dockerfiles son candidatos de los dos backends para el ensayo de O2. Se construyen **desde la raíz del repositorio**; sus archivos `.dockerignore` restringen el contexto a código, manifiestos, Prisma y los dos archivos del guard. Cada imagen mantiene la estructura `/workspace/` que esperan las rutas compiladas. Los contenedores no inicializan presupuesto ni ejecutan migraciones al arrancar.

El archivo `compose.budget-smoke.yml` solo comprueba que las dos imágenes leen **el mismo registro ficticio** montado en `/root/.codex/project-state/verity-news`. Requiere `VERITY_BUDGET_PROBE_DIR` apuntando a un directorio temporal que contenga `test-budget-2026-11-13-eur4.json` y `test-budget-2026-11-13-eur4.json.initialized`. No usar el directorio real de `~/.codex/project-state/verity-news` en el ensayo. Los probes no tienen red, claves ni permiso de escritura. La sintaxis se valida con `docker compose ... config --quiet`.

En este equipo, el cliente Docker está instalado, pero el motor Linux no responde; por ello no se han construido ni ejecutado las imágenes. Cuando esté disponible, primero construir ambas desde la raíz y comprobar la lectura con un registro temporal; después verificar imagen, permisos, montaje y ausencia de llamadas al proveedor. Esto no es una receta de despliegue productivo, ni autoriza copiar el registro canónico o sustituir V1.

La evidencia de procesos, reinicio, saldo agotado y traslado ficticio se ejecuta con `node --test tools/ops/budget-package.test.cjs tools/ops/lifetime-ai-budget.test.cjs`. El [contrato y las puertas de cierre](../../docs/specs/verity-ecosystem/hito5-global-ai-budget.md) describen el traslado real y la garantía de facturación pendientes.
