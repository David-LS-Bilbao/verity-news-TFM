# V2: correcciones y validación local

Fecha:2026-11-13. Base4f332af, rama integration/verity-ecosystem. Trabajo autorizado:02A–F y V2-03 técnico consecutivos, commits separados, sin publicación/despliegue ni UAT de David. Main permanecef081f4c. Los resultados locales no acreditan CI remoto ni el VPS.

## Decisiones aplicadas

Se mantienen500/5000 análisis y20/200 mensajes de chat por mes UTC para FREE/PREMIUM y sus reglas de acceso existentes. Se corrige «ilimitado» sin añadir límite diario. La cuota reserva antes de trabajo, incluye resultados inciertos y se persiste por usuario bajo bloqueo PostgreSQL; no se confunde con coste global.

Presupuesto de esta campaña:4EUR acumulados, estado canónico fuera del checkout, bloqueo entre procesos y reserva durable previa a cada petición. No se reutilizan permisos históricos ni se reinicia por ejecución. TD-OPS-002 productiva sigue abierta. [Contratos](v2-local-contracts.md), [guard](../../../tools/test-budget/README.md).

## Correcciones de las16 incidencias auditadas

| Incidencias | Cambio | Evidencia nueva |
| --- | --- | --- |
| 001/005/011 | DTO públicos sin razonamiento/diagnóstico; búsqueda respeta derechos; sesión normal comprueba revocación y cuenta actual. |67 regresiones dirigidas y tipos; DTO MBA y pruebas positivas/negativas. |
| 002/003/004/009 | Caché por UID, persistencia pública permitida, purga/cancelación y rechazo de perfil tardío; refresco con Bearer administrativo. |50 pruebas dirigidas; frontend completo, tipos y lint. |
| 010/012 | Frontera de telemetría no altera éxito; limpieza bloquea artículos antes de decidir sobre favoritos. | Regresiones de rechazo/reintento MBA; carrera real FK/favorito/cleanup en PostgreSQL. |
| 006/007/008/015 | Reserva mensual atómica, periodo UTC, idempotencia y reconciliación conservadora; consumo propio y campos de coste no atribuibles=null. |72 pruebas dirigidas iniciales,5 casos DB de concurrencia; refuerzo posterior auth/cuota74 y cobertura100% en ambos archivos. |
| 013/014/016 | Contratos por fuente Observer, parcial sin romper fuente sana; pendientes antes del límite500 y rotación; perfil con error/reintento. | Fuente malformada y denegación,501+ fixtures de lotes; pruebas frontend de recuperación. |

Los recuentos dirigidos se solapan con suites completas y no se suman como pruebas distintas. AUD010 se reclasifica P2: la sonda original inyectó un servicio rechazante, mientras que AIObservabilityService real ya capturaba fallos DB ordinarios. El endurecimiento adicional se conserva. Original16=12P1/4P2; clasificación vigente de esos16=11P1/5P2. No se modifica el informe histórico como si hubiera demostrado un fallo DB productivo.

## Hallazgos adicionales durante la corrección

Un nuevo caso detectó que la extracción de metadatos JSON reconocía isSuscriberContent pero omitía isSubscriberContent. Corregido en f90ea6a: ambas variantes bloquean antes de Jina/Gemini. Rojo conservado y verde123 pruebas dirigidas; sin cambiar las reglas de paywall.

El modo sin IA necesitó desactivar también la construcción de Jina: exigía clave aunque Gemini estuviera deshabilitado. Corregido en c439b70 con lector explícitamente indisponible, sin claves ficticias ni contenido simulado. Los flags aceptan solo true/false; ausentes conservan compatibilidad legacy. Los runners fijan todos a false, secretos filtrados y destinos de prueba explícitos. Ejemplos documentados; un despliegue existente no adquiere presupuesto seguro por estos flags.

