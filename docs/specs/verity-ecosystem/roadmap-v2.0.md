# Verity News 2.0: plan maestro hasta producción

Fecha: 2026-11-13. Estado: V2-01 completado como diagnóstico; V2-02 de correcciones pendiente. Base local revisada: eb2fb01, rama integration/verity-ecosystem, árbol limpio antes de este cambio documental. main local permanece en f081f4c. Este documento sustituye el itinerario anterior para los trabajos futuros; los informes previos conservan su valor y sus límites históricos.

## Objetivo y reglas de avance

Entregar Verity News 2.0 con la experiencia principal de noticias, MBA integrado para lectores y AI Observer privado para administración; revisado y aceptado en local, reproducible en CI, ensayado antes del corte y finalmente publicado en https://verity.davlos.es.

David confirma que la versión anterior ya está desplegada en ese dominio, en un VPS IONOS con Ubuntu24.04, 6 CPU, 8 GB RAM, 240 GB y n8n. Son datos aportados por el usuario: no se ha inspeccionado el servidor ni determinado el commit, imágenes, esquema o configuración realmente desplegados. main no se considera por ello la versión productiva exacta.

La versión actual seguirá atendiendo tráfico durante revisión, correcciones y pruebas locales. El orden obligatorio es: revisión local → correcciones/deuda → integración conjunta → pruebas de uso con David → candidata aceptada → CI y ensayo de despliegue → sustitución controlada → comprobación y estabilización. No sustituir la versión antigua antes del cierre local y del ensayo de retorno.

El diagnóstico V2-01 ya tiene [informe](v2-audit.md), [backlog](v2-backlog.md) y [matriz AC](v2-acceptance-matrix.md); el siguiente trabajo es V2-02. Este plan no ejecuta código, proveedores, inspección remota, migraciones, publicación o despliegue. Las operaciones externas se concretarán con destino, alcance y revisión aplicables; presupuestos IA anteriores permanecen cerrados.

## 1. Punto de partida: evidencias y límites

| Área | Estado contrastado | Lo que falta para la v2.0 |
| --- | --- | --- |
| Entorno | Harness, bases desechables, versiones y comandos preparados. | Reproducción conjunta de producto y empaquetado de entrega. |
| Verity | Funciones existentes conservadas en código y regresiones parciales. | Auditoría completa de consulta, búsqueda, detalle, análisis, chat, cuotas, perfil y favoritos con el alcance final. |
| MBA | Lectura bajo /medios, filtros, detalle, comparación, muestra y fechas observadas. Cinco recorridos con API/DB reales, snapshots iguales y cero proveedores. | Pruebas conjuntas con el resto del producto y aceptación de uso. |
| AI Observer | Autorización y denegación implementadas, contratos y datos parciales probados en lotes. | Recorrido positivo completo de administrador y pruebas conjuntas de privacidad, fallos y fuentes reales de prueba. |
| Firebase | Proyecto staging separado verity-news-staging-768c7. Veinticuatro checks reales de autorización y seis checks visuales email/contraseña correctos; identidades efímeras retiradas. | El login visual usó API de aplicación inerte: falta conectar toda la cadena local y el dominio desplegado. Google y registro visual no están acreditados. |
| Calidad | Último harness: 263 pruebas. En el lote de calidad: Verity backend947, frontend358; MBA backend244, frontend28, con tipos/build y lint frontend correctos. | Son resultados de commits/lotes concretos, no una ejecución global recién repetida ni aceptación final del producto. |
| Cobertura | Verity supera sus cuatro umbrales80%; MBA supera80% de líneas configurado. Sin rebaja de umbrales. | Verificar también la zona crítica100/80/0 de CALIDAD, con casos de negocio; una media global no la sustituye. |
| Integración/CI | Suites DB:108 Verity y14 MBA; workflow de seis jobs preparado, incluidos lector real y DB. | Publicación y primera ejecución remota limpia todavía pendientes. |
| RAG/embeddings | D3 abierta, sin sustituto/índice nuevo seleccionados y validados. TD-RAG-001/002 abiertas. | Resolver dependencia real de búsqueda/chat y calidad antes de publicarlas como funcionales. |
| Operación | Retención180/30 validada/configurable con preview sin borrados; límites administrativos por proceso. | Retención efectiva, presupuesto monetario global y preparación operativa del despliegue. |
| IONOS | Destino comunicado; [plan técnico](staging-deployment-plan.md) disponible. | Inventario real, dominio de ensayo, acceso, recetas verificadas, backups/restauración y convivencia con V1/n8n. |

