# Deuda técnica y bloqueos de entrega

**Seguimiento del 9 de diciembre de 2026:** [revisión V2-05](hito5-candidate-local-review-2026-12-09.md). Los nuevos avisos de `websocket-driver` y `cross-spawn` se han corregido en los locks revisados: `npm audit --omit=dev` reporta cero críticos y cero altos en ambos backends y MBA frontend; Verity frontend conserva el alto transitivo de gRPC. Su exclusión de la imagen `standalone` local se comprobó otra vez, pero TD-DEP-001 requiere revisión del artefacto final y decisión explícita. TD-OPS-001/002 y las puertas RAG y editoriales descritas abajo permanecen abiertas. La atestación RAG vigente conserva 20/22 fuentes idénticas y delimita los parches exactos de dependencias; los 21/22 citados más abajo corresponden a la auditoría inicial del 30 de noviembre.

Registro actualizado: 2026-11-30. Hito 3 permanece cerrado técnicamente según el [expediente](hito3-closure.md) y Hito 4 se cerró en su alcance de uso local según el [informe de interfaz](hito4-ui-validation.md). Las deudas distinguen esas evidencias de aceptación de candidata y activación productiva; ninguna aprobación permite repetir ensayos consumidos o reiniciar el techo acumulado de 4 EUR.

**Decisión vigente sobre calidad editorial.** David aceptó provisionalmente los hallazgos de la receta 1.3.2 y aplazó nuevas calibraciones hasta contar con más noticias y uso en despliegue controlado. Esto permite cerrar la ronda local de Hito 4, pero la candidata debe presentar esos hallazgos y su alcance sin anunciar calidad editorial ya validada. Las notas históricas fechadas más abajo describen las puertas que regían cuando se escribieron.

**Reproducibilidad RAG en V2-05.** El sembrado offline del 26 de noviembre detectó un hash distinto del archivado en Hito 3 y usó datos sintéticos mínimos. La [auditoría del 30 de noviembre](hito5-rag-provenance.md) atribuye la diferencia solo a una clase de error añadida para el análisis editorial: los otros 21 archivos del manifiesto son idénticos y el descriptor RAG no cambió. La evidencia histórica es compatible en ese alcance; el guard de replay original sigue cerrado y no se declara replay SQL nuevo. Cualquier cambio posterior en fuentes cualificadas exige repetir el control y revisar si requiere una cualificación nueva.

| ID | Estado / prioridad | Bloquea | Responsable / objetivo |
| --- | --- | --- | --- |
| TD-RAG-001 | Cierre técnico local acreditado; aceptación factual/productiva pendiente | Declarar calidad poblacional o activar producto sin revisión. | Desarrollo Verity, sin asignación individual; antes de publicar ese RAG. |
| TD-RAG-002 | Cierre técnico local acreditado; migración/corte productivos pendientes, P1 de entrega | Declarar búsqueda/RAG listos para producción. | Desarrollo Verity, sin asignación individual; antes de la entrega final de RAG. |
| TD-OPS-001 | Abierta, P1 | Certificar o activar retención efectiva de observabilidad. | Desarrollo/operación; antes de su activación productiva. |
| TD-OPS-002 | Abierta, P1 | Habilitar IA compartida de pago con techo monetario global. | Desarrollo/operación y presupuesto de David; antes de habilitar ese consumo. |
| TD-OPS-003 | Abierta, P2; destino actual preparado | Automatizar/verificar ACL NTFS en destinos alternativos de copias antes de admitirlos. | Operación; antes de habilitar cambio de destino desde UI o usar otra ruta. |
| TD-ADM-001 | Abierta, P2; delegación denegada mientras falte TOTP | Verificar enrolamiento y prueba real TOTP antes de delegación administrativa amplia. | ADM C/F, entorno controlado; sin activar SMS/facturación por inferencia. |
| TD-ADM-002 | Abierta, P2; escrituras fallan cerradas | Preparar recuperación privilegiada auditada de una operación incierta sin repetir SDK o borrar intención. | Antes de habilitación operativa amplia; nunca liberar barrera por antigüedad. |
| TD-ADM-003 | Abierta, 15 de diciembre de 2026 | Respaldo y recuperación del registro de políticas y mantenimiento local de E. | Antes de depender de una restauración completa del perfil o alcanzar el límite de operaciones. |
| TD-ADM-004 | Cierre técnico local · 18 de diciembre de 2026 | [Privacidad del panel](../v2-admin-dashboard/package-f-privacy-audit.md) en registros, errores y motivos. | Mantener la regresión de F-01 a F-03 sobre el commit definitivo. |
| TD-ADM-005 | Aplazada por David el 20 de diciembre de 2026 | Verificar V2 y su panel en dispositivos físicos. | Tras el primer despliegue controlado de V2. Mantener pruebas locales de navegador y emulación. |
| TD-ADM-006 | Abierta, P2 con mitigación en pruebas aisladas | [Sesiones en pestañas y tiempos de Firefox](../v2-admin-dashboard/package-f-final.md). | Repetir bajo concurrencia en fase 8 y con Google antes de liberar V2. |
| TD-RSS-001 | Cierre técnico local con corpus estable, 9 de diciembre | Repetir regresión sobre la candidata final. | Desarrollo Verity; evidencia en fase 2. |
| TD-RSS-003 | Abierta, 15 de diciembre de 2026 | Descubrimiento asistido de RSS fuera de catálogo en Verity y MBA. | Al habilitar la IA en la campaña local, antes de liberar la búsqueda asistida. |
| TD-RSS-002 | Pendiente, validación de concurrencia | Acreditar continuidad si cambia el catálogo entre páginas. | Desarrollo Verity; diseño y ensayo en fase 8. |

