# Hito 3: antecedente de integración y bloqueo RAG

**Antecedente preservado. Estado vigente:** [Hito3 cerrado técnicamente en local](hito3-closure.md) mediante un protocolo independiente posterior. El contenido inferior conserva la parada y los límites de esta tanda; no se sobrescriben sus resultados.

Fecha:2026-11-13. Rama integration/verity-ecosystem, base85dec53. Estado de esta tanda histórica:avance técnico local sin cierre.

## Evaluación reservada: resultado definitivo de esta autorización

La [autorización D3](d3-holdout-authorization.md) fija gemini-001-768 como candidato de esta única evaluación, sin aprobar su uso productivo. Se preservan propuesta, corpus, criterios y embeddings originales. El ejecutor nuevo exige huellas del plan/código/aprobación, registro persistente de cada reserva antes de HTTP y un bloqueo permanente de repetición ligado a la revisión D3. No se habilitan reintentos, reanudación, cambio de candidato ni puntuación parcial.

Plan ejecutado:66f568abad5ff1d63434e817e088f606d36d048fe89a8a3e41ae13311300f69a. Ejecución:2c2df67a4d8ca04edf590b80f7c3d0c888585d43132dc031b59c9ae073d3bf83. Revisión:7f34a47fc033e04112d4c0173ea673cb3df82d5056fac9c9def99588263915ce. Propuesta original:0851529545b9dae7e07cc8adb5680fb77cac7e827873f19a65f86aa18c44c00a.

Se detuvo en la propuesta del caso 13 tras 19 peticiones HTTP200 y 12 casos terminados. Motivo saneado:proposal_unavailable. El último transporte registra444 tokens de entrada,45 de salida y489 totales, sin advertencias de uso. **No hay métricas de precisión, aprobación del modelo ni resultado de validación completa.** No se puntúan los 12 casos ni se reconstruyen respuestas para estudiar etiquetas.

HTTP200/completed acredita recepción y validación del transporte; el adaptador valida después el contrato de decisión y las citas literales únicas. Su excepción se traduce en proposal_unavailable. No se conserva la respuesta cruda: no se puede demostrar qué campo o cita incumplió el contrato, ni atribuir el fallo a disponibilidad de red, contadores o exactitud semántica. Se necesita diagnóstico de causas enumeradas, sin textos, antes de otro protocolo independiente; no se relaja el contrato para aceptar el caso fallido.

Reserva de esta ejecución:23351microUSD y29203microEUR. Estado canónico acumulado:117intentos,179829microEUR reservados,3820171microEUR disponibles del máximo4EUR. Son reservas conservadoras, no factura; no se reinician ni devuelven importes. No se realizan más llamadas en esta tanda.

El conjunto se considera consumido a efectos de esta revisión. Una nueva validación necesita protocolo/datos independientes, criterios fijados y revisión de su autorización antes de ejecutarla. No es un reintento del mismo conjunto. La revisión factual humana sigue siendo necesaria; la métrica literal propuesta no certifica calidad poblacional.

## Implementación local preparada, sin corte de producto

- Índice PostgreSQL paralelo vacío por defecto, descriptor inmutable y huella de proveedor/modelo/768dimensiones/L2/recetas. Nuevas tablas separadas; articles.embedding permanece intacta. La migración solo se ha aplicado en bases nuevas desechables.
- Entrada con título máximo200bytes UTF8 y fragmentos completos de hasta1000bytes, normalización CRLF y máximo64fragmentos. Fuentes mayores quedan UNSUPPORTED, sin truncar silenciosamente el resto. Esta receta multi-fragmento tiene namespace propio: el ensayo de fuentes breves no certifica automáticamente su calidad con noticias largas.
- Previsualización sin escrituras, reserva de trabajo durable antes del proveedor, transacción completa antes del checkpoint, concurrencia con un solo ganador y filtro por hash actual/permisos antes del topK. IN_FLIGHT/UNCERTAIN no se vuelven a enviar automáticamente tras un reinicio.
- Backfill separado del análisis editorial, limitado por llamadas y por el presupuesto del transporte. Se corrige el estancamiento causado por descontar fragmentos READY del límite antes de comprobar su estado. No hay backfill sobre datos reales ni tarea productiva programada.
- Búsqueda y chat conectados a puertos del índice paralelo; el chat conserva ámbito del artículo, verifica evidencia literal, atribuye fuente y comprueba frescura antes de devolver una respuesta. Una fuente no indexada/obsoleta produce indisponibilidad; falta de evidencia en una fuente preparada permite abstención. Sin respuestas generales de reserva.
- Retorno probado mediante VERITY_SEMANTIC_MODE=off: no intenta el modelo retirado. Lectura de noticias, MBA y Observer conservan su independencia. El análisis editorial no vuelve a pagar por reparar el índice.
- La telemetría del transporte experimental conserva reservas en el guard canónico, pero no cierra por sí sola la atribución completa de estas nuevas operaciones a usuarios/runs del Observer. Esa composición debe revisarse antes de activar RAG como función de candidata; no se atribuyen estas llamadas al panel por inferencia.
- Activación de pago limitada al guard local de pruebas: staging acordado y base desechable explícita. Sin permiso/configuración/budget queda cerrada. TD-OPS-002 productiva permanece abierta; el máximo4EUR no la sustituye.

