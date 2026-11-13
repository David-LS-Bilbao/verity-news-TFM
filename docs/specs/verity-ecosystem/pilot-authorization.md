# Autorización del piloto D3

Fecha: 2026-11-12. Estado: **piloto completado: 72/72 intentos; autorización consumida**.

El usuario responde «Autorizar hasta 0,10 USD (recomendado)» a la solicitud de un único piloto con 16 textos ficticios y 20 preguntas, comparando Gemini Embedding 001 y Gemini Embedding 2, máximo 72 peticiones, sin reintentos automáticos y sin cambiar el índice ni el modelo de la aplicación.

| Condición autorizada | Valor |
| --- | --- |
| Identificador previsto | `d3-pilot-v1` |
| Techo total | 0,10 USD |
| Reserva nominal calculada | 0,070092 USD a las tarifas revisadas del plan |
| Candidatos | `gemini-embedding-001`, `gemini-embedding-2`, 768 dimensiones |
| Corpus | `news-es-synthetic-v1`, 16 documentos ficticios / 20 preguntas |
| Límite | 72 intentos, concurrencia uno, sin reintentos automáticos |
| Huella de aprobación del plan exacto | `958b45ddfbbdb2eab356248d6709719de1e64b275d8d37f09958e7679352c526` |
| Huella del dataset | `6dc12218ca9d8dc4ca95001228cf47cb18273b0ec94194985032081ddec2fb2d` |
| Huella de solicitudes preparadas | `b8cd13c2920ca640eae8f8d8f9ce03eb1918a6f18fe5242abfc761b62286d47c` |

La autorización persiste para este piloto; no debe solicitarse de nuevo al habilitar la configuración. No aprueba elegir un modelo de producción, migrar/reindexar datos, aumentar el gasto ni abrir otra ejecución para eludir los límites.

## Comprobación inicial, antes de habilitar la clave

- Preview ejecutado sin red; plan compatible con el techo y el alcance autorizados.
- `GEMINI_API_KEY` ausente en proceso, variables de usuario y variables de sistema Windows. Solo se comprobó presencia; no se mostraron valores.
- No se encontraron archivos `.env`/`.env.local` en raíz ni en los dos backends en las ubicaciones inspeccionadas. No se leyó contenido privado.
- Ninguna petición de embeddings ejecutada, ninguna reserva de intento creada y gasto del piloto hasta este punto: **0 USD**. No existe un ledger real del piloto.

## Procedimiento previsto para habilitar la ejecución (histórico)

Habilitar `GEMINI_API_KEY` de forma privada. La variable de usuario Windows puede configurarse desde la configuración de variables de entorno; el ejecutor necesita recibirla en su proceso. No hace falta pegarla en este chat ni versionar archivos privados.

Cuando esté disponible, conservar el mismo run-id y autorización: verificar precios/huella y cualquier ledger existente, inyectar la variable solo en el proceso de ejecución sin mostrar su valor y ejecutar el piloto una sola vez. Si una reserva previa queda ambigua o fallida, revisar el estado antes de cualquier petición; no reiniciar contadores ni crear otro run-id automáticamente.

La ejecución y sus requisitos están descritos en [la herramienta](../../../tools/embedding-eval/README.md); diagnóstico y decisiones pendientes en [phase3-readiness.md](phase3-readiness.md).

## Ejecución posterior completada

El usuario confirma la configuración privada. Se verifica presencia de la variable de usuario Windows y se ejecuta una sola vez `d3-pilot-v1` con la huella aprobada: 72 peticiones HTTP 200, sin reintentos. Reserva conservadora 0,070092 USD; coste facturado desconocido. La clave no se muestra ni se persiste en archivos del proyecto. No se cambia el índice/modelo de aplicación. Resultados y límites en [phase3-pilot-results.md](phase3-pilot-results.md). La autorización de intentos está consumida; cualquier análisis adicional de estos resultados se hace sin red.
