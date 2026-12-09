# V2-05 · Revisión de alcance y puertas de la candidata

**Pruebas locales del 9 de diciembre:** la [cadena aislada y los recorridos Chromium](hito5-candidate-uat-2026-12-09.md) pasaron sobre el código `6a8694d`, con Firebase staging, IA de pago apagada y bases desechables. David finalizó la revisión visual y la sesión se cerró con limpieza completa; aún no consta una aceptación explícita ni una lista de hallazgos. V2-UAT-01, un intento de metadata con IA desactivada, quedó corregida y repetida: lectura de caché conservada, rechazo 503 previo a salidas externas, 4/4 comprobaciones reales y 1.802/1.802 pruebas backend. La CI de la corrección se comprueba sobre su nuevo SHA. La aceptación humana y las puertas de entrega siguen abiertas.

**Revisión local del 9 de diciembre de 2026:** la [revisión de la candidata](hito5-candidate-local-review-2026-12-09.md) corrigió nuevos avisos crítico/alto de dependencias, ejecutó 687/687 pruebas del arnés y revisó las imágenes locales. En ese momento faltaba CI sobre el nuevo árbol; su resultado debe comprobarse por SHA. La candidata no está congelada ni aceptada. Las secciones fechadas siguientes son el expediente histórico y deben leerse con este seguimiento.

