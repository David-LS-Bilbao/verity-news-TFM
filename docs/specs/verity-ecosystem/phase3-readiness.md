# Fase 3A — diagnóstico y preparación de embeddings

Estado histórico de preparación 3A; el piloto real posterior está documentado en [phase3-pilot-results.md](phase3-pilot-results.md).

Fecha: 2026-11-12. Base `d1858dc` más cambios locales de fases 2 y 3A en `integration/verity-ecosystem`, sin stage/commit/push. Usuario autoriza continuar la fase siguiente; esta preparación no aprueba gasto ni cambios en corpus real. D3 continúa abierta.

## Diagnóstico comprobado en código y documentación

- `GeminiClient` fija `text-embedding-004`; Google publica su retirada de Gemini API el 14/01/2026. Es coherente con el antecedente 404, sin haber reproducido una llamada real con la cuenta del proyecto. [Ciclo de vida oficial](https://ai.google.dev/gemini-api/docs/deprecations).
- `articles.embedding` es `vector(768)`, sin espacio/modelo/hash. El adaptador consulta todos los vectores no nulos. Igual dimensión no acredita compatibilidad. Los modelos 001 y 2 tampoco comparten espacio; no se cambia solo una variable para migrar. [Compatibilidad y tareas](https://ai.google.dev/gemini-api/docs/embeddings).
- `AnalyzeArticleUseCase` indexa título + descripción + resumen generado, después de guardar el análisis. Un fallo de indexación se convierte en aviso; la salida por caché evita repararlo. La ingesta crea artículos sin embedding y el mapper puede actualizar texto sin invalidar el vector. Cobertura real, vigencia y distribución del corpus no se han medido.
- La búsqueda propaga fallo de embeddings. El chat recupera globalmente tres documentos y aplica umbral 0,25 sin calibración; su catch general también capturaba `LowRelevanceError`, generando pese a no encontrar evidencia. El controller ya contempla `low_context` y el frontend ofrece una acción al usuario; no exige generar automáticamente.
- El backfill existente escribe Chroma, carga el conjunto completo y carece de presupuesto/checkpoint apropiado para pgvector. No se ejecuta ni se presenta como solución vigente.

## Cambios locales completados

`PgVectorClient`: rechaza antes de SQL dimensión distinta de 768, no finitos, cero, representación/norma insegura en float32 y límites no enteros fuera de 1–50. Verifica una fila afectada en upsert, ordena empates por ID y excluye contenido nulo/vacío/con espacios. Esto endurece el espacio legacy; no incorpora namespaces ni permite mezclar modelos.

`ChatArticleUseCase`: vuelve a lanzar `LowRelevanceError` para que el controller devuelva la señal de falta de contexto sin llamar al generador. Se prueban cero resultados y baja similitud. El respaldo sobre contenido del artículo para fallos técnicos se conserva; no se declara validación factual integral ni calibración del umbral.

Herramienta independiente [embedding-eval](../../../tools/embedding-eval/README.md): corpus ficticio versionado de 16 documentos/20 preguntas, referencia TF-IDF, métricas, perfiles de candidatos separados por huella, previsualización de solicitudes y ejecutor de piloto con aplicación explícita. No se integra en rutas de usuario, no carga `.env`, no usa DB y no cambia configuración de producción.

El ejecutor reserva y persiste cada intento antes de enviar, impide reintentos implícitos, mantiene reservas fallidas, bloquea ejecuciones simultáneas del mismo ledger y detiene reanudaciones ambiguas. Los tests usan un transporte simulado. No se ha ejecutado la modalidad real. En este proceso no está disponible `GEMINI_API_KEY`; solo se ha comprobado su presencia, sin leer valores ni archivos privados.

## Candidatos y propuesta económica

| Candidato | Dimensión del piloto | Precio entrada/1M tokens | Reserva máxima por modelo |
| --- | --- | --- | --- |
| Gemini Embedding 001 | 768 | 0,15 USD | 0,011088 USD |
| Gemini Embedding 2 | 768 | 0,20 USD | 0,059004 USD |

[Precios oficiales](https://ai.google.dev/gemini-api/docs/pricing), [límite 001](https://ai.google.dev/gemini-api/docs/models/gemini-embedding-001) y [límite 2](https://ai.google.dev/gemini-api/docs/models/gemini-embedding-2), consultados 12/11/2026. La reserva usa el límite máximo de tokens de entrada de cada modelo por petición, redondeando hacia arriba. Propuesta: un piloto de hasta 72 intentos, una petición por texto/candidato, sin generación de respuestas, con techo aprobado de **0,10 USD**. Reserva nominal calculada **0,070092 USD**; no es una factura ni incluye impuestos/cambios de tarifa. El modelo de aplicación no cambia y ningún vector del piloto se escribe en artículos.

La referencia local obtiene Recall@3=0,75, MRR@3=0,75, abstención negativa=0,75 y cero resultados fuera de ámbito. No prueba recuperación semántica de Gemini. Las etiquetas sintéticas requieren revisión humana y los umbrales propuestos no están aprobados. La muestra de cuatro preguntas negativas es demasiado pequeña para acreditar una tasa de abstención del 95 %; el piloto permite comprobar transporte/formato y obtener indicios, no decidir por sí solo el corte de producción.

## Validación ejecutada

| Comprobación | Resultado |
| --- | --- |
| Backend `npm.cmd run test:unit` | 715 pruebas, 69 archivos PASS |
| Backend `npm.cmd run test:integration` | 108 pruebas, 8 archivos PASS |
| Raíz `npm.cmd run test:harness` | 65 pruebas PASS, incluidas 33 de evaluación/piloto con simulación |
| Backend build y tipos | PASS |
| Referencia local y preview | Ejecutados sin red; artefactos saneados en `tmp/phase3/` |
| Formato/enlaces | PASS; enlaces locales y `git diff --check` |

Son 888 pruebas distintas ejecutadas en esta fase; los módulos sin cambios conservan su evidencia anterior, sin atribuirles una nueva ejecución. Las cinco nuevas integraciones de pgvector usan vectores artificiales de 768 dimensiones contra PostgreSQL/pgvector desechable y un oráculo coseno independiente: ranking/empates/top-K, contenido vacío, ausencia de artículo y conservación tras entrada rechazada. No acreditan calidad del modelo ni aislamiento entre espacios que todavía no están implementados.

La base empleada es únicamente `verity_news_integration_test` en loopback 55432 bajo el guard del harness. Se aplicaron las 14 migraciones existentes a una base nueva, sin nuevas migraciones ni semillas reales. Los contenedores de esta validación se retiran al finalizar. No se leyó ninguna base de desarrollo/producción ni se consumió IA real. No se reejecutó E2E del frontend ni coverage global en este lote; la corrección de chat se verifica en aplicación con mocks y sus contratos existentes.

## Próximo lote y cierre de D3

Se completa la preparación local 3A. El usuario ha autorizado posteriormente un único piloto de hasta 0,10 USD; la configuración privada del proveedor sigue pendiente. La autorización y el plan exacto quedan registrados en [pilot-authorization.md](pilot-authorization.md). Después: revisar resultados y etiquetas, ampliar muestra permitida y decidir espacio/modelo/recetas y métricas. El diseño de migración paralelo está en [ADR D3, borrador](../../adrs/ADR-002-embedding-migration-draft.md).

El cierre completo de fase 3 exige inventario del corpus real permitido, evaluación semántica, aislamiento de espacios en escritura/lectura, reparación/backfill con presupuesto y ensayo de corte/retorno. No se dan esos requisitos por cumplidos por pasar los tests locales o por el anuncio de un modelo disponible.

## Autorización posterior del piloto

El usuario aprueba el presupuesto de 0,10 USD para la comparación propuesta. Se revalida el preview sin red y se confirma ausencia de `GEMINI_API_KEY` en proceso/usuario/sistema; no se ejecutan peticiones. El presupuesto ya no es una decisión pendiente para este único piloto. Faltan habilitar la configuración privada y ejecutar la muestra autorizada; D3 sigue sin seleccionar modelo ni migración.

## Piloto real posterior completado

El usuario habilita la clave y se completa la única ejecución autorizada: 72/72 peticiones HTTP 200, sin reintentos ni cambios del producto. Ambos candidatos obtienen Recall@3/MRR@3=1, pero abstención 0/4 al umbral exploratorio 0,25. El análisis posterior sin red sugiere 0,60 para estudiar en una validación independiente; no se aplica a producción. Véanse [resultados completos](phase3-pilot-results.md). D3 sigue pendiente de decisión y migración; no se amplía gasto automáticamente.