La revisión de dependencias QA-05 detectó avisos productivos y de desarrollo. Se prepara un lote separado de versiones compatibles: Next y ESLint alineados, sanitización/Zod, familia Prisma y herramientas de prueba; los avisos residuales se revisan tras instalar. La consulta inicial del backend y la repetición de frontend fueron rechazadas por el control automático por transmitir metadatos; David autorizó después expresamente los cuatro módulos y las consultas pudieron completarse. Los avisos cuentan paquetes afectados, no exploits demostrados. No se declara ausencia de vulnerabilidades por pasar pruebas funcionales.

El ensayo lector detectó además una carrera de filtros no registrada entre las16 incidencias originales: cambios rápidos de orden/medios reutilizaban un snapshot antiguo y perdían selecciones. La corrección acumula sobre la URL vigente con History API; regresión roja conservada y26 pruebas de componente verdes. La prueba real mantiene los cambios rápidos y añade aserciones de URL/selects, sin sleeps para ocultar la carrera.

## Pruebas realmente ejecutadas

| Comprobación | Resultado / alcance |
| --- | --- |
| Verity DB completa |115/115 en11 archivos, base nueva loopback55432; cuotas, favoritos y retención incluidas. |
| MBA DB completa |15/15 en3 archivos, base nueva loopback55433; retención y perfiles. |
| Frontend Verity |392/392 en50 archivos, tipos y lint correctos antes de las actualizaciones de dependencias. |
| MBA backend |266/266 en33 archivos y coverage global85,6/86,09/81,52/85,6; tipos/build correctos. |
| MBA frontend |28/28 en10 archivos, tipos/lint/build correctos. |
| Verity backend inicial de este lote |1008/1008 en80 archivos; coverage global83,78sentencias/81,68ramas/86,32funciones/83,83líneas; build/tipos correctos. |
| RAG real | Diagnóstico V2 rechazado conservado; nuevo V3 aceptado;64 casos de calibración completos y96 llamadas sin reintentos. |

La consolidación final figura en la sección siguiente y en el resumen JSON versionado; los recuentos anteriores conservan su alcance inicial. Los primeros intentos de cadena conjunta detectaron restricciones del propio filtro de red del ensayo (certificado codificado y ruta OAuth usada por gtoken); se corrigieron con pruebas offline del SDK real, sin abrir dominios arbitrarios. Un fallo por concurrencia de dos runners que reclamaban el mismo lock no certifica defecto del producto: se repite de forma secuencial, sin quitar el bloqueo.

Las bases se crearon desde el compose de pruebas, con migraciones existentes guardadas; se retiraron contenedores/redes al terminar. No se abrió una base real, no se activó purga productiva, no se ejecutó backfill real y no se modificó V1/n8n.

## Cobertura crítica: avance y límite

Autenticación ordinaria y administrativa, reserva mensual, servicio de cuotas y taxímetro disponen de cobertura100% por archivo en el informe de esta ejecución. El caso de uso de análisis se reforzó hasta99,72%sentencias/99,08%ramas (1080 pruebas backend antes del último lote de dependencias); se conservan fallback y recuperación de errores. La zona de parseo/repair del cliente Gemini necesita revisión adicional: el cliente completo incluye capacidades legacy; sus medias no certifican por separado cada ruta de parseo. El último informe está en el resumen JSON, con38 casos críticos nuevos y validación de uso de tokens100%; no se confunde su media con cierre de las funciones críticas. QA-02 permanece abierto bajo CALIDAD.md. No se han rebajado umbrales ni excluido esas líneas para convertir el gate en verde.

## RAG y presupuesto observado

Ambos candidatos obtienen16/16 positivos correctos y16/16 abstenciones negativas, sin respuestas no respaldadas/malformadas/indisponibles según referencia literal sintética. Resultado elegible para revisión; selected=null, validationEvaluated=false, releaseApproved=false. No es certificación factual humana ni evaluación poblacional. [Resultados V3](phase3-evidence-v3-results.md).

98 llamadas acumuladas incluidos dos diagnósticos; reserva máxima retenida0,150626EUR, saldo conservador3,849374EUR. Facturación real desconocida. El límite de4EUR no se ha alcanzado y no se devuelve automáticamente la diferencia.

