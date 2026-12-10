# Paquete B: contrato del primer lote

Autorizado por David el 10 de diciembre de 2026. Base de trabajo `03a5a8d`, rama `feature/v2-admin-dashboard`. Lote de lectura: no mutaciones, migraciones, roles nuevos, llamadas IA, purgas o publicación. Verity/MBA mantienen sus bases. La app habitual queda activa hasta necesitar un reinicio que conserve sus datos para cargar la mejora.

## Dueños y archivos

- Backend Verity: rutas/consultas nuevas `admin-dashboard`, registro en server, adaptador Firebase de lectura de usuarios y exportación inerte del catálogo efectivo, pruebas de ese ámbito.
- Backend MBA: rutas/consultas nuevas `admin-dashboard`, registro en routes y pruebas de su dominio.
- Frontend: layout/páginas/componentes/hooks administrativos nuevos, enlace Sidebar y sus pruebas. Reutiliza AI Observer sin reescribirlo.
- Coordinador: tipos frontend, proxy Next, adaptador local solo lectura, documentación, integración y evidencia. Cada editor mantiene su lista exclusiva y no toca archivos de otro.

## DTO congelado para este lote

Definiciones en `frontend/lib/admin/types.ts`, copiadas conceptualmente en cada dominio sin dependencia inversa. Sobre `success:true,data,meta` con schemaVersion `verity-admin/v1`, observedAt, period null/UTC, sources y partial. Métrica: value, unit, state, source, asOf. Desconocido null; estados available/unavailable/stale/not_instrumented. No históricos o DAU inventados.

Verity `GET /api/admin/overview`: data module=verity, environment y metrics con claves `articles`, `articlesWithImage`, `analyzedArticles`, `profiles`, `freeProfiles`, `premiumProfiles`, `activeUsers`, `firebaseIdentities`, `rssReferences`, `rssUniqueFeeds`, `pendingEmbeddingJobs`, `databaseBytes`. Actividad y total Firebase no medidos: null/not_instrumented; no barrer usuarios para contar.

MBA `GET /api/admin/overview`: module=mba y métricas `countries`, `outlets`, `feeds`, `activeFeeds`, `articles`, `completedAnalyses`, `pendingAnalyses`, `databaseBytes`. Solo consultas a su propia DB. Estado parcial si una consulta no disponible; nunca exponer causa privada.

Verity lecturas adicionales: `/users?limit=20&cursor=...` (máximo100; cursor opaco acotado), `/users/:uid`, `/access-policies`, `/sources`, `/configuration`. Usuarios: Firebase página acotada y perfiles por UID; sin upsert, texto privado, claims arbitrarios, passwordHash o tokens. B no incorpora búsqueda por correo ni logging de esos filtros; se concreta en C. Fuentes: catálogo actual de RSS, sin red; historyAvailable=false no equivale a historial de ingestas. Políticas: defaults mensuales efectivos FREE/PREMIUM; cuota sola no habilita chat. Config: campos enumerados, nunca dotenv/secretos.

Proxy Next `GET /api/internal/admin/{overview,users,access-policies,sources,configuration}`. Overview verifica identidad primero mediante D2 y agrega ambos dominios por HTTP, con origen fijo de servidor, timeouts, redirecciones rechazadas y DTO saneado. Cualquier401/403 de una fuente invalida el resultado, nunca se muestra como parcial. Fuente503/caída permite parcial solo tras autorizar. Datos locales los obtiene un adaptador fijo y solo lectura; no consulta el portal3166, ejecuta comandos ni lee private.json.

Adaptador local: lectura de cinco archivos fijos ya emitidos: capacidad, política, backup, preview y presupuesto saneado. El monitor local existente inspecciona el guard canónico sin modificarlo y emite `admin-budget-status.json` al arrancar/en su ronda de mantenimiento; el servidor Next solo lee ese resumen, nunca el ledger ni sus intentos. Capacidad/presupuesto de más de 120 segundos y backup/preview de más de 26 horas se marcan stale; ausentes, desconocidos. Archivos acotados, sin symlinks/rutas del cliente y sin contenido privado. Abrir el panel no inicia `checkSpace`, medidas con escritura, tareas o llamadas a proveedores.

## Puertas de comprobación

Autorización antes de DB/listUsers/archivos, no-store, validación de filtros/cursor y DTO, sin incremento de perfiles/filas/trabajos, degradación MBA, cache A→logout→B y revocación. Unitarias con dobles; integración solo desechable55432/33; interfaz desktop/móvil y posterior carga local preservando datos. Claims owner/capacidades y todas las escrituras C-E permanecen pendientes.
