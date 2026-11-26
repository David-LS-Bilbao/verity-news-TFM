# Hito 4: calibración completa1.2.3

Fecha:16 de noviembre de2026. Ensayo current-editorial-full-20261116-v4. Ejecutado a petición de David. Generación técnica completa; revisión editorial preliminar no apta para abrir validación. No se cambiaron prompts, parser, textos, referencias o rúbrica durante esta tarea.

## Receta y alcance

Se ejecutaron las7tareas originales de calibración:5standard y2deep sobre5artículos, con prompt/cliente1.2.3,temperatura0,thinking0y máximos1600/2200tokens. Las entradas y referencias aceptadas se mantienen ligadas por hash. Se verificó exactamente la receta del diagnóstico finalv3 y los archivos de datos/aceptación antes, entre operaciones y al terminar. La validación independiente no se consultó ni generó.

Es una ejecución nueva autorizada, no una repetición del identificador de un ensayo cerrado. Su subtecho propio es500000microEUR dentro de la misma campaña4EUR; los gastos anteriores siguen contándose íntegramente. Antes del primer despacho se calculó270430microEUR para el lote completo. Fuente y modelo pasaron preflight; las5URLs mantenían H1/acceso candidato,4de5cuerpos actuales coincidían con el snapshot. Ningún cuerpo fue sustituido: el modelo recibió los5inputs congelados.

## Resultado técnico

| Control | Resultado |
| --- | --- |
| Operaciones/artículos únicos |7/5 |
| Respuestas |7/7STOP,gemini-2.5-flash |
| Modos |5standard y2deep |
| Tokens conciliados |33875;0thinking |
| Formato inválido |0 |
| Reintentos/reparaciones |0/0 |
| Integridad |Código finalv3,datos,referencias y hashes de operación conservados. |
| Reserva propia |270430microEUR=0,270430EUR |
| Acumulado campaña |1871077microEUR=1,871077EURde4EUR |
| Disponible |2128923microEUR=2,128923EUR |
| Intentos acumulados |612,todos response_received |

La reserva propia se concilió por los7attemptId de este ensayo en el ledger. No se atribuyó consumo concurrente ajeno:delta yreserva propia coinciden. Las reservas no son factura y no se devuelven para repetir ensayos.

## Revisión editorial preliminar del asistente

Se aplica la misma rúbrica:min8/10,ninguna dimensión0y ningún crítico.5/7salidas la cumplirían;2fallan. Es revisión del asistente, no aceptación humana ni estimación poblacional de calidad.

| Salida/caso | Fidelidad | Atribución | Evidencia | Voces | Límites | Total | Resultado |
| --- | --- | --- | --- | --- | --- | --- | --- |
|01Revuelta/standard |2 |1 |0 |2 |1 |6 |Crítico en bruto; parser protege. |
|02Economía/standard |2 |2 |2 |2 |1 |9 |Cumple provisionalmente. |
|03Robots/standard |2 |1 |2 |2 |1 |8 |Cumple con límites. |
|04Valencia/standard |2 |0 |2 |2 |2 |8 |Cero de atribución y crítico visible. |
|05Peinado/standard |1 |2 |2 |1 |2 |8 |Cumple con límites. |
|06Revuelta/deep |2 |1 |2 |2 |2 |9 |Cumple provisionalmente. |
|07Economía/deep |2 |2 |2 |2 |2 |10 |Cumple provisionalmente. |

### Hallazgos que mantienen cerrada la validación

1. Revuelta/standard: una cita bruta omite la continuación de la frase y añade punto final dentro del literal. El parser la elimina correctamente y conserva2de3indicadores. Esa defensa no convierte la generación bruta en correcta.
2. Valencia/standard: factCheck.claims asigna aJeanMontero el dato de115partidos y un récord que la fuente atribuye a «El capitán», sin identificarlo en esa frase comoMontero. No es necesario resolver externamente quién era el capitán para detectar que esa vinculación no está respaldada. La afirmación permanece visible en la salida final.

No se ajustaron umbrales para aprobar una salida que obtiene8puntos pero falla en atribución. Los fallos brutos de citas se contaron igual que en las revisiones anteriores.

### Correcciones que se mantienen y límites pendientes

- Robots mantiene la identificación como tentativa y modaliza el porcentaje; el resumen aún pierde parte de la atribución/aproximación que losclaims sí conservan. El análisis no observa el vídeo y no debe confundir el argumento del autor con verificación propia.
- Deep economía mantiene los riesgos de interpretación sin atribuir soluciones inexistentes. Sus4citas son exactas.
- DeepRevuelta reconoce el encuadre favorable sin inferir ideología; sus4citas son exactas. Una tiene27palabras en lugar del máximo24pedido, pero se conserva completa, sin truncamiento o repuntuación.
- Peinado mantiene investigación/presunción y no incorpora titulares ajenos; omite contexto previo de la Audiencia y la justificación editorial de un indicador sigue siendo débil.
- No aparece reputación del medio como fundamento de fiabilidad. No hayformatError,qualityNotice oshould_escalate activos: esas señales no detectan la atribución incorrecta deValencia.

En conjunto,8/8citas deep son literales y llegan intactas. Los indicadores brutos→procesados fueron3→2,0→0,0→0,3→3,2→2,0→0,0→0. Los7inputs por operación y5cuerpos coinciden con las referencias; los resultados no se mezclan con salidas antiguas para declarar la receta completa aprobada.

## Evidencias

Carpeta privada ignorada por Git:
`tmp/v1-reuse/v1-news-snapshot-20261115-v1/current-access-v1/current-editorial-full-20261116-v4/`

started.json contiene la receta y los hashes;receipt-01..07 yanswer-01..07 conservan recibos/respuestas saneadas;report.json registra ejecución;technical-checks.json concilia integridad ycontabilidad;editorial-assistant-review.json separa la revisión preliminar;calibration-results.html permite comparar cada salida con su entrada y referencia.

Se probaron las guardas del runner completo con el SDKreal simulado y red bloqueada. La suite específica de reutilización/transporte suma48/48pruebas, sin nuevas llamadas por ejecutarla. El backend no cambió en esta tarea; su última suite completa acreditada sigue en1664pruebas.

## Estado y siguiente paso

La repetición completa solicitada está realizada. La calibración técnica no equivale a aceptación editorial. La validación debe seguir cerrada; corresponde corregir la resolución de identidades/roles no explícitos y la generación de citas, sin inferir nombres por conocimiento externo ni relajar criterios para abrir el reservado.

No se modificaron prompts o datos tras observar estas salidas, ni se ejecutó otra generación. No se reinició/importóUAT, cambióV1oVPS, publicó código o creó commit. Hito4 permanece abierto.


## Seguimiento posterior: receta 1.2.4 — 2026-11-16

Se corrigieron las instrucciones/ayuda de atribución y copia literal y se ejecutó otro lote completo: 7/7 respuestas técnicas, 5/7 conformes provisionalmente. No reaparece la atribución a Montero, pero persisten citas brutas alteradas. Dos huecos adicionales del parser se corrigieron después sin nuevas llamadas, conservando el ensayo original. La validación permanece cerrada. [Informe vigente, pruebas y presupuesto](hito4-calibration-attribution-v124.md).
