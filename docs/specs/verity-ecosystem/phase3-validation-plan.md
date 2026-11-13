# D3 — siguiente ensayo independiente preparado

Fecha: 2026-11-12. Estado inicial de preparación; ejecución posterior completada con calibración bloqueada. Véanse [resultados](phase3-validation-results.md). El usuario solicita ampliar muestra y validar abstención antes de elegir modelo. El permiso anterior de un solo piloto ya se consumió; no se interpreta como gasto adicional.

## Resultado local

- Corpus nuevo: 32 noticias ficticias y 64 preguntas, repartidas por igual entre calibración y validación. Cada partición tiene 16 positivas/16 negativas cercanas y cada consulta dispone de ocho candidatos. Se retira la facilidad de consultas con uno o tres candidatos del piloto anterior.
- Autor independiente del corpus previo, revisión semántica por otro agente y adjudicación de una negativa ambigua antes de cualquier nueva medición. Cada positiva contiene evidencia literal y respuesta esperada. Cada negativa explica qué dato falta en las ocho noticias de su ciudad. No se afirma revisión humana.
- Familias/eventos, ciudades, documentos y preguntas separados. No se reutilizan los resultados reservados para ajustar umbrales.
- Protocolo fijado: umbral mínimo que supere Recall@3≥0,90, MRR@3≥0,85 y rechazo negativo≥0,95 en calibración. Regla de desempate de modelos prefijada. Si nadie cumple, no se puntúa el conjunto reservado. Si uno cumple, se persiste selección inmutable antes de puntuar; un fallo posterior no permite elegir otro candidato con ese mismo conjunto.
- Motor de reservas reutilizable y probado, conservando la huella exacta y el límite de 0,10 USD del piloto histórico. Nueva ejecución separada con máximo 192 intentos, cadencia de 2.100 ms y sin reintentos automáticos.

El protocolo y los comandos están en [VALIDATION.md](../../../tools/embedding-eval/VALIDATION.md), el [corpus](../../../tools/embedding-eval/fixtures/news-es-validation-v2.json) y su [revisión](../../../tools/embedding-eval/fixtures/news-es-validation-v2.review.json). Los campos esperados/citas son anotaciones de evaluación, no instrucciones enviadas al proveedor.

## Nueva propuesta de gasto

Máximo 192 intentos: (32 documentos +64 preguntas) ×2 modelos. Reserva conservadora 0,186912 USD y **nuevo techo propuesto de 0,20 USD**. Se mantiene separado del piloto `d3-pilot-v1`, ya cerrado. No se llama al proveedor hasta recibir esa autorización. Los precios y el cálculo están detallados en el protocolo; el coste facturado no se confunde con las reservas.

No se habilita un modelo o índice nuevo en el producto. Incluso un éxito del conjunto sintético conserva `releaseApproved=false`: falta revisión humana, muestra real permitida, prueba de citas/generación y ensayo del almacenamiento paralelo antes de cerrar toda D3.

## Evidencia local

Comprobaciones del corpus, citas, ocho candidatos por consulta, ausencia de eventos compartidos, presupuesto y conservación de autorización histórica. Pruebas con vectores artificiales para selección, umbral, congelación, caída de persistencia, independencia respecto de vectores reservados, fallo de validación sin reselección y calibración bloqueada sin exposición de métricas reservadas. Resultados finales del harness y revisión de enlaces se registran al cerrar la preparación.

La clave de proveedor no se ha leído ni usado en este lote. No hay llamadas reales nuevas ni escrituras a bases, migraciones, reindexación, commit, push o despliegue. Las ediciones se añaden al trabajo local existente sin sobrescribirlo.

## Preparación verificada

`npm.cmd run test:harness`: **121 pruebas PASS**, sin llamadas reales nuevas. Se verifica además que la huella histórica `958b45ddfbbdb2eab356248d6709719de1e64b275d8d37f09958e7679352c526`, el ledger real y las métricas del primer piloto permanecen idénticos al recalcular sin red.

Plan exacto revisable: [d3-validation-v2.plan.json](../../../tools/embedding-eval/plans/d3-validation-v2.plan.json). Huella de aprobación: `bca55600b9c6f48807389efd5506067fe8e3bdb3c533df9904a42fb4041cf9b5`. Muestra y protocolo aún no se han medido contra el proveedor. Se solicita explícitamente el presupuesto nuevo de 0,20 USD; no se interpreta el permiso del primer piloto como autorización de esta ejecución.

La revisión independiente del código confirma separación de selección/puntuación reservada y límite nuevo; el rango publicado y fijado es 0,25–0,95, ambos inclusive, con paso 0,01. El resultado posible de calibración bloqueada se conserva como evidencia válida, sin modificar datos o criterios para obtener PASS.

## Actualización de ejecución

Con presupuesto expresamente autorizado, se completan 192/192 respuestas HTTP 200. Ningún modelo/umbral cumple todos los criterios de calibración; el flujo se detiene sin selección y sin puntuar la partición reservada. No se cambian los criterios ni se repite el ensayo. [Informe de cierre](phase3-validation-results.md).
