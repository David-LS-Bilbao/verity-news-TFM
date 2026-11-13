# Presupuesto acumulado de pruebas de Verity V2

Autorización vigente: `verity-v2-tests-2026-11-13-eur4`, máximo **4,00 EUR** para esta campaña de pruebas. No autoriza consumo de producción. El estado es único por usuario/proyecto y está fuera de los worktrees: `~/.codex/project-state/verity-news/test-budget-2026-11-13-eur4.json`.

El modo predeterminado y `plan` no conectan ni modifican el estado. Inicializar explícitamente una sola vez:

```powershell
node tools/test-budget/guard.cjs initialize --approved-total-eur 4.00
node tools/test-budget/guard.cjs status
```

No existe opción de ruta en CLI, reinicio, recuperación automática ni devolución. El marcador `.initialized` impide recrear un estado perdido. Corrupción, bloqueo abandonado, escritura incierta o límite insuficiente detienen la ejecución para revisión. No borrar ni editar el estado, su marcador o su bloqueo para continuar una campaña.

Cada petición debe pasar por `dispatch`: reserva persistente, marca de despacho persistente, después llamada. Los procesos compiten por el mismo bloqueo exclusivo. Una reserva incierta o una petición fallida consume íntegramente su máximo; no se deduce el coste real ni se devuelve automáticamente la diferencia. El checksum detecta corrupción accidental, no sustituye permisos del sistema ni protege contra la modificación intencionada por el propietario.

La conversión aprobada es `ceil(microsUSD * 5 / 4)` en enteros. Es conservadora frente al cambio ECB del 12-11-2026 (1 EUR = 1,1081 USD); no es una estimación de la factura. Precios Flash-Lite utilizados: 0,10 USD/M tokens de entrada y 0,40 USD/M tokens de salida, incluido thinking. Fuentes: https://ai.google.dev/gemini-api/docs/pricing y https://www.ecb.europa.eu/stats/shared/pdf/eurofxref.pdf . Los límites menores por ejecución siguen vigentes.

El argumento `stateFile` de la API existe para tests aislados; los ejecutores reales no lo exponen. La protección solo cubre llamadas encaminadas expresamente por esta API: cualquier otro ensayo de pago debe integrarla antes de ejecutarse. No cargar credenciales desde archivos privados para los tests; todos los tests incluidos utilizan respuestas simuladas.


## Sustitución atómica en Windows

Windows puede devolver EPERM/EACCES/EBUSY temporalmente al sustituir el archivo cerrado de estado. El guard conserva el bloqueo del proyecto y comprueba que los bytes del estado anterior y del candidato no han cambiado antes de cada intento de commit local. Permite como máximo cinco esperas de 25 ms; errores permanentes o archivos cambiados detienen la operación.

Esto nunca repite el callback HTTP, devuelve una reserva, cambia el nonce ni inicia otra campaña. El esquema y el techo acumulado de 4 EUR se conservan. Las pruebas específicas cubren errores transitorios/permanentes, manipulación y una única llamada al proveedor con un ledger temporal real.

La campaña actual ya está inicializada: utilizar status para consultarla y no volver a ejecutar initialize.