## Puertas pendientes antes de aceptación/candidata

- R1/R2: revisión factual/muestra y elección congelada, validación reservada independiente y espacio/recetas; índice paralelo, backfill reanudable, compatibilidad/corte/retorno probados. La columna legacy y el modelo activo no cambian. AC01/AC12 siguen abiertos.
- QA-02: el100% de auth/cuotas y del taxímetro no certifica todo el análisis/parseo. Se refuerzan ramas alcanzables sin excluir código ni rebajar umbrales; el cierre exige revisar informe final por archivo y casos críticos.
- QA-01: cerrar la cadena real y sus fallos; no atribuir al navegador real los casos simulados de respuestas invertidas/servicio de identidad no disponible.
- O1/O2: retención local probada no equivale a programación/alertas o borrado real. El presupuesto de pruebas no sustituye un presupuesto global productivo aprobado y coordinado.
- QA-05: revisión de dependencias y ejecución posterior a correcciones; CI remoto, recetas de entrega y VPS pertenecen a hitos posteriores.

La UAT de David, aceptación del alcance, candidata RC y despliegue siguen sin ejecutar. No se presenta Hito2/Hito3 completos mientras estas puertas aplicables estén abiertas.


## Material preparado para la siguiente revisión RAG

[Revisión de16 fuentes y32 preguntas de calibración](v2-rag-calibration-review.md): referencia congelada y espacios para registrar desacuerdos humanos, sin incluir el conjunto reservado. Ninguna decisión de modelo/espacio se marca aceptada por generar ese documento.


## Consolidación final de esta tanda

[Resumen saneado con hashes](../../../tests/harness/results/v2-local-validation.summary.json). Código de aplicación y harness consolidado en c245402; la evidencia se obtuvo en el árbol correspondiente. Después del último recorrido real solo se normalizaron los saltos de línea de dos archivos nuevos del harness; no cambió su comportamiento. Los commits de documentación posteriores no alteran esa validación de aplicación.

| Comprobación final | Resultado |
| --- | --- |
| Verity backend |1158/1158,82 archivos; coverage85,80%sentencias/85,33%ramas/86,98%funciones/86,08%líneas; tipos/buildPASS. |
| MBA backend |266/266,33 archivos;80,01%líneas supera su gate vigente80; cobertura v8 recalculada por la migración de Vitest, sin rebajar configuración. Tipos/buildPASS. |
| Verity frontend |408/408,53 archivos; tipos/buildPASS; lint0errores/45advertencias visibles. |
| MBA frontend |28/28,10 archivos; tipos/lint/buildPASS. |
| Harness offline completo |335/335; no se ejecutó simultáneamente con los runners que comparten locks. |
| Integración DB tras actualizaciones |115/115 Verity y15/15 MBA; contenedores/redes propios retirados. |
| Navegador lector |5/5, snapshots idénticos de8 tablas, cero intentos externos del backend. |
| Smoke/denegación administrativa aislada |10/10, sin identidad real ni proveedores en ese runner. |
| Cadena real Firebase |PASS,67 checkpoints (incluyen pasos de navegación; no son67 suites independientes). |

La cadena real usa tres identidades efímeras propias: perfil/favoritos y derechosA/B, persistencia tras recarga, salida completada y loginB sin datosA en almacenamiento, cuatro APIs Observer con ambas fuentes y página administrativa visible. Comprueba cuentaA desactivada401, tokenB revocado401, retirada del claim administrativo403 en Verity/Next/MBA. Se restaura únicamente ese claim de la identidad propia temporal para el posterior ensayo de degradación; todas las identidades se eliminan al cerrar.

Tras detener únicamente MBA: noticias200, proxy lector503 y Observer200 con Verity disponible/MBA no disponible. La base MBA no cambia; se conserva evidencia de red antes de detener el proceso. Contadores de intentos no autorizados0 en ambos backends (solo autenticación externa permitida). Cleanup completo, sin publicación/merge/despliegue. Los streams stderr no reconocidos se descartan y se marca su presencia; no se afirma ausencia de todo warning ni auditoría exhaustiva de logs productivos.

