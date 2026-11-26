# Calibración 1.3.2 del Hito 4

Ensayo autorizado el 23 de noviembre de 2026. Reutiliza las cinco noticias congeladas y la rúbrica editorial de la 1.3.1. Tras registrar este ensayo, las siguientes calibraciones se aplazan hasta disponer de un historial más amplio de noticias en la base de datos. [Ajustes 1.3.2](hito4-editorial-v132.md) · [Calibración anterior](hito4-calibration-v131.md).

## Protocolo del ensayo

| Parámetro | Valor previsto |
| --- | --- |
| Modelo y versión de ficha | `gemini-2.5-flash`, ficha `001` |
| Prompt, resolución y catálogo | `1.3.2`, `source-spans-v1` y `sentence-clause-v3` |
| Generación | Temperatura 0, un candidato, razonamiento 0, sin reintentos ni reparaciones |
| Salida máxima | 1.600 tokens estándar y 2.200 tokens en profundo |
| Entrada | Mismo texto congelado, `textSource: direct_html_probe` e `inputQuality: unknown` |
| Orden | Revuelta estándar, Economía estándar, Robots estándar, Valencia estándar, Peinado estándar, Revuelta profundo y Economía profundo |
| Reserva | Hasta 0,349408 € para generación de este lote, dentro del límite acumulado de 4 € |

Se comprueban la ficha y el acceso público antes del lote. Se mantiene el cuerpo congelado para que las diferencias observadas sean comparables. La receta de preparación fija las huellas del código y de las siete solicitudes. El conjunto reservado permanece cerrado. [Parámetros y huellas](calibration/analysis-v132.json).

### Criterios de revisión

- Registrar por operación la terminación, los tokens y el JSON completo. Confirmar si Economía profundo termina dentro de 2.200 tokens y señalar cualquier desvío de los objetivos de tamaño.
- Examinar la atribución de las afirmaciones audiovisuales de Robots en la respuesta de Gemini y en la salida del adaptador. Conservar el alcance textual y la incertidumbre de la fuente.
- Verificar el literal de los fragmentos, su pertinencia y su contexto. Excluir créditos, rótulos de noticias relacionadas y fragmentos que pierdan la referencia necesaria.
- Puntuar de 0 a 2 la fidelidad del resumen, la atribución y modalidad, la evidencia literal y pertinente, las voces editoriales y los límites. Se requieren 8/10, todas las dimensiones por encima de 0 y cero errores críticos. La valoración del lote es provisional hasta la revisión humana.

## Resultado

### Ejecución y comprobación técnica

Gemini completó **7 de 7 respuestas** con terminación `STOP`. El protocolo de evidencia se cumplió en **6 de 7**. Los 24 IDs devueltos apuntaban a fragmentos del catálogo. El adaptador reconstruyó **23 citas literales** en total, 17 indicadores y 6 citas profundas, contando apariciones. En Peinado descartó un indicador porque la explicación incorporaba comillas angulares. Conservó el titular y marcó el incumplimiento del protocolo.

| Caso | Terminación | Fragmentos del catálogo | Tokens de entrada | Salida usada / máxima | Palabras del resumen | Citas resultantes | Protocolo |
| --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| Revuelta estándar | STOP | 21 | 5736 | 865/1600 | 65 | 3 | Cumple |
| Economía estándar | STOP | 34 | 6926 | 924/1600 | 70 | 3 | Cumple |
| Robots estándar | STOP | 16 | 5766 | 719/1600 | 72 → 42 | 0 | Cumple |
| Valencia estándar | STOP | 66 | 9749 | 1089/1600 | 75 | 4 | Cumple |
| Peinado estándar | STOP | 34 | 7996 | 975/1600 | 92 | 1 | Incumple |
| Revuelta profundo | STOP | 21 | 4857 | 865/2200 | 57 | 6 | Cumple |
| Economía profundo | STOP | 34 | 6047 | 867/2200 | 65 | 6 | Cumple |

La tabla muestra el tamaño recibido y, cuando cambia, el que entrega el adaptador. Los 53.381 tokens se reparten en 47.077 de entrada y 6.304 de salida, con 0 de razonamiento. Se verificaron la ficha `001`, el perfil de las siete peticiones y las huellas de solicitudes, entradas y código. Las cinco comprobaciones de acceso público obtuvieron HTTP 200 y coincidencia de título. Cuatro extracciones coincidieron con el cuerpo congelado. La de Peinado difería, como en 1.3.1, y se conservó el cuerpo congelado. La completitud de los cuerpos queda sin confirmar.

### Comportamiento del modo profundo

Economía profundo cerró en **867/2.200 tokens**. En la 1.3.1 alcanzó 2.200 y dejó el JSON incompleto. Revuelta profundo completó el JSON en 865 tokens, frente a 1.855 en 1.3.1. Los dos resultados conservaron cuatro afirmaciones en cadenas planas, tres citas profundas y las secciones de límites y riesgos. Revuelta quedó en 57 palabras de las 60–80 solicitadas. Las explicaciones de análisis superaron 120 caracteres en ambos casos, con 155 y 227. El archivo saneado excluye `factCheck.reasoning`.

