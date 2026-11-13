# Matriz de aceptación v2.0 tras V2-01

**Actualización Hito3:** AC01/AC12 siguen abiertos. Ya existe índice paralelo/backfill y conexión de rutas probados con datos sintéticos, pero la validación reservada real quedó incompleta. No existe aprobación de calidad ni aceptación de candidata. [Evidencia y límites](hito3-local-results.md). Los estados históricos inferiores no convierten esta implementación en una función productiva aprobada.

Fecha: 2026-11-13. Código auditado:65f1df4. Fuente normativa: [spec.md](spec.md); incidencias en [v2-backlog.md](v2-backlog.md). AUDnnn abrevia V2-AUD-nnn. Esta matriz distingue evidencia histórica, inspección y sondas actuales de aceptación final. Ningún AC se da por cerrado para la candidata completa en este hito.

| Criterio | Estado vigente | Objetivo | Evidencia / bloqueo | Comprobación restante |
| --- | --- | --- | --- | --- |
| AC01 | Parcial; RAG pendiente | Flujos Verity y aislamiento | Correcciones auditadas y cadena Firebase real A/B correctas; cuotas/concurrencia en DB desechable; parser reforzado. | Cerrar RAG/espacio, QA-02 y aceptación integral antes de candidata. |
| AC02 | Lector local validado; UAT pendiente | Lectura MBA sin efectos | Cinco recorridos reales,8 tablas idénticas y contadores externos0 en el backend; cadena conjunta sin cambios MBA. | Aceptación de la candidata final con David. |
| AC03 | Regresiones y cadena local correctas | Observer denegado a no-admin | Persistencia limitada a público, purga por UID; denegaciones reales de lector/anónimo y ausencia de datosA tras loginB. | Revisión final de privacidad y aceptación, sin confundir acceso lector con rol admin. |
| AC04 | Cadena local positiva validada | Observer administrativo | Cuatro APIs agregadas con ambas fuentes/DB y panel visible con Firebase real; sin secreto interno deniega. | Revisión de entrega/configuración sobre artefacto candidato. |
| AC05 | Denegaciones locales verificadas | POST MBA sin efectos | Pruebas de permisos, denegaciones reales a visitante/lector y snapshots completos idénticos. | Repetir pruebas afectadas si cambian roles, rutas o empaquetado. |
| AC06 | Correcciones locales; O2 abierto | Operaciones controladas | Telemetría defensiva, pendientes antes de500 y cuotas atómicas verificadas;4EUR de prueba no es presupuesto productivo global. | TD-OPS-002 antes de habilitar IA productiva compartida. |
| AC07 | Fixtures/fechas validados; UAT pendiente | Muestra/cohorte | Recorrido lector real confirma6/2 muestras, fechas y cobertura; criterios mínimos conservados. | Comprensión y tareas de David en la candidata conjunta. |
| AC08 | DTO corregido; revisión factual pendiente | Transparencia MBA | Respuesta cruda/errores internos omitidos de API pública; límites/fechas visibles. | Revisión humana de mensajes y calidad según alcance. |
| AC09 | Parcial validado localmente | Observer con fuente caída | Regresión de fuente200 malformada y fallo real MBA detenido:200 agregado conserva Verity y marca MBA no disponible. | Repetir si cambian contratos/operación. |
| AC10 | Evidencia local diferenciada | Fallos e identidad | Caída real MBA, cuenta desactivada401 y token revocado401; errores de identidad/ambas fuentes cubiertos por pruebas aisladas. | No atribuir a Firebase real los fallos simulados de indisponibilidad; revisión de entrega. |
| AC11 | Caída aislada comprobada | Independencia noticias/MBA | MBA detenido: noticias200, proxy lector503 y Observer parcial200. | Ensayo de recuperación/operación y aceptación según candidata. |
| AC12 | Bloqueado por D3/RAG | Búsqueda/chat/espacio | Calibración V3 elegible sin elección ni reservado evaluado; modelo/índice activo sin cambio. | Decisión D3, validación independiente, namespace/backfill paralelo y corte/retorno probado. |
| AC13 | Técnica local parcial; UAT pendiente | Navegación y uso | Filtros rápidos corregidos; historial/retorno/móvil del lector5/5; cambio real de cuenta correcto. | Guion de David en escritorio/móvil/teclado y segunda ronda de correcciones. |
| AC14 | Correcciones funcionales verificadas; cierre final pendiente | Privacidad y permisos | DTO privado excluido, UID/cache/perfil, autenticación actual y pruebas reales de almacenamiento/denegación. | Revisión global de logs/configuración y privacidad de la candidata; no certificada por recuento de tests. |