Fecha: 30 de noviembre de 2026. Rama: `integration/verity-ecosystem`. Base examinada: `75da5d9`, limpia y publicada; [CI de esa base](https://github.com/David-LS-Bilbao/verity-news-TFM/actions/runs/46463228040) correcta en 11/11 jobs. Esta revisión no crea etiqueta `v2.0.0-rc.N`, no cambia datos ni activa IA o despliegue.

## Alcance conservado

La candidata mantiene noticias, invitado, autenticación y funciones personales, análisis y chat con los límites mensuales acordados, lectura MBA y AI Observer privado. No se aprueba retirar RAG ni reducir AC01/AC12. El código de RAG cualificado conserva su activación controlada; incluirlo en el árbol no autoriza habilitar IA compartida de pago. V1 permanece en el VPS hasta los hitos de ensayo y sustitución.

La ronda de uso local fue aceptada el 24 de noviembre y el recorrido de versionado del análisis se repitió el 26. David aceptó provisionalmente los hallazgos editoriales de la receta 1.3.2 y aplazó nuevas calibraciones hasta disponer de más noticias y uso controlado. Esa decisión permite continuar la preparación, pero no acredita exactitud factual general ni aceptación final de la candidata.

## Decisión sobre el replay SQL

**No repetir ahora el replay SQL cualificado solo por el hash del plan.** La [auditoría de compatibilidad](hito5-rag-provenance.md) demostró inicialmente una clase de error editorial ajena a RAG. El parche posterior de Effect cambia exclusivamente el lock de dependencias cualificado y su override en el manifiesto de paquete, con atestación estricta; los otros veinte archivos, descriptor, namespace, recetas e índice no cambian. El replay SQL de Hito 3 ya verificó 64 vectores y 96 consultas. La CI actual vuelve a pasar la integración de base Verity y las rutas semánticas, aunque esas pruebas no son el replay cualificado. El guard original debe continuar rechazando el plan histórico sobre un árbol distinto. No se reabre la autorización de generación ni se atribuye una cualificación nueva al hash actual.

Reabrir esta decisión si cambia cualquier fuente cualificada, el descriptor, la indexación o el contrato de búsqueda/chat. El corte y backfill sobre datos de staging/productivos requieren su propio ensayo y retorno antes de activar RAG allí; no se deducen del replay sintético antiguo. Si la revisión final exige un replay sobre el SHA de candidata aun sin cambios de RAG, preparar un ejecutor aislado de solo lectura de vectores guardados, con procedencia estricta y base nueva, sin relajar el guard original.

## Puertas de candidata

| Área | Evidencia actual | Pendiente antes de congelar `rc.N` |
| --- | --- | --- |
| Código y CI | `75da5d9` pasó 11/11 jobs; pruebas de navegador, integración Verity/MBA, cobertura y arnés. | Repetir CI sobre el SHA final de candidata y revisar cualquier cambio posterior. |
| Uso y permisos | Hito 4 aceptado en alcance local; Firebase staging y rutas por rol probadas. | Aceptación específica de la candidata y revisión de privacidad/configuración del artefacto final. |
| RAG | Cualificación independiente y replay SQL históricos; compatibilidad de código actual demostrada. | Ensayo de corte/backfill/retorno en destino controlado antes de activación. AC01/AC12 no se anuncian como aceptación productiva. |
| Calidad editorial | Hallazgos 1.3.2 aceptados provisionalmente para continuar. | Presentar límites visibles y plan de observación; revisión factual con historial ampliado antes de afirmar calidad general. |
| Retención, TD-OPS-001 | Vista previa y métodos probados con datos aislados. | Programación, identidad operativa, alertas y retorno; ninguna purga sobre datos reales por inferencia. |
| Gasto IA, TD-OPS-002 | Cuotas personales y guard de pruebas acumulado de 4 EUR. | Importe/periodo productivos decididos, reserva monetaria persistente y pruebas de concurrencia antes de habilitar IA compartida. |
| Dependencias, QA-05 | Auditoría nueva de los cuatro módulos: cero críticos reportados. | Resolver o aceptar explícitamente avisos altos y repetir sobre artefacto final; no inferir seguridad por CI verde. |
| Entrega | VPS V1 y n8n no modificados. | Inventario, backup/restauración, configuración, ensayo de staging y plan de retorno en V2-07/08. |

## Seguridad de dependencias observada hoy

Consulta inicial `npm audit --json` de los cuatro módulos el 30 de noviembre, antes de los parches posteriores:

| Módulo | Total | Críticos | Altos | Origen alto |
| --- | ---: | ---: | ---: | --- |
| Verity backend | 15 | 0 | 3 | `effect` 3.20.0, `@prisma/config` y `prisma` 7.10.1: una cadena de aviso. |
| Verity frontend | 15 | 0 | 1 | `@grpc/grpc-js` en Firebase/Firestore transitivo. |
| MBA backend | 14 | 0 | 1 | `zod` 3.25.76. |
| MBA frontend | 8 | 0 | 0 | Ninguno alto reportado. |

La [alerta de Effect](https://github.com/advisories/GHSA-7589-6fvf-x4pw) afecta a `Schema.TemplateLiteral` con varios tramos de texto y entrada no confiable; se corrigió en 3.22.1. El código de aplicación inspeccionado no importa Effect ni usa esa API directamente. `@prisma/config` 7.10.1 fija `effect` 3.20.0 y npm propone bajar `prisma` a 6.12.0; no se hace ese cambio mayor ni un override sin pruebas de Prisma, migración y arranque. `npm audit --omit=dev` sigue reportando los tres nodos en backend, así que no se descarta el aviso como solo de desarrollo. La ruta de entrada efectiva de Prisma queda por revisar. Los avisos de gRPC y Zod conservan la mitigación y el trabajo pendiente del [informe QA-05](v2-dependency-security.md). Los recuentos anteriores son el estado previo al parche, no una evaluación de explotación. La [revisión posterior](hito5-dependency-remediation.md) deja cero altos de producción en ambos backends y uno en el frontend.

## Decisión de avance

**No congelar todavía `v2.0.0-rc.N`.** La CI preliminar es verde, pero TD-OPS-001/002 siguen P1 de entrega/activación, los avisos altos requieren tratamiento, y la candidata completa necesita revisión de artefacto y aceptación propia. Las desviaciones editoriales aceptadas provisionalmente se mantienen como deuda visible, sin convertirlas en un pase de calidad factual.

Orden inmediato: precisar y probar el control operativo de gasto y la retención; cerrar la revisión de dependencias con mitigación o decisión explícita; preparar notas/artefacto de candidata y repetir comprobaciones sobre su SHA. El presupuesto productivo necesita la decisión de importe y periodo de David; hasta entonces la IA compartida de pago permanece bloqueada.
## Seguimiento tras las correcciones de seguridad

El [lote de dependencias](hito5-dependency-remediation.md) corrigió los avisos altos de Effect/Prisma y Zod. La [CI de `daf891b`](https://github.com/David-LS-Bilbao/verity-news-TFM/actions/runs/46485973250) pasó 11/11 trabajos, incluidos el [ejecutor de retención](hito5-retention-maintenance.md), copia/restauración y monitor en bases efímeras. El verificador RAG exige ambas diferencias exactas y no abre el replay. TD-DEP-001 (gRPC frontend), TD-OPS-001/002 y la aceptación de candidata siguen pendientes; no hay programación ni purga productiva. No se congela aún `rc.N`.

**Decisión posterior de gasto:** David estableció [4 EUR acumulados para todo el proyecto, incluida V2.0](hito5-global-ai-budget.md), sin periodo de reinicio. Ya se habían reservado 3,196341 EUR; quedan 0,803659 EUR según el registro canónico. El código local dirige las rutas Gemini de Verity y MBA al guard común; los perfiles desconocidos quedan bloqueados. El 1 de diciembre se construyeron ambas imágenes de prueba y se verificó un saldo ficticio compartido entre contenedores, su agotamiento y el bloqueo sin registro. Los spend caps de Google son mensuales y admiten exceso por latencia; no acreditan el techo acumulado. La candidata mantiene desactivada la IA de pago en un destino nuevo hasta completar el traslado único, conciliar la factura y resolver la garantía del límite estricto.

## Preparación local del paquete, 1 de diciembre

David pospuso mediciones adicionales de uso/facturación y pidió pasar a la fase siguiente. Se avanzó en QA-03-entrega sin llamadas a modelos, cambios de presupuesto, acceso al VPS ni sustitución de V1. Las cuatro recetas de `deploy/v2/` se construyen localmente con Node 24.11.0 fijado por digest; ambas interfaces compilan desde sus lockfiles y responden a rutas iniciales dentro de contenedores sin red externa. El [expediente de imágenes](../../../deploy/v2/README.md) delimita estas pruebas. La compilación no valida login, integración de bases, proxy, migraciones ni recorrido de usuario del paquete desplegado.

La consulta de Google AI Studio comunicada por David muestra 0,21 EUR en la ventana visible del 4 de noviembre al 1 de diciembre y plan Prepay; esa ventana y el panel de 28 días de uso no permiten conciliar por sí solos las 640 reservas históricas con facturación. Se conserva el saldo prudente de 0,803659 EUR del registro canónico y se mantiene bloqueada la IA de pago en destinos nuevos. Las mediciones se repetirán cuando se reabra ese trabajo, antes de habilitar llamadas compartidas o afirmar el cumplimiento efectivo del techo acumulado.

El aviso alto transitivo de gRPC en Verity frontend permanece abierto; los builds informan cero críticos en dependencias de producción. Antes de congelar `rc.N` siguen pendientes la revisión del artefacto final y sus dependencias, la aceptación específica de candidata, las puertas RAG/operación aplicables y CI sobre el SHA final. Los avances de paquete no cambian la decisión de no etiquetar candidata todavía.

## Exclusión de gRPC en el artefacto, 7 de diciembre

La interfaz Verity ahora usa la salida `standalone` de Next en su imagen de ejecución. La compilación local con configuración pública ficticia completó tipos y generación; el contenedor sirvió tres páginas y un archivo estático con HTTP 200 como usuario no privilegiado. No se hallaron directorios de `@grpc/grpc-js` o Firestore ni referencias JavaScript al paquete gRPC dentro de esa imagen. El lock mantiene el aviso alto transitivo: la evidencia demuestra exclusión del artefacto local probado, no desaparición del aviso del árbol fuente. La auditoría nueva detectó además un crítico transitivo en `websocket-driver` y un alto directo en DOMPurify. Se actualizaron a 0.8.3 y 3.5.1, respectivamente; la auditoría de producción quedó en 0 críticos y 1 alto, y 477 pruebas de interfaz pasaron. La salida autónoma local se probó aparte con Firebase staging real: seis casos de login/logout pasaron y la cuenta efímera se eliminó. No se probó login dentro de Docker ni desde un dominio desplegado. Faltan revisión del artefacto final y CI del SHA; TD-DEP-001 continúa abierta hasta decidir su cierre.

Se mantienen las demás puertas de candidata, en particular presupuesto acumulado, retención operativa, RAG y aceptación. No hubo mediciones adicionales ni llamadas de IA, y V1/VPS no se modificaron.

## Paquete de staging local, 7 de diciembre

Se preparó `compose.staging.yml` con cinco servicios normales (web/API Verity, API MBA y dos DB privadas) y dos tareas de migración bajo perfil manual. Las tres imágenes de aplicación arrancan solo con secretos montados, Firebase de staging, destinos de DB fijados y trabajos/IA desactivados. UI y API Verity se publican únicamente en loopback del host; MBA y PostgreSQL quedan sin puertos de host. Ambas API tienen sonda de DB; se retiró la ruta temporal que lanzaba errores a Sentry. El preflight exige digest de imágenes, secretos externos y destino HTTPS distinto de V1. Los ensayos locales con valores ficticios cubren estructura, builds y arranque limitado, según el [expediente](../../../deploy/v2/README.md).

La puerta de entrega permanece abierta: faltan imágenes finales publicadas, configuración privada del VPS, inventario de V1/n8n/proxy, dominio/TLS, migraciones y restauración ensayadas, uso por roles desde el dominio y aceptación específica de candidata. El preflight no autoriza despliegue ni sustituye estas verificaciones. La IA de pago sigue apagada y no se consumió presupuesto en este avance.