Fuentes: [especificación y AC01–AC14](spec.md), [calidad local](phase5-operational-quality.md), [integración DB](database-ci-validation.md), [lector automatizado](reader-ci-validation.md), [Firebase real](firebase-staging-validation.md), [login visual](firebase-browser-validation.md), [deuda](technical-debt.md), [CALIDAD](../../CALIDAD.md). No se han repetido esas suites para redactar este plan.

## 2. Alcance final y política de deuda

El núcleo de entrega conserva Verity como entrada, MBA con dominio/backend/base propios y AI Observer privado. El frontend MBA legado mantiene compatibilidad/build/tests, pero su publicación separada es opcional. No introducir una segunda aplicación pública por inercia ni ampliar monetización, proveedores o frameworks sin necesidad del alcance.

| Pendiente | Tratamiento y momento de cierre |
| --- | --- |
| TD-RAG-001: contadores/evidencia del proveedor | Identificar incompatibilidad sin relajar guardas; regresiones y evaluación real presupuestada cuando corresponda. Resolver antes de activar el RAG afectado. |
| TD-RAG-002: embeddings/migración | Auditar primero las rutas activas; elegir modelo con evaluación, probar índice separado/backfill y corte/retorno. Bloquea certificar búsqueda/RAG como listos. |
| TD-OPS-001: retención efectiva | Procedimiento, identidad, preview, programación y alertas; prueba aislada antes de certificar o activar retención en producción. |
| TD-OPS-002: presupuesto global IA | Importe/periodo decididos por David, reservas persistentes/atómicas y tratamiento de costes desconocidos antes de habilitar IA compartida de pago. Rate limits no equivalen a límite de factura. |
| Bootstrap/jobs, Dockerfile y readiness | Revisar y corregir antes del ensayo de despliegue: migraciones separadas, activación explícita de tareas y comprobación real de DB. |
| Asserts legacy permisivos y advertencias | Fortalecer los que cubran contratos críticos; clasificar las 45 advertencias frontend del lote anterior y corregir las relevantes. No imponer cambios cosméticos globales sin impacto. |

No cerrar deuda mediante una etiqueta o una exclusión de pruebas. No basta con dejar apagado el prototipo nuevo si la búsqueda/chat activos dependen del camino no validado. Con el alcance actual, los criterios de recuperación y regresión siguen siendo obligatorios. Una eventual reducción funcional exige decisión explícita de David y actualización previa de especificación/AC/UI; no queda aprobada por este plan.

Toda deuda aplazada tendrá motivo, impacto, mitigación comprobada, responsable, condición de cierre y revisión prevista. No llega a producción ningún bloqueo de seguridad, pérdida de datos o flujo esencial incluido que no funcione. Las capacidades que no se entreguen no se presentarán como disponibles.

## 3. Itinerario y puertas de salida

