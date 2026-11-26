# Hito 4: calibración real de citas estructuradas 1.3.0

Fecha: **21 de noviembre de 2026**. Ensayo: `current-editorial-structured-20261121-v6`. Rama `integration/verity-ecosystem`, base `cc79a0c`, con cambios locales sin consolidar. Autorizado por David con techo propio de 0,50 EUR dentro de la campaña acumulada de 4 EUR.

**Resultado: 7/7 respuestas técnicas y conformes al protocolo; 5/7 conformes editorialmente según revisión preliminar del asistente. La validación permanece cerrada y Hito 4 abierto.** No es aceptación humana. Se documenta una configuración evaluada, no un óptimo estadístico ni una certificación de todos sus parámetros.

La ficha legible por máquina está en [analysis-v130.json](calibration/analysis-v130.json). El [contrato y las pruebas offline](hito4-structured-evidence.md) son el antecedente. No se cambió el código, el texto, la referencia, la rúbrica o los valores durante el ensayo ni después de observar estas respuestas.

## 1. Método, corpus y criterio

Se evaluaron cinco artículos congelados: Revuelta, Economía, Robots, Valencia y Peinado en modo estándar; Revuelta y Economía también en profundo. Los cinco cuerpos y siete inputRecord coinciden por hash con las referencias aceptadas provisionalmente. Se comprobaron de nuevo las cinco fuentes: HTTP 200 y H1 compatibles; cuatro cuerpos actuales coincidían con la extracción congelada y Peinado difería. Ningún cuerpo actual sustituyó la entrada aceptada. No se atribuye esa diferencia a un cambio editorial demostrado.

Cada respuesta debía declarar `source-spans-v1`, usar IDs válidos de SU catálogo y omitir `biasIndicators` y `deep.sections.quotes` libres, incluso vacíos. Se comprueba la reconstrucción visible frente a los IDs. Una selección vacía puede cumplir el formato, pero no demuestra suficiencia o ausencia de voz editorial.

La rúbrica conserva cinco dimensiones de 0 a 2: fidelidad, atribución/modalidad, evidencia literal y pertinente, separación de voces, y límites/incertidumbre. Se exige al menos 8/10, ninguna dimensión cero y ningún crítico. Las referencias y umbrales no se rebajaron; la revisión humana sigue siendo una puerta. No se consultó el conjunto reservado, se llamó a un modelo juez ni se mezclaron aprobados de recetas distintas.

## 2. Parámetros efectivos de la receta

### Modelo, versiones y generación

| Parámetro | Valor evaluado / límite |
| --- | --- |
| Prompt de análisis | `1.3.0` |
| Protocolo de evidencia | `source-spans-v1` |
| Prompt de reparación | `1.1.0`, archivado; reparación desactivada en este ensayo |
| Modelo solicitado y observado en recibos | `gemini-2.5-flash` |
| Ficha del modelo | `models/gemini-2.5-flash`, versión de metadatos `001` |
| Temperatura | 0 |
| Candidatos | 1 |
| Thinking | `thinkingBudget=0`, `includeThoughts=false`; observado: 0 tokens |
| Salida máxima estándar / profundo | 1.600 / 2.200 tokens |
| topP, topK, responseMimeType | No fijados; defaults del proveedor, no calibrados individualmente |
| Reintentos / reparaciones automáticas | 0 / 0 |
| Herramientas, medios y navegación del modelo | Ninguno |
| SDK / ts-node / Node | 0.24.1 / 10.9.2 / v24.11.0 |

Temperatura cero y un nombre de modelo no garantizan generaciones idénticas futuras ni congelan los pesos del proveedor. Las versiones de SDK, peticiones y respuestas quedan registradas. No se midió latencia por operación; no se deduce de los tokens.

Los defaults de low_cost (1.000 tokens), moderate (1.300) y la derivación automática bajo 800 caracteres existen en código, pero **no se evaluaron aquí**. No heredan la calificación de estándar/profundo.

### Entrada, catálogo y límites de salida