## TD-RAG-001 — contadores del proveedor

Antecedente: una propuesta obtuvo HTTP200/STOP y JSON analizable, pero se rechazó usageMetadata sin conservar sus contadores. El nuevo diagnóstico autorizado identificó prompt449+candidates36+thoughts2=total487 pese a thinkingBudget0; su rechazo V2 se conserva. La V3 cuenta toda la salida facturable dentro del mismo techo, exige totales exactos y registra la desviación. Un diagnóstico nuevo y64 casos de calibración reales superan el protocolo; ambos candidatos16/16 positivos y16/16 negativas, sin reservado evaluado ni selección/activación. [Resultado vigente](phase3-evidence-v3-results.md). El fallo contable está corregido; la validación independiente y revisión factual antes de activación permanecen ligadas a D3/TD-RAG-002. [Antecedente histórico](phase3-evidence-diagnostic-results.md).

Mitigación: prototipo de evidencia sin rutas ni activación en el producto; límites y estados de abstención/indisponibilidad conservados. No seleccionar modelo, puntuar reservado o reintentar ensayos cerrados.

Cierre: evidencia saneada que identifique la incompatibilidad mediante un protocolo autorizado; corrección real sin consumo implícito; regresión de límites/formatos y evaluación real versionada de evidencia/abstención. Los tests simulados no cierran calidad. Toda llamada nueva requiere presupuesto propio.

## TD-RAG-002 — embeddings soportados y migración evaluada

La composición local utiliza001/768/L2 con índice paralelo y frases verificadas; el modo predeterminado quedaoff y no recurre al modelo retirado. La columna y adaptadores legacy se conservan aislados. El antiguo ensayo de umbral no resolvió recuperación/abstención, y se mantiene como antecedente; la evidencia vigente separa recuperación temática y verificación factual. [Diagnóstico](phase3-readiness.md), [resultado](phase3-validation-results.md) y [migración pendiente](../../adrs/ADR-002-embedding-migration-draft.md).

Mitigación: no mezclar espacios, reindexar ni declarar RAG listo para producción. La indisponibilidad debe seguir siendo explícita.

Cierre: modelo soportado elegido con evaluación y referencia revisada; espacio y recetas identificados; índice paralelo y backfill reanudable probados en datos aislados; compatibilidad, corte y retorno comprobados; activación y validación integrada autorizadas. AC01/AC12 y D3 siguen abiertos.

## TD-RSS-001 — consistencia de paginación general

Detectada por revisión de código el 9 de diciembre de 2026 durante la corrección de pertenencias múltiples. `findAll` intercala fuentes solo en `offset=0` y utiliza orden cronológico normal en páginas posteriores. Ese cambio de secuencia puede repetir noticias y omitir otras aunque el frontend descarte IDs duplicados. La nueva unión Ciencia/Tecnología utiliza un orden estable y tiene evidencia de páginas sin intersección; las vistas generales conservan la estrategia previa y necesitan su propia reproducción y corrección.

Cierre técnico local acreditado: secuencia SQL única antes de paginar; 146 noticias de cuatro medios con empates, tamaños 7/20/37/100 y cobertura completa; Local y favoritos A/B comprobados en PostgreSQL/controlador. La sesión de 117 noticias pasó de diez repeticiones/omisiones a cero, confirmadas por API y desplazamiento infinito en escritorio y móvil. 1.816 pruebas unitarias, tipos y regresión de categorías superados. Datos y cuentas preservados. La evidencia y sus límites están en el [avance de fase 2](../v2-local-validation/phase2-progress.md). Pendiente repetir sobre el SHA final de la candidata.

## TD-RSS-003 — descubrimiento asistido de medios fuera de catálogo