El refuerzo de Gemini rechaza metadatos negativos/fraccionarios/no finitos o sumas inseguras antes del taxímetro, con503 y sin reintentos por un resultado cuyo coste ya podría haberse producido. Reparación inválida no dispara una tercera llamada. Ausencia total de metadatos conserva coste desconocido=null; componentes opcionales mantienen compatibilidad documentada. Los diagnósticos del parser registran longitudes/nombre del error, no previews crudos. No se cambian modelos/prompts de producto.

Los cuatro audits finales no reportan críticos; quedan un alto transitivo en frontend y otro en MBA backend, además de moderados/bajos. [Informe y mitigaciones observadas](v2-dependency-security.md); no se declaran resueltos por pasar tests.

### Siguiente decisión de D3

[Propuesta congelada de validación independiente](v2-rag-validation-proposal.md), commit663b54e, plan0851529545b9dae7e07cc8adb5680fb77cac7e827873f19a65f86aa18c44c00a. Candidato/criterios pendientes de David; código plan-only, sin ejecución habilitada ni acceso semántico a reservado. El máximo propuesto0,10USD forma parte del tope4EUR existente. No permite cortar tráfico ni migrar el índice del producto. Hasta esa decisión y los gates restantes, V2-02/V2-03 no se presentan cerrados globalmente ni se inicia UAT como candidata aceptable.


La revisión final del texto detectó también un límite50 y una promesa de análisis ilimitados en AccountLevelCard. Se alinearon con500/5000 y20/200 mensuales, se corrigieron las aserciones antiguas que aceptaban50 y se comprobó la disponibilidad sin valores negativos. La barra pasa su valor al control accesible;25/500 se anuncia como5%. Regresión roja→verde,19 pruebas afectadas y suite completa408/408. Esta corrección de presentación/cálculo se valida por separado después de la cadena real; no cambia identidad, APIs ni modelos.


La corrección final de contabilidad (1be99fe) suma prompt+tool-use como entrada y candidates+thoughts como salida, conserva cached como subconjunto de prompt sin duplicarlo ni inventar descuentos, y exige total coherente cuando se declara. Incluye cada reparación con uso conocido en el agregado de sesión antes de leer su texto; una acción de usuario sigue consumiendo una única cuota personal. Coste desconocido permanece desconocido y no se reintenta por metadatos inválidos.127 pruebas dirigidas y1158 globales backend correctas; tipos/buildPASS. El helper de cálculo facturable alcanza18/18sentencias y24/24ramas. Es estimación de tokens conocidos, no factura ni presupuesto productivo global. La integración real con IA desactivada no necesita ejecutar esos proveedores para acreditar identidad/lectura; esta lógica tiene su comprobación separada sin red.


## Tanda posterior: ejecución hasta Hito3

[Informe de resultados y bloqueo](hito3-local-results.md). Se implementan índice paralelo, backfill y composición local protegida; se amplían las pruebas críticas. La única validación reservada autorizada se detiene en la propuesta del caso13, tras19llamadas, sin puntuación ni repetición. La reserva acumulada queda en0,179829EUR. Hito3/AC01/AC12 permanecen abiertos; no se inicia aceptación formal ni despliegue. Los recuentos de la tanda anterior se conservan como evidencia histórica, no como medición del nuevo código.


## Cierre técnico posterior de V2-03

[Expediente vigente de Hito3](hito3-closure.md):1538pruebas backend,467harness,145integraciónconreplayactual,67checkpointsFirebase; QA-02 crítico100%enalcance documentado. Cualificación real independiente31/32positivas y32/32negativas; los fallos históricos inferiores se conservan. Reserva acumulada0,601147EUR de4EUR. SigueHito4 humano; sin publicación, aceptación de candidata ni despliegue.