| Hito | Trabajo principal | Entregable y condición para avanzar |
| --- | --- | --- |
| V2-01 — Diagnóstico local integral | Revisar arquitectura, contratos, configuración, permisos, UI y rutas realmente activas; mapear AC01–AC14 y riesgos de cada módulo. Inventariar dependencias y deuda sin tocar producción. | Informe de auditoría y backlog único priorizado, con archivos/reproducción/impacto/AC afectados y evidencia que falta. Alcance propuesto de v2.0 revisable. |
| V2-02 — Correcciones y deuda de entrega | Corregir seguridad/privacidad y errores de flujos esenciales; resolver deuda RAG/OPS aplicable, fallos de integración y usabilidad. Trabajar en lotes pequeños con regresiones. | Cada incidencia cerrada con cambio, revisión y pruebas. Sin bloqueos críticos o de función esencial; deuda aplazada justificada y aceptada. |
| V2-03 — Validación conjunta en local | Arrancar la cadena navegador/Next/Verity/MBA/DB/Observer con datos y destinos aislados, Firebase staging e identidades propias. Probar fallos y roles además del éxito. | Matriz AC con evidencia por commit; integración sin mocks de los componentes cuya integración se acredita. Tipos/build/lint/cobertura/gates aplicables correctos. |
| V2-04 — Pruebas de uso con David | Ejecutar el guion de la sección4 en escritorio y móvil. Observar tareas reales, registrar errores/confusión y prioridades. Corregir y repetir al menos una segunda ronda de los puntos afectados. | Acta local: tareas completadas, incidencias, correcciones repetidas y aceptación expresa del comportamiento/alcance. Una prueba técnica no sustituye esta aceptación. |
| V2-05 — Candidata local y congelación | Revisar AC01–AC14, documentación, permisos, configuración y deuda. Fijar una candidata inmutable y notas de versión; cambios posteriores generan otra candidata. | v2.0.0-rc.1 o posterior identificada por SHA; producto aceptado localmente y ausencia de bloqueos abiertos de entrega. No etiquetar estable todavía. |
| V2-06 — Revisión de código y CI remoto | Revisar diff completo contra la referencia correcta, reconciliar divergencia de ramas sin sobrescribir trabajo y preparar PR. Publicar dentro del alcance acordado, ejecutar los seis jobs reales en Linux y configurar protección aplicable. | CI remoto verde sobre el SHA candidato; revisión completada. Mantener comprobaciones manuales/externas que CI no cubra; corregir fallos y volver a validar sin rebajar controles. |
| V2-07 — Ensayo de entrega sin sustituir V1 | Inventariar VPS/V1/n8n en modo lectura; preparar imágenes/compose y configuración; backups y restauración probados; ensayar migraciones/retorno y desplegar candidata en entorno separado si capacidad lo permite. | Paquete concreto revisado, staging sano y pruebas desde su dominio. Integridad de datos/identidad y convivencia verificadas; procedimientos de cambio y retorno ejecutables. |
| V2-08 — Sustitución por v2.0 | Revisar go/no-go, backup final y política de escrituras. Promover el artefacto/configuración de producción verificados, ejecutar migraciones acordadas y cambiar tráfico de forma controlada en verity.davlos.es. | v2.0.0 identificada, salud/HTTPS/login/roles/noticias/MBA/Observer correctos en dominio público; datos preservados y V1/n8n sin interferencias ajenas al corte. |
| V2-09 — Estabilización y cierre | Vigilar errores, disponibilidad, consumo, latencias, tareas y datos durante la ventana acordada; verificar alertas/backups y resolver incidencias de salida. Retirar recursos antiguos solo cuando sea seguro. | Acta de entrega con SHA/imágenes, comprobaciones de producción, deuda residual, manual operativo y responsable. Cierre al demostrar servicio estable, no solo contenedores arrancados. |

Dependencias: V2-01 → V2-02/V2-03 iterativos → V2-04 → V2-05 → V2-06 → V2-07 → V2-08 → V2-09. La preparación documental de entrega puede avanzar en paralelo, pero ningún despliegue sustituye las puertas locales. Una corrección posterior a aceptación exige repetir las comprobaciones afectadas.

La evidencia de entrega se vincula al SHA final: si la reconciliación o el merge con main genera un commit distinto, repetir CI y las comprobaciones afectadas sobre ese resultado antes de etiquetar v2.0.0. El verde de una candidata anterior no acredita automáticamente el merge.

El frontend se identifica también por configuración de build: Firebase y otras NEXT_PUBLIC pueden cambiar entre staging y producción. Preparar, identificar y comprobar el artefacto productivo con su configuración propia antes del corte; no darlo por validado únicamente por haber probado la imagen de staging. Promover imágenes inmutables de cada entorno y registrar sus referencias.