## Comprobaciones y límites

[Resumen saneado con hashes](../../../tests/harness/results/hito3-local.summary.json).

| Comprobación final | Resultado |
| --- | --- |
| Backend Verity, suite completa |1394/1394,93 archivos. |
| Cobertura global |87,06%sentencias;86,93%ramas;87,85%funciones;87,34%líneas. Umbrales sin cambios. |
| Tipos y compilación backend |PASS/PASS, con cliente Prisma generado localmente, sin stage. |
| Integración PostgreSQL desechable |139/139,14 archivos; migración y cleanup completos. Proveedores simulados. |
| Arnés completo sin servicios |346/346. |
| Cadena conjunta Firebase staging |PASS,67 checkpoints; tres identidades propias y servidores reales, IA apagada y cleanup completo. |

Análisis completo, paywall, autenticación ordinaria/administrativa, cuotas, taxímetro, contrato de evidencia, esquema de verdict y nuevo gateway/presupuesto local alcanzan100% de los elementos instrumentados. Parser/repair y normalización de Gemini tienen recuentos por función/rango y huellas en el resumen. El archivo Gemini completo incluye otras capacidades y no se presenta como100%. El wrapper de reintentos conserva una cola defensiva que los callers públicos con 2/3 intentos no alcanzan:11/12 ramas instrumentadas en el rango309–358. No se rebajan umbrales ni se excluye esa cola para declarar QA-02 estricto cerrado.

El último cambio Gemini se limita a normalización/redundancias y pruebas sin proveedor; la cadena conjunta usa IA apagada y las suites DB usan dobles explícitos. No se atribuye al recorrido Firebase ninguna validación de estas salidas LLM. No se repiten suites frontend/MBA sin cambios de comportamiento; la cadena actual sí compila frontend y verifica su funcionamiento conjunto. Las evidencias históricas completas siguen en el informe anterior.

 Pruebas con vectores/proveedores simulados acreditan integridad y contratos, no calidad de IA. La cadena Firebase con IA apagada acredita identidad y funcionamiento conjunto, no RAG real. La parada de la evaluación real impide cerrar AC01/AC12 y avanzar a aceptación formal como candidata completa.

Se conserva además una parada intermitente inicial en la prueba simulada de64despachos del ejecutor: no reapareció en cuatro rondas dirigidas ni en el arnés completo346/346, pero no se ha demostrado su causa. Se mantiene el fallo seguro y queda como observación de fiabilidad; no se declara resuelta por repeticiones verdes.

## Puerta siguiente

Completar diagnóstico saneado y preparar una nueva validación independiente revisable; no repetir el conjunto consumido. Después, si cumple, cerrar calidad RAG/receta con evidencia suficiente y revisar D3. Solo entonces puede cerrarse Hito 3 y comenzar Hito4 con David. Presupuesto operativo, retención efectiva, avisos de dependencias y entrega siguen las puertas del roadmap, sin activación productiva por inferencia.

Commits locales separados:22e3546 (ejecutor), ecd41cd (calidad),3d16668 (índice/composición). La comprobación final detectó un salto CRLF residual al final de cinco archivos nuevos de pruebas; se normalizó a LF después de ejecutar las suites, sin cambios de comportamiento. Las huellas finales se conservan en el resumen.

No se han publicado commits, fusionado main, modificado V1, usado datos de producción ni accedido al VPS.
