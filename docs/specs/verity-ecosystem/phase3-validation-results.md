# D3 v2 — ejecución completa, calibración bloqueada

Fecha: 2026-11-12. Ejecución única `d3-validation-v2`, con [autorización](validation-v2-authorization.md) de hasta 0,20 USD. **Se completan las peticiones, pero ningún candidato/umbral supera todos los criterios de calibración. No se abre la evaluación reservada ni se elige modelo.**

## Ejecución y conservación del protocolo

- 192/192 peticiones HTTP 200: 96 por modelo, sin reintentos ni intentos fallidos/ambiguos. Se valida dimensión 768 y normalización L2; la cadencia conserva separación mínima de 2.100 ms entre inicios.
- Huella de plan exacta `bca55600b9c6f48807389efd5506067fe8e3bdb3c533df9904a42fb4041cf9b5`; corpus/recetas/criterios/selección fijados antes de medir. No se cambian etiquetas ni umbrales para conseguir aprobación.
- Datos ficticios: 32 noticias y 64 preguntas. Calibración: 16 noticias/32 preguntas, con 16 respondibles y 16 sobre datos ausentes; ocho candidatos por consulta. La otra partición se conserva sin métricas de calidad.
- Estado de salida: `calibration_blocked`, selección nula, `validationEvaluated=false`, sin archivo de congelación. Se obtuvieron embeddings reservados durante la recogida prevista, pero no se calcularon sus métricas ni se utilizaron para elegir.
- Clave privada inyectada únicamente en el proceso, sin mostrarla o guardarla en el repositorio. Sin conexiones a DB, migraciones, reindexación, cambios del modelo/índice del producto ni despliegue.

## Qué falla y qué funciona en calibración

Al umbral inicial 0,25, ambos modelos recuperan todos los relevantes y los colocan en primer lugar: Recall@3=1 y MRR@3=1. Sin embargo, no rechazan ninguna de las 16 preguntas sin respuesta. Los negativos nuevos son cercanos al tema; detectar una noticia relacionada no implica que contenga el dato pedido.

| Modelo | Umbral | Recall@3 | MRR@3 | Negativas rechazadas | Interpretación |
| --- | --- | --- | --- | --- | --- |
| Gemini Embedding 001 | 0,78 | 93,75 % | 93,75 % | 8/16 (50 %) | Mejor rechazo conservando los mínimos de recuperación |
| Gemini Embedding 2 | 0,83 | 100 % | 100 % | 8/16 (50 %) | Mejor rechazo conservando los mínimos de recuperación |
| Gemini Embedding 001 | 0,83 | 31,25 % | 31,25 % | 16/16 (100 %) | Primer umbral del rango que cumple el rechazo, pero pierde recuperación |
| Gemini Embedding 2 | 0,89 | 6,25 % | 6,25 % | 16/16 (100 %) | Primer umbral del rango que cumple el rechazo, pero pierde recuperación |

El objetivo de rechazo ≥0,95 exige 16/16 en este conjunto; 15/16 sería 0,9375. Ninguno de los 71 umbrales por modelo, de 0,25 a 0,95, cumple simultáneamente Recall≥0,90, MRR≥0,85 y rechazo≥0,95. La comparación de valores absolutos de coseno entre espacios no se usa para declarar ganador.

Ejemplo de calibración: una noticia del centro Ladera explica inscripción presencial y otra indica sesiones de setenta minutos. La pregunta pide cuántas plazas tiene el taller. La noticia es del tema correcto, pero el número de plazas no aparece. Recuperarla es útil para RAG; confundir esa proximidad temática con evidencia suficiente para contestar no lo es. Una cita sobre setenta minutos tampoco respaldaría afirmar setenta plazas.

No se generaron respuestas con un LLM: estos datos no prueban alucinaciones reales ni que los modelos de embeddings carezcan de utilidad. El resultado refuta, en este ensayo, la suficiencia del filtro escalar de similitud propuesto como comprobación de respuesta disponible.

## Decisión y siguiente paso

Se respeta la parada fijada: **sin elección de candidato, sin cambiar el filtro para pasar y sin puntuar la partición reservada**. D3 permanece abierta. La muestra es sintética y su revisión fue entre agentes/coordinador, no humana experta; no se certifica una tasa poblacional de acierto o abstención.

La siguiente propuesta es separar dos tareas: recuperar contexto relacionado y verificar evidencia del atributo preguntado antes de responder. El contrato deberá permitir abstención cuando el dato falta, exigir fragmentos concretos y comprobar que sustentan la respuesta; validar una cita literal por sí sola no demuestra esa relación. Debe diseñarse y probarse primero con calibración, fijar un protocolo antes de evaluar el conjunto reservado y evitar reseleccionar después utilizando resultados reservados.

Los embeddings ya obtenidos pueden reutilizarse para ese trabajo local. Cualquier prueba generativa real tendría alcance y presupuesto propios: este permiso cubría únicamente las 192 peticiones de embeddings, ahora consumidas. No se realizan llamadas adicionales ni se modifica el producto por esta conclusión.

## Presupuesto y evidencia

Reserva conservadora **0,186912 USD**, por debajo del techo de 0,20 USD: 0,029568 USD para 001 y 0,157344 USD para 2. **Facturación real desconocida**: la reserva no se presenta como importe cobrado. El piloto anterior de 72 peticiones y su ledger permanecen separados e intactos.

Resumen sin vectores/credenciales: [d3-validation-v2.summary.json](../../../tools/embedding-eval/results/d3-validation-v2.summary.json). Incluye hashes de ledger/salida, diagnóstico de calibración y el estado de parada. Artefactos completos permanecen ignorados en `tmp/phase3/`; no se publican vectores reservados.

El diagnóstico posterior reproduce únicamente las métricas de calibración, sin red y sin modificar la selección:

```powershell
node tools/embedding-eval/validation-calibration-analysis.cjs tmp/phase3/embedding-validation-d3-validation-v2.json
```

La extracción del motor mantiene el límite y la huella del piloto histórico. Se verifican además ausencia de freeze, coincidencia del plan aprobado, 192 respuestas correctas y rechazo de diagnóstico con datos de validación. El harness se comprueba al cerrar el informe; no se atribuye a este lote una nueva ejecución de las suites históricas del backend/frontend.

## Comprobaciones finales

El harness completo posterior al ensayo supera **123 pruebas**: `npm.cmd run test:harness`. Se verifican enlaces, `git diff --check`, hashes de evidencia, ledger ignorado y ausencia de selección congelada. La rama de integración se conserva con cambios locales sin stage/commit/push; `main` permanece en `f081f4c`. No se atribuyen nuevas ejecuciones de las suites de aplicación que no cambiaron.