## Correcciones y validación posterior — revisión3

Los16 hallazgos tienen implementación local con regresiones. El [informe de ejecución](v2-local-validation.md) distingue tests unitarios, DB desechable, Firebase/navegador y evaluación IA real; no se conserva la afirmación de «sin nuevas pruebas» como estado vigente. La tabla recoge la evidencia local vigente; el diagnóstico histórico de65f1df4 permanece en la auditoría y sus reproducciones. Ningún estado de prueba sustituye la aceptación de una candidata completa.

AC01/AC12 siguen abiertos por RAG/espacio/migración, aunque sus defectos auditados de sesión/cuota/DTO estén corregidos. AC03/09/14 disponen de nuevas regresiones de persistencia/contratos/identidad. AC02/04/05/10/11 necesitan la evidencia final de cadena y fallos, además de las pruebas parciales. AC07/08/13 conservan revisión de comprensión y UAT de David. Ningún AC se declara aceptado para candidata por el recuento global.

## Dependencias revisadas de cierre

La revisión2 del [roadmap](roadmap-v2.0.md) estableció estas dependencias; la revisión3 registra la ejecución local posterior sin dar por cerrados los AC. Casos de regresión desde 02A y cada lote; cadena conjunta por etapas, con QA-03-local y riesgos de integridad controlados antes del arranque estándar. La prueba formal con David llega después del cierre técnico de P1, RAG/OPS aplicables y QA01/02. P2 que impida un AC o tarea incluida no admite aceptación por mero aplazamiento.

- AC01/AC12 dependen del recorrido crítico R1/R2, no solo de corregir las16 incidencias; si cambia alcance, actualizar spec/AC/UI con aceptación antes de candidata.
- AC03/AC14 requieren tanto el servidor 02B como estado/persistencia 02C y prueba real A→anónimo→B; los antiguos checks SDK administrativos no sustituyen autenticación ordinaria.
- AC06 requiere 02D/02E/02F y O2 según la operación incluida: integridad/idempotencia, cuota personal y presupuesto global son obligaciones distintas.
- AC09/AC10 requieren contrato por fuente y fallo seguro de identidad; un200 del proveedor no basta para marcar datos disponibles.
- Ninguna candidata se acepta con P0/P1 abiertos, ni por un verde de otro SHA o de un frontend configurado para otro entorno.

## Preparación de las pruebas de uso locales

Sin ejecución de UAT ni aceptación de David todavía. Preparar visitante, lectorA, lectorB y administrador de prueba; datos sintéticos o autorizados y destinos aislados. Las pruebas que necesiten IA real tendrán plan/presupuesto específico. No usar credenciales o datos de V1 por conveniencia.

| Tarea de David | Caso de preparación | Resultado a observar |
| --- | --- | --- |
| Encontrar una noticia y volver | Portada, tema, búsqueda y detalle, historial y filtros. | Resultado coherente, estado conservado, fuentes y carga comprensibles. |
| Usar favoritos y perfil propios | Crear/consultar favoritos y preferencias con A; repetir con B. | Persistencia propia y ausencia de datos de la otra cuenta. |
| Cambiar de identidad con datos calientes | A carga análisis/perfil, salir, abrir B; respuestas lentas/invertidas. | Sin reutilización de datos/plan/tokens de A. Ejecutar tras AUD002–004. |
| Agotar una cuota y recuperarse | Fixtures al límite, cambio de periodo y dos peticiones concurrentes. | Denegación previa al coste, mensaje útil y contadores consistentes. |
| Analizar/chat según alcance | Artículo permitido, paywall, sin evidencia, proveedor no disponible. | Contrato y límites preservados; simulación y evidencia real diferenciadas. |
| Explorar y comparar medios | País/filtros, dos medios, muestra insuficiente, fechas parciales y vacío. | Comparación comprensible y retorno con contexto; sin disparar IA en lectura. |
| Administrar con el rol correcto | Abrir Observer y refrescar fuentes; repetir como lector. | Operación autorizada y denegación sin efectos, datos parciales correctos. |
| Recuperarse de fallos | Perfil500, una fuente Observer malformada, MBA caído. | Error persistente con reintento/retorno; partes sanas utilizables. |
| Usar móvil y teclado | Repetir recorridos prioritarios con viewport móvil y sin ratón. | Foco, controles accesibles, sin desbordamientos ni acciones inaccesibles. |

Registrar ID de tarea/incidencia, rol, dispositivo, resultado esperado/real, impacto, evidencia saneada, commit y repetición. Dos rondas: descubrimiento y comprobación de correcciones. La aceptación la realiza David; no se deduce de un test automatizado.
