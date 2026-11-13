# Matriz de aceptación v2.0 tras V2-01

Fecha: 2026-11-13. Código auditado:65f1df4. Fuente normativa: [spec.md](spec.md); incidencias en [v2-backlog.md](v2-backlog.md). AUDnnn abrevia V2-AUD-nnn. Esta matriz distingue evidencia histórica, inspección y sondas actuales de aceptación final. Ningún AC se da por cerrado para la candidata completa en este hito.

| Criterio | Estado | Objetivo | Evidencia / bloqueo | Comprobación de cierre |
| --- | --- | --- | --- | --- |
| AC01 | Bloqueado | Flujos de Verity y aislamiento | AUD001/002/004/005/006/007/008/009/012/015/016; regresiones parciales no acreditan los controladores ni la cadena conjunta. | Corregir incidencias y probar visitante/A/B/admin con cuotas, análisis/chat, perfil y favoritos reales de prueba. |
| AC02 | Evidencia local previa; cierre conjunto pendiente | Lectura MBA sin efectos | Cinco recorridos previos con ocho tablas idénticas y contadores externos0; no se repitieron aquí. | Repetir al integrar la candidata y verificar ausencia de escrituras/IA durante lectura. |
| AC03 | Bloqueado en persistencia cliente | Observer denegado a no-admin | Guardas/denegaciones previas correctas; AUD003 permite serializar datos administrativos montados. | Excluir persistencia privada y comprobar UI/API/almacenamiento tras logout/cambio de identidad. |
| AC04 | Parcial | Observer positivo como administrador | Firebase real acredita factories/SDK; todavía no toda la cadena navegador→proxy→ambas fuentes/DB con rol real de prueba. | QA-01 con sesión administrativa, acceso directo, cuatro APIs y secreto servidor correcto/incorrecto. |
| AC05 | Parcial con evidencia previa | Denegación de POST MBA sin efectos | Rutas con requireAdmin y pruebas anteriores; no se han arrancado servicios o DB en este hito. | Repetir todos los endpoints con visitante/lector y snapshots/contadores, después de los cambios. |
| AC06 | Bloqueado | Operaciones controladas e idempotencia | AUD009/010/014; límites por proceso existentes no resuelven cuota global ni todos los reintentos. TD-OPS-002 abierta. | Corregir los fallos, probar concurrencia/reutilización y resolver presupuesto antes de habilitar IA compartida de pago. |
| AC07 | Evidencia local previa; UAT pendiente | Muestra mínima y fechas/cohorte | No se detecta un defecto nuevo en mínimo5/empate/cobertura; AUD014 afecta al avance del procesamiento, no cambia la regla de distribución. | Fixtures0/4/5/empate/fechas ausentes y comprensión por David en la candidata conjunta. |
| AC08 | Parcial | Transparencia del análisis MBA | Fixtures/UI previos muestran límites de metadatos; esta auditoría no evalúa calidad IA real. | Revisar mensajes y DTO públicos; si se evalúa proveedor real, protocolo y presupuesto nuevos antes de ejecutar. |
| AC09 | Bloqueado | Observer parcial | AUD013 reproduce500 si una fuente responde JSON válido con contrato incompleto, aunque la otra está sana. | Validación por fuente, parcial correcto y fuente caída identificada. |
| AC10 | Parcial | Fallo controlado y denegación por identidad | Pruebas previas de caídas/denegación existen; falta repetir la cadena y cubrir payload inválido sin revelar diagnóstico crudo. | QA-01 con ambas fuentes caídas, identidad no disponible y respuestas saneadas. |
| AC11 | Parcial | Independencia de MBA y noticias | Separación de backends y estados UI observados; todavía no un recorrido conjunto actual con fallos inducidos. | Interrumpir MBA aislado y comprobar que noticias siguen funcionando, datos antiguos/vacíos y retorno. |
| AC12 | Bloqueado por deuda conocida | Embeddings/indexación y búsqueda/chat | TD-RAG-001/002 abiertas; AUD001 es además una exposición por la ruta de búsqueda. | Resolver modelo/espacio/abstención y migración paralela según protocolo; cierre de alcance explícito antes de entrega. |
| AC13 | Parcial con evidencia previa | Navegación y uso | Contexto URL y navegación MBA previos conservados; aceptación de teclado/móvil/usabilidad de todo el producto no ejecutada. | Guion UAT de David con enlaces directos, filtros, retorno, foco y controles por rol. |
| AC14 | Bloqueado | Privacidad, permisos y aislamiento | AUD001/002/003/004/005/011; harness seguro pasa263, pero no cierra esos fallos de producto. | Corregir exposición/estado y repetir aislamiento de usuario, denegación y ausencia de datos privados en cliente/logs. |

## Dependencias revisadas de cierre

Revisión2 del [roadmap](roadmap-v2.0.md), sin nuevas pruebas ni cambios de estado de los AC. Casos de regresión desde 02A y cada lote; cadena conjunta por etapas, con QA-03-local y riesgos de integridad controlados antes del arranque estándar. La prueba formal con David llega después del cierre técnico de P1, RAG/OPS aplicables y QA01/02. P2 que impida un AC o tarea incluida no admite aceptación por mero aplazamiento.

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
