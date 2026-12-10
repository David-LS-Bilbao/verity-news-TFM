# Revisión y consolidación de la base V2 — 10 de diciembre de 2026

Autorización: David aprobó la propuesta administrativa y pidió revisar/consolidar los avances, crear `feature/v2-admin-dashboard` y preparar su expediente antes de implementar. Base de entrada: `v2/local-validation`, `71d41aa3361b68df1e4c5df48fb72b3ec50d4a35`, con 108 archivos previos modificados/nuevos más la propuesta. El SHA final consolidado se registra en el README de la feature al crear su rama.

## Revisión y agrupación

Se revisaron los cambios, nuevos archivos, migración de pertenencias y contratos de RSS, lectura inmediata, imágenes, categorías, paginación, perfil persistente y Firebase. La revisión de seguridad adicional fue de solo lectura y sus correcciones se integraron centralmente. Se preservó el trabajo anterior; no se usó reset, clean o stash.

El lockfile raíz solo cambia nombre y marcas peer: se comprobó programáticamente que no cambian versiones, integridades ni el árbol al excluir esos metadatos. Se conserva en commit separado. RSS y persistencia se separan manteniendo sus dependencias; Firebase y documentación tienen sus propios commits. Los archivos se seleccionan desde un inventario explícito con hashes, sin `git add .`, credenciales o artefactos privados.

## Hallazgos corregidos

1. El update de `saveMany` podía borrar cuerpo/descripcion y reiniciar paywall al recibir RSS de metadatos. Ahora las ingestas no sobreescriben cuerpo extraído, estado/motivo/bloqueo de acceso ni indicador favorito; una descripción nula tampoco borra la previa. Se actualizan metadatos lectores y pertenencias. `save()` explícito sigue pudiendo persistir el resultado de extracción/análisis.
2. La exclusión de backup terminaba tras el dump. Se añadió `backup-operation.lock` con PID/nonce hasta terminar restauración de verificación, rotación y publicación del resultado. El mantenimiento que bloquea lecturas sigue siendo breve. Las operaciones simultáneas y locks ajenos/abandonados fallan de forma segura; no se retiran automáticamente locks desconocidos.
3. La primera ejecución del harness detectó dos locks de integración abandonados por la antigua UAT: su migración había detenido el supervisor deliberadamente para preservar identidades. Se verificaron estado, marker, PID ausente, prueba de migración, timestamps, ausencia de consumidores, puertos libres y directorios vacíos sin enlaces. Se retiraron únicamente esos dos directorios propios, sin recursión. El harness posterior y la integración pasaron; no se eludió su exclusión.

No se observó exposición del destino actual de copias. Se registra TD-OPS-003: automatizar/verificar ACL NTFS en destinos alternativos antes de admitir otra ruta. El dashboard no aceptará destinos arbitrarios.

## Pruebas ejecutadas

| Comprobación | Resultado y alcance |
| --- | --- |
| `node tools/ci/checks.cjs run verity-backend unit` | 113 archivos / 1.907 pruebas correctas sobre la base previa a la corrección final de preservación. |
| Regresión posterior del repositorio | 44 pruebas correctas, incluidas las dos añadidas; usa dobles de DB. No se presenta como una repetición de toda la suite tras la corrección. |
| `node tools/ci/checks.cjs run verity-frontend unit` | 61 archivos / 544 pruebas correctas, sin proveedores reales. |
| Types Verity backend/frontend y MBA backend | Correctos. Backend repetido tras añadir la regresión de integración. |
| `node tools/ci/checks.cjs run root unit` | 773/773 correctas en repetición tras recuperar los locks propios. Incluye cuatro regresiones de exclusión de copia. |
| `node tools/ci/integration.cjs run verity` | 145 correctas / 2 omitidas; PostgreSQL real desechable en 55432, migraciones y build, smoke de retención/restore; cleanup completado. Incluye RSS metadata preservation sobre datos propios. |
| Diff y contenido candidato | Inventario explícito, revisión de claves/archivos privados y comprobación de espacios con `core.whitespace=cr-at-eol` para los archivos Windows. |

La primera invocación de integración se rechazó antes de usar DB por el mismo lock y no se contabiliza como aprobada. Los omitidos no equivalen a pruebas pasadas. Los logs de esta sesión están en `tmp/consolidation/`, ignorados por Git. Los resultados Firebase/browser del trabajo anterior conservan fecha/SHA/alcance propios; no se han vuelto a mutar cuentas reales ni a llamar a modelos en esta consolidación.

## Compatibilidad del protocolo visual

Se adaptaron los helpers permanentes de Firebase y de la cadena integrada a la pantalla de verificación de sus cuentas sintéticas no verificadas y al nuevo mensaje genérico de credenciales. El protocolo Firebase se identifica como v2; no se marcan correos como verificados ni se envían mensajes. Tras esa adaptación pasaron 12 pruebas del protocolo Firebase y 32 del harness integrado, además de sintaxis. No se repitió el recorrido cloud/build completo porque compartiría la compilación activa; el recorrido real del trabajo anterior conserva su alcance.

## Límites y conservación

Las bases persistentes 55434/55435, el corpus, los favoritos y las identidades existentes no se migraron, purgaron ni recrearon. La app habitual sigue levantada; no se ha hecho otro build frontend que comparta su `.next`. El build ejecutado por integración es solo backend. No se acredita un nuevo gate de coverage, auditoría npm, E2E completo, rendimiento o build frontend final por estas pruebas. La nueva feature repetirá los controles afectados en sus paquetes y los gates finales antes de integrar.

Fase 2 sigue abierta. Permanecen la continuidad OFFSET durante ingestas concurrentes, cobertura ampliada de fuentes/imágenes, deuda editorial/RAG/operación y los demás criterios del itinerario. Sin IA nueva, ampliación de presupuesto, acceso VPS, cambios en main o despliegue. Esta consolidación prepara una base de desarrollo, no una release.
