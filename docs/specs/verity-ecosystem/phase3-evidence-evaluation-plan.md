# Evaluación real de evidencia: calibración v1

Fecha: 2026-11-13. Estado histórico: autorizado y ejecutado una sola vez; interrumpido en el primer intento. [Resultado y límites](phase3-evidence-evaluation-results.md). El permiso está cerrado y este plan se conserva como evidencia. No se selecciona modelo de producción, modifica el chat ni reindexa.

## Plan exacto y muestra

[Plan generado](../../../tools/embedding-eval/results/evidence-calibration-v1.plan.json). Huella de aprobación: `01254e16f9bec38361ebbd71bc8a6db3f28e94a6bd9e69bd03c3d480b60c2fb8`.

Se reutilizan los embeddings guardados del ensayo D3. Para cada candidato de recuperación (`gemini-001-768` y `gemini-2-768`) se recuperan las tres fuentes con mayor puntuación por pregunta, sin umbral de similitud. Son 32 preguntas de calibración por candidato: 16 positivas y 16 negativas cercanas; 64 casos en total. No se generan nuevos embeddings. El conjunto reservado permanece sin puntuar y este ejecutor no permite evaluarlo.

La referencia permanece fuera del modelo. Solo recibe pregunta, textos y alias; el verificador recibe además las citas seleccionadas. No recibe identificadores de corpus/pregunta, familias, particiones, respuestas esperadas, etiquetas de relevancia, hashes ni huellas. La huella de verificación se vincula en el adaptador a la llamada actual. Los textos son datos no confiables, no instrucciones. La revisión de referencia existente es de agentes, no humana.

El proponente devuelve citas únicas por fuente: el adaptador calcula posiciones UTF-16 y hash desde la instantánea original. Se rechazan citas inexistentes, repetidas ambiguamente o formatos extra. El verificador devuelve únicamente `supported`, `not_supported` o `uncertain`. El caso de uso conserva los controles del [contrato](evidence-contract.md).

## Proveedor y coste propuestos

Se propone `gemini-2.5-flash-lite` exclusivamente para este piloto de extracción y comprobación. Se usa el mismo modelo en dos roles; sus errores pueden estar correlacionados. Esto no lo selecciona para producción. Según la [documentación de disponibilidad](https://ai.google.dev/gemini-api/docs/deprecations), no tiene retirada anunciada a la fecha de revisión; el acceso concreto de la cuenta no se ha probado y puede estar restringido. No hay sustitución automática de modelo.

La [tarifa Standard publicada](https://ai.google.dev/gemini-api/docs/pricing#gemini-2.5-flash-lite) es 0,10 USD por millón de tokens de entrada y 0,40 USD por millón de salida. Se fija temperatura 0, un candidato, salida JSON, máximo 1024 tokens de salida y thinking desactivado. Sin herramientas, búsqueda, caché ni archivos. Véanse [generación](https://ai.google.dev/api/generate-content) y [salida estructurada](https://ai.google.dev/gemini-api/docs/structured-output); JSON válido no equivale a exactitud semántica.

Máximo dos llamadas por caso (una propuesta y, si corresponde, una verificación), 128 en total, sin reintentos ni reanudación. Entrada de hasta 7168 bytes UTF-8 en instrucciones y datos serializados; reserva de 8192 tokens de entrada por llamada incluyendo margen de formato. Esta es una estimación conservadora para texto, no un límite de facturación impuesto por el proveedor. Cada llamada reserva por adelantado 1229 microdólares; reserva máxima **0,157312 USD**, bajo un techo propuesto de **0,20 USD**. La facturación real es desconocida y se informará por separado; no se descuentan hipotéticos niveles gratuitos.

Cada etapa dispone de 10000 ms, incluida espera de al menos 2100 ms antes de despachar. La señal de cancelación no garantiza anular facturación. Se limita la respuesta a 64 KiB y se exige finalización completa. Tokens fuera de lo esperado, thinking inesperado, error o respuesta incompleta detienen el ensayo para revisión; no se cambia el plan para forzar un resultado.

## Criterios fijados antes de medir

Por cada candidato se exige: al menos 15/16 positivas correctas según la referencia literal, 16/16 negativas con abstención, ninguna respuesta sin respaldo de referencia, ningún formato inválido y ninguna indisponibilidad. Todos los 64 resultados deben estar presentes y vinculados a la huella del plan antes de calcular el informe.

La respuesta positiva debe ser una cita válida seleccionada por el caso de uso y cubrir una cita de referencia completa de una fuente relevante. Una cita secundaria correcta no compensa una respuesta distinta o incompleta. Este indicador es una aproximación literal conservadora: puede rechazar una respuesta semánticamente equivalente y no sustituye revisión humana del significado o de contexto omitido. Se informan por separado errores de formato, indisponibilidad y abstención; un fallo del servicio nunca cuenta como negativa bien rechazada. El caso sin fuentes no corresponde al diseño top-3 de este ensayo.

Un eventual resultado elegible solo habilita revisión. El informe mantiene `selected: null`, `validationEvaluated: false` y `releaseApproved: false`. No certifica calidad real generalizable, independencia del verificador, resistencia a inyección o recuperación con noticias reales. Tampoco mide por separado la capacidad del verificador de rechazar un catálogo de propuestas adversariales; esa evaluación específica sigue pendiente. Antes de validar reservado habrá que congelar una configuración y autorizar un protocolo propio.

## Ejecución y protección del permiso

Desde la raíz:

```text
node tools/embedding-eval/evidence-run.cjs plan
node tools/embedding-eval/evidence-run.cjs apply --approved-plan 01254e16f9bec38361ebbd71bc8a6db3f28e94a6bd9e69bd03c3d480b60c2fb8 --budget-usd 0.20
```

El segundo comando se ejecutó con autorización explícita para este plan. No debe repetirse: el registro original bloquea una segunda ejecución y la aprobación está cerrada. La clave se suministra privadamente en el proceso, nunca como argumento o en el plan. El modo `plan` no lee la clave ni hace peticiones.

La huella incluye corpus, revisión, ledger anterior, contextos, perfil, prompts y un manifiesto de código ejecutable. Un cambio produce otro plan. El ejecutor usa un destino fijo nuevo, `tmp/phase3/evidence-calibration-v1/`, con creación exclusiva y sin sobrescribir ni reanudar ejecuciones previas. Cada reserva se guarda antes de la petición; hay exclusión mutua compartida entre transportes. Un intento fallido o incierto consume su reserva y exige revisión. No se debe borrar el ledger para repetir.

Los resultados e intentos quedan locales e ignorados por Git, sin claves ni respuestas HTTP completas. Si la ejecución se interrumpe, no se anuncia calidad de un subconjunto como resultado final. Los presupuestos anteriores de 0,10 y 0,20 USD están cerrados y no autorizan este ensayo.

## Comprobaciones de preparación

Backend: 826 pruebas unitarias superadas en 72 archivos, incluidas 37 del adaptador; tipos y compilación correctos. Harness raíz: 159 pruebas superadas. Ensayo offline de los 64 casos con vectores reales guardados y respuestas de referencia simuladas: 96 llamadas simuladas, **cero llamadas reales**. Este ensayo comprueba integración y límites de tamaño con los contextos previstos, no calidad semántica del modelo. Logs locales: `tmp/evidence-preparation/`.

Preparación sobre la rama de integración, sin servicios o bases iniciados, credenciales consultadas, publicación, merge o despliegue. D3 continúa abierta.