En ambos análisis profundos Gemini devolvió fiabilidad 2 y trazabilidad 1 en el rango de producto de 0 a 100. Tras el cálculo del adaptador quedaron en 1/0 para Revuelta y 5/6 para Economía. Se registran como una observación de coherencia para la próxima muestra. En Robots el filtro dejó el resumen en 42 palabras y el indicador de longitud del informe conservó las 72 de la salida original.

### Revisión editorial provisional

**1 de 7 casos cumple.** El vector sigue el orden del protocolo. Se puntuaron el JSON de Gemini y la salida del adaptador con la misma rúbrica. La revisión humana queda pendiente.

| Caso | Dimensiones | Total | Resultado | Hallazgo |
| --- | --- | ---: | --- | --- |
| Revuelta estándar | 1 / 1 / 2 / 2 / 1 | 7/10 | Incumple | Convierte la emisión de ese jueves en una pauta de los jueves y deja sin atribuir el resultado de audiencia. Los tres indicadores reproducen valoraciones del narrador y excluyen créditos y rótulos. |
| Economía estándar | 1 / 1 / 1 / 2 / 1 | 6/10 | Incumple | Distingue crecimiento e inflación, pero el resumen pierde el matiz «en torno al 2 %» y desplaza al pasado la valoración de la tesis anterior. Un fragmento cortado deja sin respaldo la interpretación de que el autor presenta su enfoque como la solución. |
| Robots estándar | 1 / 0 / 0 / 1 / 1 | 3/10 | Crítico | Gemini presenta la demostración como auténtica sin atribuir la valoración al comentarista. El adaptador retira esa frase del resumen y muestra el aviso de alcance textual. Conserva dos afirmaciones sobre el vídeo sin atribución explícita. Mantiene la cautela sobre el modelo G1 y la previsión de ventas. |
| Valencia estándar | 2 / 1 / 1 / 1 / 1 | 6/10 | Incumple | Conserva el 85–84, los tiros decisivos, la cercanía al playoff y el dato del capitán. Atribuye a la afición una valoración del cronista. El fragmento del cuarto indicador termina antes de la diferencia de faltas que menciona su explicación. |
| Peinado estándar | 1 / 0 / 1 / 1 / 1 | 4/10 | Crítico | Conserva el trámite y la denegación previa. El resumen y una afirmación presuponen viajes a varios países, que el texto presenta como posibles. El indicador descartado pretendía ilustrar un reproche expresamente atribuido al juez. |
| Revuelta profundo | 1 / 1 / 1 / 2 / 2 | 7/10 | Incumple | El resumen atribuye al artículo la valoración positiva y conserva los límites de audiencia y contraste. Las afirmaciones vuelven a generalizar la programación y pierden atribución. Las tres citas son literales, con referencias poco informativas al leerse aisladas. |
| Economía profundo | 2 / 2 / 1 / 2 / 1 | 8/10 | Cumple | Mantiene la explicación como tesis del autor, con la causalidad en términos condicionales. Las citas son literales y dejan sin ejemplo el mecanismo por préstamos y el freno del endeudamiento. El límite sobre contraste externo es genérico y los riesgos son pertinentes. |

La 1.3.1 tuvo dos conformes entre seis salidas evaluables. Se registran las rondas por separado. En la 1.3.2 dejaron de aparecer el crédito con barra de Valencia y la relativa sin antecedente de Revuelta que se habían observado antes. Aún aparecen selecciones terminadas en coma y citas que solo respaldan parte de la explicación.

### Presupuesto y evidencia

La reserva de las siete llamadas fue **0,349408 €**. El acumulado queda en **3,196341 €** de 4 €, con **0,803659 €** disponibles. La facturación del proveedor queda sin confirmar. Se confirmó la correspondencia de las siete recepciones con las reservas del registro. Pasaron **80 pruebas locales** del harness de reutilización y calibración, incluidas tres nuevas para el ejecutor. [Resultados y parámetros efectivos](calibration/results-v132.json).

El expediente local `tmp/v1-reuse/v1-news-snapshot-20261115-v1/current-access-v1/current-editorial-compact-20261123-v8/` contiene la receta, las siete solicitudes, sus recibos, las salidas del adaptador y `technical-checks.json`. Configuración, resultados y observaciones por caso quedan en la ficha de resultados. La prueba usó el cliente de Gemini y el adaptador. La comprobación desde la interfaz y la persistencia en la aplicación forman parte del guion local.

### Continuación del Hito 4

La próxima fase de trabajo es completar los recorridos de uso en local con noticias, persistencia, caché por versión, permisos, MBA y Observer. Las siguientes calibraciones se retoman con un historial más amplio en la base de datos. La validación editorial reservada permanece cerrada. La aceptación de uso y el cierre del Hito 4 quedan pendientes. [Roadmap 2.0](roadmap-v2.0.md) · [Registro de deuda](technical-debt.md).