David solicita retomarlo al activar la IA. La [búsqueda de D](../v2-admin-dashboard/package-d-contract.md#buscar-un-rss-por-nombre) sigue en modo catálogo. Activar un proveedor o disponer de saldo no autoriza automáticamente una consulta.

- Cuando falten resultados, ofrecer una acción explícita de búsqueda con IA por nombre o dominio, compartida entre el menú lateral, el explorador y administración. No enviar ubicación, credenciales ni datos de cuenta. Mantener el camino sin IA y el alta manual.
- Comprobar permiso, cuota, pausa y reserva previa dentro de los 4 EUR acumulados. Registrar modelo, versión, coste y resultado saneado en Observer. Tratar entrada y salida como datos no confiables. No dar al modelo acceso de red libre.
- Verificar la atribución al medio y validar la URL propuesta con el lector protegido, incluyendo DNS, redirecciones, tamaño y formato RSS/Atom. No reintroducir fuentes pausadas, duplicadas o sustituidas. Exigir selección del lector o confirmación administrativa auditada según destino.
- Cierre con casos de medio ausente, homónimos, propuesta inventada, inyección de instrucciones, URL interna, duplicado, IA apagada, pausa, falta de saldo y error del proveedor. Conservar evidencia de coste, aciertos y abstenciones. No confundir una propuesta con una fuente verificada.

## TD-RSS-002 — continuidad durante cambios del catálogo

La secuencia determinista con OFFSET garantiza el recorrido del corpus estable evaluado. Una inserción o borrado entre páginas puede desplazar posiciones y cambiar la prioridad de medios. El ensayo de TD-RSS-001 no cubre esa situación. Antes de certificar concurrencia en fase 8, acordar un snapshot/cursor o un comportamiento explícito de actualización de lista y ensayarlo con ingestas/borrados entre peticiones, sin mezclar datos de usuarios ni duplicar noticias. Los jobs de la sesión UAT actual siguen apagados; esta limitación permanece visible hasta su resolución o decisión de producto.

## Continuación acordada

Se avanza en fase 4, navegación y lectura MBA, con contratos y datos separados. Estos bloqueos se revisarán antes de certificar RAG y la entrega final; no desaparecen por cerrar MBA, compilar o pasar tests. D4 y el alcance local de Firebase real ya tienen evidencia; RAG, operación efectiva, aceptación conjunta y CI remoto conservan sus pendientes según el [roadmap v2.0](roadmap-v2.0.md). Sin fecha de calendario acordada; el hito obligatorio es anterior a publicación de RAG.

## TD-OPS-001 — cumplimiento efectivo de retención

Abierta, P1 antes de certificar la retención operativa en producción. Responsable: desarrollo/operación Verity, sin asignación individual. Los servicios disponen de plazos validados y vista previa, pero no hay job/caller de limpieza de observabilidad activo. La expiración almacenada no equivale por sí sola a borrado.

Cierre: procedimiento de mantenimiento con identidad y destino explícitos, preview, respaldo/retorno aplicable, programación y alerta de fallos; validación con datos aislados y autorización antes de activar una purga real. Los métodos de limpieza existentes no se invocan implícitamente. [ADR-005](../../adrs/ADR-005-operational-controls.md).

Preparación V2-05: [ejecutor de mantenimiento](hito5-retention-maintenance.md) con destino explícito, preview y barreras de aplicación. La [CI de `daf891b`](https://github.com/David-LS-Bilbao/verity-news-TFM/actions/runs/46485973250) pasó 11/11 trabajos, incluido CLI, `pg_dump`/`pg_restore` y señales de fallo/ausencia en bases desechables de ambos módulos. Falta backup/retorno del destino real, programación, entrega de alertas e identidad de servicio. Permanece abierta.

## TD-OPS-002 — presupuesto global de IA operativa

Abierta, P1 antes de certificar un techo monetario de operaciones IA en producción. David fijó **4 EUR acumulados para todo el proyecto, incluida V2.0**, contando 3,196341 EUR ya reservados; restan 0,803659 EUR según la lectura del registro canónico del 30 de noviembre. No se reinicia por periodo o despliegue. Las cuotas de usuario y límites de peticiones/concurrencia no garantizan un presupuesto global entre módulos, reinicios o réplicas. [Contrato O2](hito5-global-ai-budget.md).

Cierre: conservar el saldo histórico único, reservar atómicamente antes de **cada** petición pagada, bloquear coste desconocido, probar fallos/reintentos/concurrencia y trasladar el registro sin duplicarlo. Hasta entonces no presentar los rate limits ni el guard interno como límite de factura; no hay autorización para nuevas llamadas por esta decisión de techo. El alcance inicial de despliegue es una instancia por backend; escalar requiere coordinación compartida. No bloquea completar vistas lectoras sin IA.

Avance local V2-05: ambos módulos comparten el guard en ensayos con procesos independientes, reinicio y agotamiento; las respuestas HTTP informan del bloqueo y el lote MBA se detiene. El 1 de diciembre se construyeron las dos imágenes y se verificó un único saldo ficticio entre contenedores, incluso tras reinicio y rechazo antes del proveedor. La [revisión de spend caps](hito5-global-ai-budget.md) encontró topes mensuales con latencia y posible exceso facturado, insuficientes para garantizar 4 EUR acumulados. La [ficha de conciliación](hito5-ai-billing-reconciliation.md) conserva el saldo comprobado, el proyecto indicado y las lecturas de factura pendientes. El corte del registro real y la conciliación de factura siguen abiertos; IA de pago en el VPS continúa desactivada.

## Auditoría V2-01 — 2026-11-13

El [backlog de auditoría](v2-backlog.md) registra16 incidencias nuevas con IDs V2-AUD, evidencia y condiciones de cierre. Se mantienen separadas de TD-RAG/OPS para no duplicar las deudas existentes. La [matriz AC](v2-acceptance-matrix.md) continúa abierta; el diagnóstico no autoriza desplegar o aplazar los bloqueos identificados.

## Planificación tras la auditoría — revisión2

Las cuatro deudas mantienen sus puertas de cierre; TD-RAG-001 ya identifica y corrige la incompatibilidad y dispone de calibración real, sin equivaler a la entrega de RAG. El [roadmap revisado](roadmap-v2.0.md) asigna TD-RAG-001/002 a R1/R2 desde el diseño temprano y como condición de AC01/AC12 antes de candidata. TD-OPS-002 se coordina con el contrato de consumo 02E y se cierra antes de habilitar gasto IA compartido. TD-OPS-001 tiene diseño/prueba de mantenimiento O1 antes de certificar retención y preparar operación; activar una purga real es una operación aparte. Esta asignación no autoriza nuevos presupuestos ni acepta una reducción de alcance.

## Ejecución local autorizada posterior — 2026-11-13

David autoriza hasta4EUR **acumulados** para pruebas de esta campaña y mantener los controles de gasto previos. El [guard de pruebas](../../../tools/test-budget/README.md) reserva por petición antes de enviar, persiste fuera de los worktrees, no reinicia ni devuelve reservas inciertas. No es el presupuesto global de producción: TD-OPS-002 continúa abierta y no se inventa importe ni periodo productivo.

O1 cuenta con pruebas de preview, límites exactos y aplicación idempotente en bases nuevas de ambos módulos. Esa evidencia prepara el mantenimiento; no activa borrado real ni cierra programación/alertas de producción. R1 dispone de un diagnóstico nuevo con contadores saneados y protocolo v3 de contabilidad reconciliada, preservando los ensayos rechazados. Resultados y puertas aún pendientes se recogen en el [informe local](v2-local-validation.md). TD-RAG-002 no se cierra por validar el transporte: modelo/espacio, evaluación y migración paralela siguen siendo requisitos independientes.


## Seguimiento de dependencias V2-05 — 2026-11-30

La [corrección comprobada](hito5-dependency-remediation.md) actualiza Zod a 4.6.7 en MBA y sustituye solo Effect 3.20.0 por 3.22.1 en el árbol Prisma del backend Verity. Se preserva el contrato HTTP de errores de validación; Prisma genera cliente y valida esquema con el override. La CI del commit be43968 pasa 11/11 jobs y `npm audit --omit=dev` reporta cero críticos y cero altos en ambos backends. TD-DEP-002/003 quedan técnicamente remediadas en el código candidato, sujetas a la comprobación del artefacto final y al resto de QA-05. TD-DEP-001 continúa abierta: gRPC transitivo del frontend conserva un aviso alto. La nota histórica inferior describe el estado antes de estas correcciones.
## Dependencias residuales detectadas en QA-05 (antecedente)

El [lote de seguridad](v2-dependency-security.md) elimina todos los críticos reportados por npm en los cuatro módulos. En la auditoría original persistían dos avisos altos condicionados; la nueva consulta del 30 de noviembre añade la cadena Prisma/Effect en Verity backend. Ninguno se acepta silenciosamente ni se declara QA-05 cerrado.

- TD-DEP-001: @grpc/grpc-js1.9.15 transitivo de Firestore del SDK Firebase frontend. La aplicación importa app/auth; no se observó uso de Firestore ni servidor gRPC/getAuthContext. No forzar override fuera del rango del padre ni activar nuevas capacidades Firebase afectadas sin revisar este bloqueo. Próximo cierre: versión del padre compatible y corregida o demostración de exclusión del artefacto/runtime, con regresión de autenticación.

  Avance del 7 de diciembre: la imagen `standalone` de Verity excluye las rutas de Firestore y `@grpc/grpc-js`, sin referencias JavaScript al paquete, y pasa pruebas de arranque con configuración ficticia. DOMPurify y `websocket-driver` se actualizaron tras nuevos avisos; la auditoría de producción del lock queda en 0 críticos/1 alto (gRPC). El aviso de gRPC permanece en el lockfile. La autenticación real con Firebase staging pasó seis casos en la salida autónoma local, con borrado de la cuenta efímera. Falta revisar el artefacto final y CI sobre su SHA; la deuda no se declara cerrada.
- TD-DEP-002: Zod3.25.76 en MBA backend. No se encontraron esquemas de colecciones asociados al advisory; el cuerpo JSON conserva límite100KiB. Requiere migración revisada a Zod4 y pruebas de contrato de errores o evidencia aplicable que resuelva el aviso. La mitigación observada no es una aceptación productiva de la deuda.

- TD-DEP-003 (nuevo, 2026-11-30): `prisma` y `@prisma/config` 7.10.1 arrastran `effect` 3.20.0 y tres nodos altos en npm audit por [GHSA-7589-6fvf-x4pw](https://github.com/advisories/GHSA-7589-6fvf-x4pw). `npm audit --omit=dev` también los reporta. No hay importación directa de Effect en el código de aplicación inspeccionado; falta revisar la ruta real de entrada de Prisma. La versión de configuración fija Effect y npm propone bajar Prisma a 6.12.0: no aplicar esa bajada ni un override sin pruebas de migración y arranque. [Revisión V2-05](hito5-release-readiness.md).

Los tres grupos son incidencias de revisión de entrega, no prueba de explotación confirmada. Los parches compatibles de esta fase y sus hashes están en la evidencia saneada; la aceptación residual corresponde a la revisión de candidata, antes de publicación.


## Actualización de R1/R2 tras la evaluación reservada de Hito3

TD-RAG-001 sigue abierta: el transporte completa19HTTP200, pero la propuesta del caso13 es rechazada después y el ensayo termina sin puntuación. No se conserva texto crudo; la causa exacta del rechazo contractual no es demostrable. Preparar diagnóstico por causas enumeradas, sin texto ni secretos, y un protocolo independiente revisado; no repetir ni puntuar parcialmente el conjunto consumido. Se conserva la referencia congelada y el bloqueo permanente de la autorización.

TD-RAG-002 tiene implementación y ensayo local de migración aditiva, namespace, frescura, concurrencia, backfill, interrupción y retorno apagado. Continúa abierta: no hay validación completa de calidad, aprobación de la receta multi-fragmento, inventario/backfill de datos reales ni corte productivo. El candidato del ensayo no es una selección productiva aceptada. La IA compartida de pago sigue cerrada sin el presupuesto operativo de TD-OPS-002; los4EUR son solo pruebas. [Informe de Hito3](hito3-local-results.md).


## Cierre técnico local de R1/R2 — Hito3

Cualificación independiente V2:calibración16/16+16/16; validación31/32positivas y32/32negativas,0sin respaldo/malformadas/indisponibles; búsquedaRecall@3/MRR@3=1. Replay SQL64vectores/96consultas sin nuevas llamadas. QA-02 crítico, rutas, composición, permisos y cadena Firebase acreditados; runtime paralelo local y retornooff probados. [Expediente](hito3-closure.md). Los ensayos anteriores permanecen rechazados/cerrados, sin repetición.

El defecto contable original está resuelto y la selección literal/contextual tiene nueva evaluación válida; no se certifica factualidad poblacional. TD-RAG-001/002 conservan revisión humana y puertas productivas antes de publicar. OPS-001/002 y dependencias residuales mantienen sus condiciones; ninguna purga ni presupuesto productivo se activa. La reserva acumulada de pruebas es0,601147EUR de4EUR, no factura.


## Bloqueos editoriales de Hito 4 — 2026-11-16

El ensayo completo de la receta 1.2.3 obtiene 5/7 salidas provisionalmente conformes según revisión del asistente, sin aceptación humana. Se registran dos pendientes de calibración, distintos del cierre técnico histórico de TD-RAG-001/002:

| ID | Hallazgo y mitigación actual | Condición de cierre |
| --- | --- | --- |
| H4-EDIT-001 | Revuelta/standard altera en bruto una cita mediante recorte y repuntuación. El parser elimina el indicador inválido, por lo que el fallo bruto no llega como cita visible. | Corregir la generación y comprobar fidelidad literal en una nueva evaluación completa; conservar la defensa del parser y contar también los fallos brutos. |
| H4-EDIT-002 | Valencia/standard asigna a Jean Montero los 115 partidos que el texto atribuye a «El capitán», sin identificarlo como Montero. La vinculación incorrecta permanece visible. | Conservar identidades/roles solo cuando los respalde la entrada; añadir regresión y reevaluar sin resolver identidades por conocimiento externo. |

Ambos mantienen cerrada la validación editorial y pendiente el cierre factual de Hito 4; no se aceptan como aplazamiento para certificar la candidata. Desarrollo Verity es responsable del seguimiento, con revisión humana posterior de David. [Resultados y limitaciones](hito4-calibration-full-v123.md).

Reserva canónica acumulada al cierre de ese ensayo: 1,871077 EUR; disponible 2,128923 EUR del máximo 4 EUR. No es factura ni cierre de TD-OPS-002. No se consultó el conjunto reservado, reinició UAT, importaron las salidas a la aplicación, publicaron cambios ni modificó V1/VPS en esa repetición.


### Seguimiento de H4-EDIT — receta 1.2.4

[Último informe](hito4-calibration-attribution-v124.md): H4-EDIT-002 no reaparece en el lote completo (el dato permanece atribuido a «El capitán»); requiere aceptación/cualificación final y no garantiza resolución universal de identidades. H4-EDIT-001 sigue abierto: dos salidas alteran citas brutas, aunque el parser retira los cambios de verbo y puntuación. Una diferencia visible de capitalización durante el ensayo motivó un endurecimiento posterior del parser, comprobado offline, que también recupera un indicador largo literal antes descartado. No se alteran las notas brutas ni se declara nueva evaluación real del código posterior. Validación cerrada y Hito 4 abierto. Campaña: 2,158945 EUR reservados, 1,841055 EUR disponibles; los importes anteriores son históricos.


### H4-EDIT-001: mecanismo estructurado implementado — 2026-11-21

Prompt 1.3.0 y resolver de referencias con reconstrucción exacta probados offline; 1.737/1.737 backend y helper con cobertura100 %. Referencias inválidas no usan fallback legacy, y la reparación posterior conserva espacios y procedencia. [Informe](hito4-structured-evidence.md). El bloqueo de cualificación editorial sigue abierto hasta evaluar la receta completa con un ensayo identificado; no se declara resuelta la calidad real por pruebas simuladas. H4-EDIT-002 conserva la mejora observada y revisión semántica pendiente. Cero gasto nuevo: disponible1,841055EUR; no cierra TD-OPS-002 ni caché/versionado de resultados anteriores.


### Calibración real de citas estructuradas — 2026-11-21

[Ensayo1.3.0](hito4-calibration-v130.md):7/7protocolo y15/15referencias literales. H4-EDIT-001 dispone de evidencia técnica real de literalidad en este lote; esto no cierra la calidad editorial global. H4-EDIT-002 no reaparece (115partidos siguen en «El capitán» sin resolver nombre). La revisión del asistente mantiene5/7conformes, sin críticos nuevos identificados; validación cerrada y Hito4abierto.

| Seguimiento | Pendiente de mejora / condición |
| --- | --- |
| H4-EDIT-003 | Contexto de evidencia: un indicador y dos citas profundas terminan a mitad de sintagma. Mejorar unidades citables y reevaluar pertinencia, sin alterar literales o reducir la rúbrica. |
| H4-EDIT-004 | Fidelidad semántica: separar inflación/crecimiento y mantener tesis autoral, voces y alcance audiovisual. Economía/Robots estándar obtienen7/10 y requieren corrección. |
| Coherencia de explicación y scores | Comentarios positivos no siempre concuerdan con la mezcla determinista40/60; registrar ambas capas y revisar contrato sin inflar scores. |

La [fichaJSON](calibration/analysis-v130.json) registra valores y métricas para futuras variantes. La reserva nueva0,342067EUR deja acumulado2,501012EUR y disponible1,498988EURdelmáximo4EUR. No hubo gasto de validación ni cambio productivo; TD-OPS-002 y las puertas de entrega permanecen.

### Seguimiento de H4-EDIT-003 y H4-EDIT-004 en 1.3.1

| Seguimiento | Estado tras la calibración |
| --- | --- |
| Contexto de evidencia | Se excluyen los tres cortes detectados en 1.3.0. La selección aún cita un crédito en Valencia y una subordinada sin antecedente en Revuelta. |
| Fidelidad semántica | Economía separa inflación y crecimiento y pierde parte de su atribución y sus límites. Robots reconoce el humor y pierde la autoría de un claim sobre autenticidad del vídeo. |
| Formato profundo | Economía alcanza los 2.200 tokens de salida y deja incompleto el JSON. Compactar la salida y comprobar que el análisis preserve los campos necesarios dentro del límite. |

Resultado preliminar de dos conformes entre seis salidas evaluables. Validación reservada cerrada. [Informe 1.3.1](hito4-calibration-v131.md).

### Preparación de la versión 1.3.2

H4-EDIT-003 dispone de filtro de contexto para créditos, relativos sin antecedente y citas que el flujo Premium añadía al rellenar. H4-EDIT-004 dispone de un control de afirmaciones audiovisuales. El caso de Robots archivado reproduce la omisión esperada. El prompt compacto conserva el límite profundo de 2.200 tokens. Estos ajustes quedan pendientes de calibración real y revisión editorial. [Ajuste y evidencia](hito4-editorial-v132.md).

### Resultado real de la 1.3.2 — 2026-11-23

El ensayo produjo 7/7 análisis y 6/7 conformes con el protocolo. La revisión editorial provisional obtuvo 1/7 conformes, con críticos en Robots y Peinado. Las nuevas calibraciones se aplazan hasta disponer de un historial más amplio de noticias en la base de datos. La validación editorial reservada sigue cerrada. [Informe 1.3.2](hito4-calibration-v132.md).

| Seguimiento | Evidencia y pendiente |
| --- | --- |
| H4-EDIT-001 | Los 24 IDs enviados corresponden a fragmentos del catálogo y las 23 citas reconstruidas son literales. Un indicador de Peinado incumple la regla sobre comillas en la explicación y se descarta. Sigue pendiente cualificar una receta completa sin rechazos. |
| H4-EDIT-002 | El dato de 115 partidos se mantiene ligado al capitán en Valencia. La revisión final de atribución sigue pendiente. |
| H4-EDIT-003 | Los cortes de crédito y relativa sin antecedente observados antes no reaparecen. Persisten fragmentos terminados en coma y evidencia que solo cubre parte de lo que explica el indicador. Revisar contexto y pertinencia sobre una muestra mayor. |
| H4-EDIT-004 | Robots conserva dos afirmaciones de contenido del vídeo sin atribución expresa tras retirar la autenticidad del resumen. Peinado pierde la modalidad de posibles viajes. Revisar ambas formulaciones en el próximo corpus. |
| Formato profundo | Revuelta y Economía completan el JSON con 865 y 867 tokens. Mantienen cuatro afirmaciones planas y los límites/riesgos. Revisar la longitud del resumen de Revuelta y las explicaciones que superan la longitud pedida. |
| Coherencia de explicación y scores | En ambos profundos, la respuesta devuelve fiabilidad 2/100 y trazabilidad 1/100. El adaptador entrega 1/0 y 5/6 respectivamente. Revisar la coherencia del rango y la interpretación en pantalla con una muestra mayor. |

### Caché de análisis y pruebas de interfaz — 2026-11-24

Se comprobó desde Chromium que el análisis guardado persiste y se proyecta según los permisos de invitado, FREE y PREMIUM. La decisión de reutilización distingue modo y contenido. Este diagnóstico del 24 de noviembre motivó la política de versión resuelta después. Las nuevas calibraciones quedan aplazadas hasta disponer de un historial mayor. [Informe de interfaz](hito4-ui-validation.md).

**Resolución técnica verificada el 26 de noviembre.** Verity identifica la versión de origen, mantiene estándar y profundo, y solo actualiza un resultado de otra versión ante una solicitud explícita. La prueba de persistencia y concurrencia en PostgreSQL aislado y 8/8 recorridos de la compilación integrada en Chromium quedan en el [informe de uso](hito4-ui-validation.md#cierre-de-la-carga-integrada--26-de-noviembre-de-2026). La generación real de una versión nueva permanece pendiente del próximo ensayo autorizado.


### Seguimiento lector de RSS (10 de diciembre de 2026)

La comprobación limitada por categoría al abrir/navegar/actualizar/recargar está implementada y probada; no cierra TD-RSS-002. La acción manual vuelve al inicio, pero la inserción por otros lectores o por la ronda periódica mientras se pagina sigue requiriendo la prueba concurrente de fase 8. Revisar también el recuento único de `newArticles` entre fuentes superpuestas: el agregado actual es por aportación de categoría y no debe presentarse como número único global. La interfaz lectora usa un mensaje genérico, no ese agregado.

El bloqueo de la primera lectura por la espera RSS quedó corregido el 10 de diciembre: GET guardado primero, comprobación en segundo plano y aplicación voluntaria de novedades; una categoría vacía se rellena automáticamente. En la nueva sesión se observaron 699 ms hasta el listado y 6.660 ms hasta terminar RSS, con prueba adicional de petición retenida. Los tiempos anteriores de 11,6/10,2 segundos pertenecen al flujo bloqueante anterior. Esta corrección no cierra los criterios de rendimiento, móvil ni concurrencia: quedan las mediciones ampliadas, carga inicial sin datos y continuidad de OFFSET durante cambios externos del catálogo.


### Preparación operativa persistente local (10 de diciembre de 2026)

Se añadió el [perfil persistente local](../v2-local-validation/local-persistence.md), separado de integración, con migración por restauración verificada, volúmenes permanentes, cuentas conservadas, copias programadas mientras el lanzador está abierto, rotación, verificación de recuperación, control de espacio y corte preventivo de RSS. La retención de noticias está en preview, sin borrar el corpus solicitado. Se ensayaron cierre/arranque y bloqueo real por cuota sin perder artículos.

Esto reduce la deuda local y no cierra TD-OPS-001: faltan el destino externo de copias, entrega de alertas, operación/identidad en el entorno definitivo, decisiones de aplicación de retención y ensayo de volumen. No hubo despliegue. Los 40 GiB son presupuesto conjunto de datos, no cuota física de Docker; backups, WAL y verificación requieren margen aparte. La recuperación de credenciales DPAPI en otro Windows/usuario requiere preparación específica; los dumps no contienen claves de servicio Firebase.


### Autenticación para usuarios de V2 local (10 de diciembre de 2026)

[Configuración y resultados](../v2-local-validation/firebase-local-auth.md): login Google y administración personal confirmados por David; política y dominios de staging verificados, fallback V1 retirado y recorridos de registro/verificación/recuperación preparados. Roles reales y denegaciones comprobados sin IA. Quedan entrega/uso de correos en buzón controlado, decisión de acciones que exijan verificación, protección adicional de administración/abuso y dispositivos del entorno final. No activar MFA de pago/SMS, facturación o producción por inferencia. Las cuentas sintéticas del harness conservan su alcance propio y no justifican tocar la identidad personal.


## TD-OPS-003 — privacidad de nuevos destinos de copias

El destino D: actual del perfil persistente tiene ACL privada preparada. La creación con mode 0700 no impone por sí sola ACL NTFS en Windows. Antes de admitir un destino alternativo, preparar y verificar explícitamente permisos privados; no exponer una ruta libre en el dashboard. Añadir automatización/ensayo de ACL antes de ampliar ese contrato. No se ha observado exposición en el destino actual.


## TD-ADM-001 — verificación real de segundo factor

C exige TOTP en el token firmado para cambios administrativos, además de propietario y autenticación reciente. Unitarias/HTTP prueban aceptación y denegación con dobles; las cuentas reales de staging usadas en C no incorporan segundo factor ni propietario. No está certificado el enrolamiento/login TOTP cloud. Hasta comprobarlo, la delegación amplia sigue denegada con MFA_REQUIRED. La activación del primer propietario personal es una decisión explícita separada; no activa un proveedor o facturación. [Contrato C](../v2-admin-dashboard/package-c-contract.md).

## TD-ADM-002 — recuperación controlada de incertidumbre administrativa

Timeout, crash, pérdida de conexión o fallo de readback conservan intención/resultado y barrera global. El producto permite consultar auditoría y operación; no reenvía ni libera por tiempo. Antes de abrir administración operativa amplia, falta un procedimiento privilegiado de conciliación que contraste Firebase/DB, registre nueva evidencia sin reescribir la historia y libere solo la operación confirmada. La prueba de pérdida de sesión PG y bloqueo del siguiente despacho está realizada en desechable; los ensayos cloud C completaron sus cuatro operaciones y dejaron la barrera libre. No hay un incidente activo que se oculte con esta deuda.

## TD-ADM-003 — continuidad del registro operativo local

El [paquete E](../v2-admin-dashboard/package-e-results.md) guarda cuotas, pausa e historial en el perfil local, fuera de los volcados PostgreSQL. La restauración verificada de Verity y MBA cubre sus bases. Queda por documentar y probar con datos aislados la recuperación conjunta del registro y las bases, así como la conservación de la auditoría al alcanzar las 2.000 operaciones. Hasta entonces, preservar el directorio según el [procedimiento local](../v2-local-validation/local-persistence.md). Ante un resultado incierto, revisar la evidencia sin borrar el registro, repetir la tarea ni liberar bloqueos por antigüedad.

## TD-ADM-004 — privacidad en el panel y los servidores

La [auditoría de F](../v2-admin-dashboard/package-f-privacy-audit.md) detectó datos de solicitud en registros HTTP de Verity (F-01, P1), errores sin protección homogénea en Verity/MBA (F-02, P2) y riesgo de inclusión de datos personales en los motivos visibles en el historial (F-03, P2). Las tres incidencias se han corregido y [verificado de nuevo en local](../v2-admin-dashboard/package-f-privacy-audit.md#segunda-auditoría-local). El historial privado original se conserva. El filtro no identifica todo texto personal posible. Reabrir si cualquier marcador privado aparece en el registro general, telemetría o errores, o si un motivo rechazado llega al historial. Repetir sobre la candidata final.

## TD-ADM-006 — varias pestañas y navegación concurrente

**20 de diciembre de 2026.** El [informe de cierre de F](../v2-admin-dashboard/package-f-final.md) recoge los fallos de tiempo observados en Firefox y la corrección del almacenamiento de sesión. Se conservan las denegaciones ante fallos de identidad y el límite de solicitudes. Las pruebas largas deben separarse por entorno para distinguir una denegación 429 de un fallo de sesión. Registrar cada fallo, sin marcar como válida una ejecución que agote el tiempo.

En la fase 8 repetir bajo carga los recorridos rápidos y los de red estable. Antes de liberar V2, comprobar con el propietario en Google que el detalle continúa al abrir otra pestaña y desaparece al cerrar sesión. Registrar navegador, tiempos, estado HTTP y resultados sin incluir información personal. Reabrir de inmediato la revisión de privacidad si reaparecen datos tras salir o al cambiar de cuenta.

## TD-ADM-005 — validación en dispositivos físicos

**Decisión del 20 de diciembre de 2026.** David aplaza la prueba en hardware real hasta después del primer despliegue controlado de V2. Queda abierta fuera del cierre local de F y de la fase 9. La decisión no autoriza el despliegue, abrir puertos, modificar Firebase ni exponer el entorno local.

**Mientras tanto.** Mantener en ADM16 y la fase 9 los recorridos de escritorio, móvil emulado, teclado, foco, tacto y anchos estrechos en los motores previstos. Marcar los dispositivos físicos como aplazados y registrar toda limitación de la emulación.

**Cuándo y quién.** Desarrollo preparará el recorrido sobre la URL HTTPS de V2 una vez desplegada y David verificará los equipos disponibles. Priorizar Chrome en Android y Safari en iPhone. Documentar las plataformas que no se hayan podido probar.

**Recorrido de aceptación**

- Entrar con Google, verificar separación de roles, cerrar sesión, volver atrás, cambiar de cuenta y comprobar la recuperación tras bloquear el dispositivo.
- Recorrer noticias, medio original, actualización, búsqueda, MBA y los estados de análisis y chat sin autorizar gasto adicional.
- Verificar las nueve secciones del panel, formularios, selectores de fechas, filtros y tablas de AI Observer con la cuenta autorizada. Cancelar las operaciones de prueba antes de guardar.
- Comprobar orientación, teclado virtual, desplazamiento táctil, zoom, legibilidad y tiempos de respuesta.

**Cierre.** Vincular el commit desplegado y anotar fecha, modelo, SO, navegador, versión, tareas, resultado y evidencia sin datos personales. Corregir y repetir las tareas afectadas. Una plataforma pendiente debe quedar identificada hasta probarla o aceptar explícitamente su limitación. Registrar la conformidad de David en la matriz de dispositivos.
