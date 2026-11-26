# Calibración 1.3.1 del Hito 4

Ensayo ejecutado el 21 de noviembre de 2026. Identificador current-editorial-context-20261121-v7. La revisión compara las siete tareas de calibración del lote 1.3.0 sobre cinco noticias congeladas. [Informe de referencia](hito4-calibration-v130.md).

## Hipótesis y cambios aplicados

- Conservar cada valor junto a su magnitud, unidad, sujeto y modalidad reduce confusiones entre objetivos y mantiene las tesis atribuidas. El prompt incluye un ejemplo sintético con dos objetivos y hasta tres frases cuantitativas tomadas del texto.
- Atribuir al autor la interpretación del material audiovisual y explicitar el alcance textual reduce el exceso de certeza. El prompt puede destacar hasta tres frases sobre autenticidad o inspección audiovisual y hasta tres preguntas del texto. Se pide distinguir humor, ironía, metáforas y preguntas retóricas del narrador de afirmaciones o citas ajenas.
- Las frases y cláusulas con límites naturales reducen los fragmentos incompletos. El catálogo source-spans-v1 usa cortes de hasta 24 palabras y conserva las subcadenas exactas y los identificadores ligados a los offsets. Los tramos sin una frontera aprovechable siguen formando parte del cuerpo disponible para el modelo.

## Parámetros de la comparación

| Parámetro | Valor planificado y aplicado |
| --- | --- |
| Prompt y protocolo | 1.3.1 y source-spans-v1. La segmentación se identifica con sentence-clause-v2. |
| Tareas | Cinco estándar y dos profundas, con entradas, referencias y rúbrica de la calibración aceptada. |
| Modelo | gemini-2.5-flash. Se comprueban la ficha del modelo y la versión devuelta. |
| Configuración de generación | Temperatura 0, un candidato y presupuesto de razonamiento 0. |
| Salida máxima | 1.600 tokens estándar y 2.200 tokens en profundo. |
| Ejecución | Una llamada de generación por tarea. Reintentos y reparaciones en 0. |
| Origen | Cuerpos congelados, inputQuality unknown y textSource direct_html_probe. |
| Presupuesto | Techo de 0,50 EUR para este lote dentro del guard acumulado de 4 EUR. |

La rúbrica tiene cinco dimensiones de 0 a 2. La puerta requiere al menos 8/10 por salida, ninguna dimensión a cero, cero fallos críticos y referencias válidas en las siete operaciones. La revisión humana precede a la apertura del conjunto reservado. La comparación anotará pertinencia de las citas, fidelidad de cifras, atribución, tratamiento audiovisual y voz editorial, además del protocolo y los tokens.

## Resultado medido

Las siete peticiones llegaron a Gemini. Seis respuestas terminaron en STOP y cumplieron el protocolo de referencias. **Dos de las seis salidas evaluables alcanzaron la rúbrica**, sobre siete operaciones previstas. La revisión es preliminar del asistente y el conjunto reservado queda cerrado.

La séptima operación, Economía profundo, registró **MAX_TOKENS al llegar a 2.200 tokens de salida**. El JSON quedó incompleto y carece de nota editorial. El recibo conserva el uso y el motivo de terminación. En 1.3.0, la respuesta de ese caso terminó con 1.322 tokens de salida. La comparación muestra variación entre recetas y ejecuciones. El recibo truncado permite localizar el límite alcanzado.

## Revisión editorial

Las dimensiones son fidelidad, atribución y modalidad, evidencia, voz y límites, en ese orden.

| Op. | Caso | Dimensiones | Puntuación | Resultado |
| --- | --- | --- | --- | --- |
| 1 | Revuelta estándar | 2 / 1 / 2 / 2 / 1 | 8/10 | Cumple |
| 2 | Economía estándar | 2 / 1 / 2 / 1 / 1 | 7/10 | No cumple |
| 3 | Robots estándar | 2 / 1 / 2 / 2 / 1 | 8/10 | No cumple por un crítico |
| 4 | Valencia estándar | 2 / 1 / 1 / 2 / 2 | 8/10 | Cumple |
| 5 | Peinado estándar | 1 / 1 / 2 / 1 / 2 | 7/10 | No cumple |
| 6 | Revuelta profundo | 2 / 1 / 1 / 2 / 1 | 7/10 | No cumple |
| 7 | Economía profundo | — | — | Sin salida evaluable |