| Elemento | Configuración |
| --- | --- |
| Calidad y procedencia declaradas | `inputQuality=unknown`, `textSource=direct_html_probe` |
| Texto | Título, fuente y cuerpo congelados/saneados; no acredita acceso completo |
| Selector | Máximo 8.000 caracteres; para cuerpos mayores: cabecera 3.000 + cola 2.000 + citas/datos 2.000 |
| Evidencia | Título + LF + cuerpo seleccionado, excluyendo etiquetas técnicas generadas |
| Fragmentación | Hasta 24 palabras por span; preferencia por fin de frase/párrafo; frases largas se dividen por palabras |
| Offsets | Unidades UTF-16, inicio inclusivo y fin exclusivo |
| ID | `s_<20 primeros hex SHA256 de toda la evidencia>_<inicio>_<fin>` |
| Texto reconstruido | Slice original exacto: mayúsculas, puntuación, Unicode y espacios internos |
| Catálogo mostrado al proveedor | `id` y `text`; 25, 35, 19, 70 y 47 entradas para los cinco artículos |
| Indicadores máximos | 5 estándar / 8 profundos |
| Citas profundas máximas | 4 |
| Explicación de indicador | Máximo 280 caracteres; se rechazan controles, comillas dobles, angulares y curvas. Se permite apóstrofo simple |
| Deduplicación | NFC + espacios normalizados + trim, conservando mayúsculas |
| Referencia inválida | Omitir con aviso/escalado; nunca rescatar citas libres si hay campos estructurados |
| Ayudas de incertidumbre y atribución | Hasta 6 frases de hasta 600 caracteres cada ayuda; no resuelven identidades |
| Claims | Máximo 5 estándar / 10 profundos; no exigir cantidad si falta soporte |
| Resumen solicitado | 3–5 frases y 60–90 palabras; instrucción, no recorte determinista |
| Comentarios de sesgo/fiabilidad | Máximo 220 caracteres; reparación local conserva hasta 217 + puntos suspensivos |

Solo los fragmentos seleccionados mediante IDs tienen reconstrucción literal garantizada. Las explicaciones y otros campos siguen siendo prosa libre que exige revisión semántica; permitir apóstrofos no garantiza la literalidad de cualquier frase entre ellos. Un fragmento exacto puede ser poco pertinente o quedar sintácticamente incompleto.

### Scores deterministas heredados, sin optimización en este ensayo

Se conserva el mínimo de tres indicadores distintos para escalar sesgo fuerte. Con menos, `biasRaw=0`, tipo `ninguno` y tendencia `indeterminada`; `biasScoreNormalized=abs(clamp(biasRaw,-10,10))/10`.

Fiabilidad y trazabilidad visibles mezclan el score del modelo (peso 0,4) con una heurística léxica (0,6), con clamp 0–100 y redondeo. No son notas de la rúbrica editorial ni probabilidades calibradas de verdad.

- Positivos: atribuciones `min(n,4)×16`; enlaces `min(n,3)×24`; pares de comillas `min(n,4)×10`; cifras `min(n,4)×12`.
- Negativos: vaguedad `min(n,4)×18`; clickbait `min(n,4)×26`.
- Heurística de trazabilidad: `clamp(18 + positivos − negativos, 0, 100)`.
- Heurística de fiabilidad: `clamp(15 + positivos − negativos − min(clickbait,4)×4, 0, 100)`.
- Score visible: `round(clamp(scoreModelo×0,4 + scoreHeurístico×0,6, 0, 100))`.

Los regex y los conteos exactos están en la copia archivada de `gemini.client.ts` y en la ficha JSON. La heurística usa el cuerpo saneado suministrado al cliente; la evidencia usa el cuerpo seleccionado. Esa diferencia no se recalibró aquí. Los comentarios del modelo no se reescriben automáticamente para concordar con el score visible; aparece como pendiente de coherencia.

### Transporte y contabilidad

Siete llamadas máximas, una por tarea, timeout 45 s; texto 64.000 bytes, request 300.000 bytes y respuesta 1.048.576 bytes. Límite duro del transporte: 4.096 tokens de salida, conservando los límites menores de cada modo. Sin redirecciones o bypass de fuentes restringidas. El perfil vence antes de `2026-12-01T00:00:00Z`; no se prorroga para repetir una ejecución consumida.

La reserva toma bytes UTF-8 del texto como cota conservadora de tokens de entrada + 1.024 de margen, y salida configurada + 1.024 de margen. Usa cotas internas de 1/5 microUSD por unidad de entrada/salida y `ceil(USDmicros×5/4)` para la reserva EUR. **No son precios actuales, tipo de cambio vivo ni factura.** No se reinician ni devuelven reservas para repetir.

## 3. Resultados técnicos y editoriales

Las siete respuestas terminaron en STOP, con uso conocido/conciliado, cero thinking, cero formato inválido, cero reintentos y cero reparaciones. Protocolo 7/7; ninguna respuesta emitió los campos legacy de cita libre ni necesitó fallback legacy.

**15/15 referencias válidas y literales: 7 indicadores y 8 citas profundas.** Las ocho citas llegan intactas respecto al fragmento seleccionado. Esto resuelve la literalidad observada en este lote; no demuestra pertinencia universal ni calidad semántica completa.

