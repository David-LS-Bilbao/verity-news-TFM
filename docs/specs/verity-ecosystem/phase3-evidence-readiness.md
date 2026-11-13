# Consolidación y preparación de evidencia

Fecha: 2026-11-13. Rama local: `integration/verity-ecosystem`. Continuación autorizada por el usuario tras el informe de situación. No se publica ni se modifica `main`.

## Trabajo consolidado

Se revisaron y consolidaron los cambios pendientes anteriores en tres commits separados:

| Commit | Contenido |
| --- | --- |
| `1ff435052ec600ce9ffaa166e59bcd5f8843f9c5` | Seguridad administrativa, Firebase, privacidad y protecciones del ecosistema. |
| `dc399046f623cff64e58fe28fa166d5a0641af9f` | Validación de vectores pgvector y conservación de la abstención ante contexto poco relevante. |
| `0509f5374dc66f85de66ed15597e11673f43fcf7` | Herramientas acotadas, corpus, autorizaciones y resultados de los dos ensayos D3 ya cerrados. |

Son commits locales: no equivalen a publicación en GitHub ni a despliegue. Las notas anteriores de cambios sin commit describen su momento histórico; esta consolidación las actualiza.

## Nuevo lote aislado

Se incorpora el [contrato de evidencia](evidence-contract.md), caso de uso y huella SHA-256, sin conectarlos al chat. Solo se puede responder con una cita literal tras una verificación semántica explícita ligada a la petición. Se distinguen abstención e indisponibilidad y se acotan llamadas y tiempos de espera.

Se añade preparación de contexto a partir de vectores existentes, con selección por recuperación y eliminación explícita de etiquetas de respuesta e identificadores reveladores. Se comprobó offline una consulta de calibración para cada candidato, con tres fuentes y hashes válidos. No se calculan métricas reservadas.

## Comprobaciones de este lote

Entorno: Windows, Node 24.11.0 y dependencias existentes. Comprobaciones sobre los archivos que se consolidan con este informe, posteriores al commit `0509f53`.

| Comprobación | Resultado |
| --- | --- |
| Backend, nuevas pruebas de caso de uso y SHA-256 | 74 superadas; ejecución dirigida junto a dos pruebas de salud: 76/76. |
| Backend, `node_modules/.bin/vitest.cmd run --maxWorkers=2 --reporter=dot --silent` | 789 superadas en 71 archivos. |
| Backend, `npm.cmd run typecheck` | Correcta. |
| Backend, `npm.cmd run build` | Correcta; generación local de cliente Prisma y compilación, sin migración. |
| Raíz, `npm.cmd run test:harness` | 128 superadas, incluidas cinco nuevas sobre contexto sin etiquetas. |
| Contexto con vectores guardados, ambos candidatos | Tres fuentes y hashes válidos; sin red. |

El primer intento de suite completa tuvo un timeout en la prueba existente de salud al competir con otras comprobaciones. Esa prueba pasó aisladamente y la suite completa pasó después con dos trabajadores, sin modificarla. No se certifican cobertura global, CI, E2E con Firebase real ni calidad semántica de un modelo mediante estas pruebas.

Logs locales ignorados: `tmp/evidence/harness.log` y `tmp/evidence/backend-build.log`; las salidas de tipos y pruebas unitarias del backend constan en las herramientas de esta sesión, sin archivo de log adicional. Los logs, vectores y credenciales no se incluyen en el commit.

## Estado y continuación

D3 permanece abierta: ninguna configuración del ensayo anterior superó los criterios de calibración. No hay modelo seleccionado, cambio de espacio vectorial, reindexación o conmutación del producto. El conjunto reservado permanece sin puntuar. Los otros hitos de navegación MBA, frescura/transparencia, configuración real de Firebase y entrega integrada siguen pendientes en el [plan](plan.md).

Siguiente paso: preparar un protocolo revisable para evaluar extracción y verificación semántica reales, con adaptadores, prompts, referencias y criterios versionados; acordar un presupuesto nuevo antes de ejecutar. Solo si pasa calidad se puede decidir D3 y preparar la migración paralela y el retorno. Este lote no genera consumo adicional de IA ni arranca servicios o bases de datos.
