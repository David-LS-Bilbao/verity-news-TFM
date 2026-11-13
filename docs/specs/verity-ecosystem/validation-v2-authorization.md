# Autorización del ensayo independiente D3 v2

Estado: **ejecución completada; 192/192 intentos consumidos, sin ampliación de gasto**.

Fecha: 2026-11-12. El usuario responde «Autorizar hasta 0,20 USD (recomendado)» al nuevo ensayo de 32 noticias ficticias y 64 preguntas, con separación entre calibración y validación.

- Ejecución única: `d3-validation-v2`.
- Techo: **0,20 USD**, separado del primer piloto ya cerrado.
- Máximo 192 peticiones, una a la vez, separación mínima de 2.100 ms entre inicios, sin reintentos automáticos.
- Reserva nominal máxima: 0,186912 USD a las tarifas revisadas; facturación real desconocida.
- Huella exacta aprobada: `bca55600b9c6f48807389efd5506067fe8e3bdb3c533df9904a42fb4041cf9b5`.
- Se mantienen datos, recetas, umbrales, criterios y regla de selección fijados en el [plan](phase3-validation-plan.md).
- No autoriza cambiar el modelo/índice de aplicación, migrar/reindexar producción ni ampliar intentos/gasto.

La presencia privada de `GEMINI_API_KEY` se ha comprobado sin mostrar valores. No existía ledger o selección congelada de esta ejecución al iniciarla. La aprobación no se vuelve a pedir para completar este alcance; un estado fallido o ambiguo requiere revisión antes de cualquier nueva petición.

## Cierre de ejecución

192 peticiones completadas con HTTP 200, sin reintentos; reserva conservadora 0,186912 USD, coste facturado desconocido. Calibración bloqueada para ambos candidatos, sin selección congelada ni evaluación de calidad de la partición reservada. No hay cambios del modelo/índice. Resultados en [phase3-validation-results.md](phase3-validation-results.md). Los intentos autorizados se han consumido; no se abre otra ejecución para reutilizar un supuesto remanente.