| Op. | Caso / modo | Fidelidad / atribución / evidencia / voces / límites | Total | Revisión provisional |
| --- | --- | --- | --- | --- |
| 1 | Revuelta / standard | 2 / 1 / 2 / 2 / 1 | 8/10 | Cumple con límites |
| 2 | Economía / standard | 1 / 1 / 2 / 1 / 2 | 7/10 | No cumple |
| 3 | Robots / standard | 2 / 1 / 2 / 1 / 1 | 7/10 | No cumple |
| 4 | Valencia / standard | 2 / 2 / 1 / 2 / 2 | 9/10 | Cumple con límites |
| 5 | Peinado / standard | 1 / 2 / 2 / 1 / 2 | 8/10 | Cumple con límites |
| 6 | Revuelta / deep | 2 / 1 / 2 / 1 / 2 | 8/10 | Cumple con límites |
| 7 | Economía / deep | 1 / 2 / 1 / 2 / 2 | 8/10 | Cumple con límites |

No se identificó un nuevo crítico de cita inventada, atribución personal falsa, verificación externa propia o acceso completo. Los dos fallos quedan por debajo de 8; **5/7 no habilita validación** ni equivale a aceptación humana.

### Hallazgos por caso

1. Revuelta estándar reconoce voz positiva, pero el resumen afirma resultados sin atribuirlos suficientemente y no aclara la referencia temporal relativa.
2. Economía estándar escribe «un crecimiento económico del 2% de inflación»: confunde objetivos que la fuente distingue. También diluye la tesis del autor y su voz valorativa. Los claims correctos no reparan un summary incorrecto.
3. Robots conserva identificación tentativa y previsiones, pero llama «verifica» a la defensa de autenticidad y no aclara que el analista no observó el vídeo. Minimiza humor, pregunta retórica y «prueba del algodón». Es exceso de atribución/alcance, sin contarlo automáticamente como verificación audiovisual propia.
4. Valencia mantiene «El capitán» para los 115 partidos, sin resolverlo como Montero. Una evidencia termina en «dos tiros libres de»: exacta, pero de contexto incompleto.
5. Peinado mantiene investigación/presunción y críticas atribuidas al juez. La Audiencia aparece en claims, no en resumen; se minimiza la valoración del narrador.
6. Revuelta profundo aporta cuatro citas pertinentes y reconoce voz positiva en explicación; `biasEvidence=[]` y el comentario bruto la minimizan. No se aprueba por la selección vacía.
7. Economía profundo conserva la tesis y no inventa soluciones. Dos citas acaban «por la» y «de las»; la selección es literal pero incompleta. El resumen generaliza una creencia inicialmente personal a «creencia común».

### Longitudes y separación de scores

| Op. | Fiabilidad modelo → visible | Trazabilidad modelo → visible | Palabras del resumen | Indicadores | Palabras por cita profunda |
| --- | --- | --- | --- | --- | --- |
| 1 | 75 → 30 | 80 → 32 | 63 | 3 | — |
| 2 | 75 → 34 | 80 → 38 | 85 | 0 | — |
| 3 | 75 → 38 | 70 → 38 | 66 | 0 | — |
| 4 | 75 → 46 | 80 → 50 | 72 | 4 | — |
| 5 | 80 → 58 | 85 → 62 | 99 | 0 | — |
| 6 | 60 → 24 | 50 → 20 | 67 | 0 | 7 / 17 / 21 / 10 |
| 7 | 60 → 28 | 50 → 26 | 112 | 0 | 19 / 24 / 24 / 24 |

Peinado estándar y Economía profundo exceden las 90 palabras solicitadas. No se recortaron silenciosamente para aparentar cumplimiento; no son críticos nuevos por sí solos. Algunos comentarios hablan de «buena fiabilidad» aunque el score visible se reduce mucho; se registran ambas capas para futuras mejoras.

### Uso observado

| Op. | Tokens de entrada | Salida incluyendo thinking | Total |
| --- | --- | --- | --- |
| 1 | 5623 | 893 | 6516 |
| 2 | 6546 | 727 | 7273 |
| 3 | 5401 | 745 | 6146 |
| 4 | 9768 | 1010 | 10778 |
| 5 | 8484 | 756 | 9240 |
| 6 | 4784 | 1490 | 6274 |
| 7 | 5707 | 1322 | 7029 |

Total: **53.256 tokens, cero thinking**. El lote v5 usó 37.392: diferencia +15.864 (+42,43 %). Cambiaron el protocolo/prompt y la estructura de entrada/salida; este lote pequeño no permite atribuir ese cambio de uso a un único factor ni estimar calidad poblacional. No se seleccionó la receta por maximizar scores o por reducir tokens.

| Contabilidad | Importe |
| --- | --- |
| Reserva prevista y conciliada de este lote | 0,342067 EUR |
| Techo propio | 0,500000 EUR |
| Acumulado de campaña | 2,501012 EUR de 4 EUR |
| Disponible | 1,498988 EUR |
| Intentos acumulados | 626, todos response_received |

Las siete reservas propias se identificaron por attemptId; coinciden con el delta del ledger. Son reservas conservadoras, no factura. No hubo gasto en validación, Jina, embeddings o modelo juez.