No se fija una fecha de lanzamiento sin conocer el backlog de V2-01 y la disponibilidad de las pruebas con David. Tras ese diagnóstico se estimarán lotes/esfuerzo y calendario; el criterio de avance es evidencia y aceptación, no una fecha artificial.

## 4. Guion mínimo de pruebas de uso e integración local

Preparar fixtures coherentes, cuentas de visitante/lector/admin y al menos dos usuarios para privacidad. Mantener pruebas y datos separados de producción. Identificar claramente datos ficticios y resultados IA simulados. Si un objetivo exige proveedor real, preparar protocolo/corpus/criterios y obtener presupuesto nuevo antes de ejecutar; nunca reutilizar permisos consumidos.

| Recorrido | Qué debe comprobarse |
| --- | --- |
| Noticias y navegación | Portada, temas, filtros, paginación, detalle, fuentes, enlaces directos, volver/avanzar y búsqueda según contrato final. |
| Sesión y cuenta | Login, persistencia, logout, errores, cuenta deshabilitada/revocada; registro o Google solo si se incluyen y configuran expresamente. |
| Datos personales | Perfil/favoritos propios y su persistencia; un segundo usuario no accede ni altera datos del primero. |
| Análisis y chat | Respuestas, citas/abstención y fallos según alcance; paywall422, planes, cuotas, caché, coste y proveedor indisponible. No acreditar calidad con dobles. |
| MBA | Catálogo, país, búsqueda/orden, detalle, comparación de dos medios y retorno a noticias con contexto conservado. |
| Muestra y transparencia | Cero/cuatro/cinco análisis, empate, fechas desconocidas/parciales y diferencia entre sincronización RSS y fecha de análisis. Comprensión del límite de metadatos. |
| AI Observer administrador | Acceso real, resumen/ejecuciones/prompts/comparación, filtros, datos desconocidos/parciales y ausencia de secretos/PII. |
| Denegación y operaciones | Visitante401, lector403, revocación y acceso directo; sin consultas privadas/escrituras/IA tras denegar. Operaciones autorizadas con límites y auditoría. |
| Disponibilidad | MBA caído sin inutilizar noticias; una/dos fuentes Observer caídas; Firebase/proveedor sin respuesta con error controlado y sin acceso alternativo. |
| Uso y accesibilidad | Escritorio/móvil, teclado/foco, mensajes legibles, cargas/vacíos/errores, controles reconocibles y cierre/recuperación de paneles. |

Cada hallazgo tendrá ID, rol/dispositivo, pasos, resultado esperado/observado, severidad, evidencia saneada, responsable, commit de corrección y prueba de repetición. Clasificación: P0 seguridad/pérdida grave/indisponibilidad; P1 flujo esencial o contrato roto; P2 problema de uso con alternativa; P3 detalle menor. P0/P1 abiertos bloquean la candidata; el aplazamiento de P2/P3 requiere impacto conocido y aceptación. Esta clasificación no rebaja los bloqueos P1 ya registrados.

## 5. Cómo conservaremos V1 y sus datos

1. Identificar de forma verificable versión/imágenes, configuración, proxy/TLS, bases y volúmenes de V1; no asumir equivalencia con main o con los scripts actuales.
2. Conservar usuarios y UID del Firebase productivo, perfiles, favoritos, cuotas, suscripciones y datos válidos. El proyecto Firebase de staging no sustituye al productivo en el corte. Revisar claims administrativos sin elevar roles masivamente ni convertir suscripciones en administración.
3. Ensayar migraciones sobre una copia autorizada y saneada o datos representativos; registrar diferencias de esquema y compatibilidad. Verity/MBA conservan esquemas, propietarios y migraciones independientes. No usar reset o seeds de test contra producción.
4. Probar backup/restauración en un destino independiente. Definir pérdida máxima y tiempo de recuperación aceptables antes del corte; incluir las escrituras posteriores al backup en la estrategia de retorno.
5. Preferir cambios de esquema compatibles y un cambio de tráfico reversible. Si hace falta una ventana o pausa de escrituras, acordarla y comprobar que evita divergencia; no prometer cero interrupción sin ensayo.
6. Retener imagen/configuración V1 y recursos necesarios para volver. Restaurar una DB puede perder escrituras posteriores: el rollback debe contemplar aplicación y datos, no solo cambiar la imagen.
7. Definir señales de retorno antes del cambio: fallo de identidad/roles, pérdida/inconsistencia de datos, flujo esencial roto o degradación que supere límites acordados. Comprobar después del retorno los mismos flujos esenciales.