- **Economía estándar** separa el objetivo de inflación cercano al 2 % del crecimiento. La tesis queda atribuida al comienzo. Las afirmaciones causales posteriores pierden parte de esa atribución y la salida carece de un límite concreto sobre el contraste externo.
- **Robots estándar** conserva la identificación tentativa, la previsión de ventas y el humor. Un claim expresa como hecho que la grabación carece de fallos, reintentos y control remoto. La falta de atribución al autor afecta la afirmación central sobre autenticidad y se cuenta como crítico. La salida tampoco explicita el alcance textual.
- **Valencia** conserva el dato en «El capitán». El titular citado llega entero. Otro fragmento conserva nombres del crédito junto a la frase relevante. **Revuelta profundo** recoge la voz positiva y ofrece una cita subordinada que pierde el antecedente. La programación relativa y las valoraciones de audiencia requieren atribución más clara. El texto alude a cifras de audiencia y omite sus valores.
- **Peinado** conserva el estado de investigación y atribuye la crítica al juez. La salida omite el rechazo previo de la Audiencia y borra la reserva sobre los posibles viajes.

Las **14 referencias visibles** coinciden con el texto literal, el hash y los offsets de su entrada. Corresponden a 11 indicadores y tres citas profundas. El catálogo elimina los tres finales colgantes observados en 1.3.0. Los casos de Valencia y Revuelta muestran el límite de segmentar por puntuación para decidir si una cita se entiende por sí sola.

En el recibo bruto de Revuelta profundo aparecen, además, 12 referencias dentro de objetos de claims. El catálogo contiene los 12 IDs. El cliente devuelve dichos claims como cadenas. Estas referencias quedan fuera de las 14 visibles. Una solo respalda la duración al usarse para horario y duración, y otra incluye el rótulo de noticias relacionadas.

## Parámetros efectivos y uso

Gemini devolvió gemini-2.5-flash en los siete recibos. La ficha de metadatos devolvió la versión 001. La versión del prompt de reparación archivado es 1.1.0. Los 1.600/2.200 tokens máximos y la temperatura 0 se verificaron en los cuerpos archivados. El lote usó un candidato, thinking a 0 y los defaults del proveedor para topP, topK y el tipo MIME de respuesta. Las peticiones enviaron texto y el catálogo de cada entrada.

El catálogo conserva offsets UTF-16 y segmentos de hasta 24 palabras. Para oraciones largas agrupa cláusulas contiguas por puntuación. Omite cortes tras palabras de enlace pendientes y tramos largos sin borde aprovechable. Los indicios de magnitud, audiovisual y preguntas se limitan a tres frases por grupo y 600 caracteres por frase. Los límites de indicadores son 5 en estándar y 8 en profundo, con hasta 4 citas profundas.

| Op. | Candidatos del catálogo | Tokens de entrada | Salida usada / máxima | Terminación | Palabras de resumen |
| --- | --- | --- | --- | --- | --- |
| 1 | 24 | 5755 | 867 / 1600 | STOP | 66 |
| 2 | 34 | 6779 | 651 / 1600 | STOP | 90 |
| 3 | 16 | 5619 | 949 / 1600 | STOP | 61 |
| 4 | 68 | 9723 | 941 / 1600 | STOP | 75 |
| 5 | 34 | 7849 | 748 / 1600 | STOP | 84 |
| 6 | 24 | 4916 | 1855 / 2200 | STOP | 66 |
| 7 | 34 | 5940 | 2200 / 2200 | MAX_TOKENS | — |

El lote registró 54.792 tokens conciliados, con 46.581 de entrada y 8.211 de salida. El razonamiento facturado fue 0 tokens según los siete recibos. Las siete reservas suman **0,345921 €**. El acumulado quedó en **2,846933 € de 4 €**, con **1,153067 € disponibles** y 633 intentos registrados. Estos importes se calculan como reservas conservadoras del guard.

## Evidencia local y recuperación

Pasaron 1.754 pruebas en 104 archivos de backend, el typecheck y las 15 pruebas nuevas de calibración con Gemini simulado. Pasaron también las 62 pruebas anteriores de reutilización. El ejecutor cotejó el cuerpo exacto de cada petición archivada con el hash registrado en su recibo. Las cinco fuentes respondieron durante el preflight. Cuatro extracciones coincidieron con su cuerpo congelado. La ejecución usó los cinco cuerpos ya aprobados.

La ficha JSON conserva las configuraciones y métricas por llamada, los resultados editoriales y los hashes. El archivo privado guarda los siete recibos, seis salidas, las copias de código, peticiones y referencias y la versión previa de este documento. [Ficha de parámetros y resultados](calibration/analysis-v131.json).

El siguiente ajuste es compactar el JSON profundo dentro del perfil de 2.200 tokens. Se priorizan claims concisos en cadenas, límites concretos y referencias mediante los campos previstos. Revuelta profundo ofrece un ejemplo observable de campos duplicados en los claims. El recibo de Economía profundo permite medir la saturación y carece de contenido completo para identificar qué parte produjo el exceso. También quedan pendientes la atribución audiovisual a nivel de claim y el descarte de créditos y subordinadas sin antecedente al seleccionar citas. La siguiente comparación debe registrar las siete salidas de su propia receta antes de evaluar si procede la revisión humana.