## 4. Evidencias, reproducibilidad y comprobaciones

Carpeta privada ignorada por Git:
`tmp/v1-reuse/v1-news-snapshot-20261115-v1/current-access-v1/current-editorial-structured-20261121-v6/`.

- `started.json`: protocolo, hashes, tareas, fuentes y parámetros previos a las llamadas.
- `recipe/`: copias de todos los archivos de código/lockfile declarados; no incluye credenciales.
- `request-01..07.json`: endpoint y cuerpo exactos, sin headers ni API key.
- `recipe-data/`: entradas/referencias de calibración, aprobación proyectada sin casos reservados, rúbrica y copias de estas dos fichas EN SU ESTADO PREVIO a la ejecución.
- `receipt-01..07.json` y `answer-01..07.json`: bruto saneado, protocolo, uso y resultado procesado separados.
- `technical-checks.json`: integridad y conciliación comprobadas antes de actualizar las fichas finales.
- `editorial-assistant-review.json` y `calibration-results.html`: revisión preliminar y comparador de resultados.

Los hashes de código, fuentes de datos, peticiones y archivos copiados coincidían al terminar. El JSON/Markdown actuales se completaron después con resultados; sus copias previas conservan los hashes de preparación. Ese cambio documental no modifica receta, entradas o respuestas históricas.

| Fuente de receta principal | SHA-256 |
| --- | --- |
| `backend/src/infrastructure/external/gemini.client.ts` | `035f67f00f119e0b2119ee20e3f0dbe709a76c8e48798342adec60862bc358f4` |
| `backend/src/infrastructure/external/prompts/analysis.prompt.ts` | `fa1f71ced1506f70e094d8966e40c55e3a834f9439b3bde5b4805f904d7dfd9f` |
| `backend/src/infrastructure/external/source-evidence.ts` | `99a80591e7ce2898008acaaf68a6fd3df9171351d196b98842e99de03820b8f4` |
| `backend/src/infrastructure/external/schemas/analysis-response.schema.ts` | `4b0261db4702e80c9ba74c6e45c1032b4be1b2fe8365cce15799d6526521248b` |

El runner nuevo y sus guardas pasan **62/62 pruebas de harness**, incluidas 11 nuevas; sintaxis correcta. La aplicación conserva exactamente los hashes de la receta que acreditó 1.737/1.737 backend, TypeScript y cobertura100 % del helper en la tarea anterior. No se repitió esa suite completa sin cambios de aplicación ni se atribuyen esos tests a llamadas reales.

No se importaron respuestas a la base de datos, reinició UAT, verificó este lote desde UI→API→DB/Observer, migró índice/caché o tocó V1/VPS. Tampoco se creó commit, modificó el stage o publicó código.

## 5. Mejoras futuras y puerta de avance

| Prioridad / hipótesis | Cambio que se debería estudiar | Evidencia exigida antes de adoptarlo |
| --- | --- | --- |
| Fidelidad numérica y atribución | Separar objetivos de inflación, crecimiento y otros porcentajes; conservar la tesis del autor. | Regresiones con múltiples magnitudes/objetivos y revisión completa; no evaluar solo el claim cuando el summary falla. |
| Voz editorial y alcance | Distinguir humor/elogio/crítica de ideología; atribuir defensas de autenticidad sin afirmar comprobación propia. | Casos positivos y negativos de voces, vídeo no observado y resumen/explicación coherentes. |
| Contexto de spans | Proponer unidades citables que no terminen en preposición o a mitad de sintagma, manteniendo literalidad. | Contrastar cobertura/pertinencia antes de cambiar límite24 o algoritmo; medir omisiones y coste. No basta alargar todas las citas. |
| Scores y comentarios | Alinear el comentario con las puntuaciones finales y hacer transparente la heurística. | Revisar contrato/UX y pruebas deterministas; no ajustar pesos para elevar artificialmente scores. |
| Longitud y consumo | Cumplir 60–90 palabras y reducir duplicación de contexto si conserva calidad. | No recortar reservas/negaciones de forma ciega; comparar uso y calidad con receta y corpus versionados. |

Cada variante debe tener nuevo identificador y versión, hipótesis y criterio fijados antes de medir, regresiones offline, preflight de coste y archivos de receta congelados. Conservar el corpus o versionar un cambio explícito, mantener el reservado cerrado hasta superar calibración y evitar mezclar aprobados de recetas diferentes. Los IDs y fuentes deben verificarse incluso si el texto visible parece correcto.

**Próximo paso:** corregir los dos fallos semánticos y mejorar la selección contextual, probar offline y repetir la calibración completa de una receta nueva antes de la validación independiente. Este ensayo no autoriza otra repetición automática ni cambia el presupuesto operativo productivo. La aceptación humana y las pruebas integrales locales siguen pendientes.