## 6. Entrega en IONOS y convivencia

Topología mínima: frontend principal, backend Verity, backend MBA y bases separadas; frontend MBA legado público solo si se decide. Un proxy HTTPS expone rutas concretas; DB/cache no se publican a Internet. Configuración de staging y producción separada, con variables públicas de Next fijadas en cada build y secretos únicamente en servidor.

Preparar recetas ajustadas a Node24.11.0/npm11.6.1 y lockfiles; generar ambos Prisma locales. El Dockerfile antiguo no constituye una receta válida sin revisión: Node20, healthcheck/puerto incoherentes y migraciones al arrancar. Controlar jobs automáticos Verity y escrituras de bootstrap MBA; IA, ingesta y limpiezas tienen activación/identidad/ámbito explícitos. Medir readiness con DB y no confundirla con proceso vivo.

Antes de alojar V1 y candidata a la vez, medir RAM/CPU/disco y carga de n8n. Los 8GB declarados no prueban capacidad de convivencia. Construir fuera del VPS o secuencialmente si compite por recursos; usar proyecto/red/volúmenes propios y no reemplazar el proxy o los certificados de n8n. Si no cabe un ensayo paralelo, revisar el destino de staging antes de comprometer producción.

Se conserva verity.davlos.es como destino productivo indicado por David. El dominio temporal de staging, acceso autorizado, arquitectura real, proxy actual, backups y mecanismo de entrega siguen pendientes; no bloquean V2-01 a V2-05. [Plan técnico de detalle](staging-deployment-plan.md).

## 7. Forma de trabajo y responsabilidades

- Mantener especificación → tarea concreta → implementación → revisión → pruebas → evidencia. Cada lote declara archivos/AC/propietario, condiciones de cierre y riesgos; commits separados y trazables.
- Utilizar subagentes en tareas independientes con propiedad de archivos, puertos y recursos explícita; revisión del conjunto antes de integrar. No instalar un framework de orquestación por sí mismo.
- El asistente prepara diagnóstico, correcciones, harness, guiones y evidencia. David define prioridades/alcance de producto, participa en UAT, decide presupuestos y acepta candidata y corte concreto. Las credenciales se configuran de forma privada.
- Mantener un backlog y una matriz AC como fuentes únicas para el cierre; informes históricos no sustituyen pruebas del SHA candidato. No sumar ejecuciones repetidas para aparentar más cobertura.
- Los cambios de comportamiento actualizan spec/ADR; los avances actualizan este roadmap y el registro. No convertir una propuesta en decisión aprobada.

## 8. Condición de objetivo alcanzado

La v2.0 está entregada cuando el alcance acordado y los AC aplicables tienen evidencia vigente, las pruebas locales y de David están aceptadas, el SHA pasó CI remoto y ensayo de entrega, la migración/retorno están probados, verity.davlos.es sirve la versión2.0 con datos/identidad preservados y la ventana de estabilización termina con salud y operación comprobadas. Debe quedar documentada la deuda residual y el procedimiento de recuperación.

## 9. Próxima tarea ejecutable

V2-01 se cierra con16 incidencias nuevas (12P1/4P2), cuatro deudas existentes y matriz de aceptación abierta. Iniciar V2-02 por el lote de privacidad/DTO y separación de identidad descrito en [v2-backlog.md](v2-backlog.md), con regresiones antes de dar cada corrección por cerrada. No avanzar ahora al VPS, a nuevas llamadas IA de pago o a reemplazar V1 por el simple hecho de disponer de este plan.
