# Fase 2 — autorización y límites, validación local

Fecha: 2026-11-12. Base: `d1858dc` en `integration/verity-ecosystem`, más cambios de trabajo locales de esta fase, sin stage/commit/push. Main no se modifica. Decisión: [ADR D2](../../adrs/ADR-001-firebase-administrative-identity.md).

## Resultado y alcance

Se implementa y valida localmente la frontera administrativa. Firebase Auth conserva la identidad; `admin === true` se comprueba en token firmado con revocación y en registro actual en ambos backends. PREMIUM y administración siguen siendo independientes. Las denegaciones no sincronizan perfiles ni acceden al repositorio, proveedores o trabajos de la operación protegida. Configuración/identidad indisponible da 503, no acceso por defecto.

AI Observer exige permiso en servidor antes de montar el panel y antes de consultar fuentes. Sus APIs directas exigen además el secreto interno, sin alternativa CRON. El frontend reenvía el Bearer; los secretos internos permanecen en servidor y no se siguen redirecciones que puedan reenviarlos. Se retiran los bypass de ejecución y sus ejemplos. Identidad caída cierra la respuesta completa; una fuente de datos caída permite respuesta parcial después de verificar permisos. Todas las respuestas administrativas relevantes se marcan `no-store`.

La ruta web del panel sirve una carcasa sin datos ni controles privados. Un visitante se redirige al login; un usuario sin rol ve denegación; el componente administrativo solo se monta después de verificar el rol en servidor. No se introduce autenticación por cookies. Los datos privados se separan por UID en caché y se descartan al desmontar las consultas. La UI revalida al recuperar foco y se oculta ante 401/403 de los datos.

## Matriz de acceso verificada

| Vía | Visitante/token inválido | Usuario sin admin, incluido PREMIUM | Admin válido | Sin identidad verificable | Efectos tras denegación |
| --- | --- | --- | --- | --- | --- |
| Verity `GET /api/admin/session` | 401 | 403 | 200, rol explícito; sin alta de perfil | 503 | Sin repositorio de aplicación ni IA |
| Ambos backends, cuatro `GET /api/admin/ai-usage/*` | 401 | 403 | 200 con `ADMIN_API_SECRET` correcto; sin secreto rechaza | 503 | Sin consultas de observabilidad |
| Next, cuatro `GET /api/internal/ai-usage/*` y sesión | 401 | 403 | 200 con fuentes disponibles | 503 | No consulta fuentes tras denegación inicial; no devuelve datos parciales si una fuente deniega identidad |
| Verity `POST /api/analyze/batch`, `/api/ingest/trigger` | 401 | 403 | Controller y límites operativos | 503 | Sin ingestión, batch ni proveedor |
| MBA `POST /api/outlets` | 401 | 403 | 201 con entrada válida | 503 | Sin alta |
| MBA `POST /api/outlets/:outletId/feeds` | 401 | 403 | 201 con entrada/destino válidos | 503 | Sin DNS ni alta |
| MBA `POST /api/feeds/:feedId/{sync,classify-political,analyze-bias}` | 401 | 403 | Controller y límites operativos | 503 | Sin sincronización, clasificación ni IA |
| MBA `POST /api/articles/:articleId/{classify-political,analyze-bias}` | 401 | 403 | Controller y límites operativos | 503 | Sin clasificación ni IA |
| Lecturas públicas Verity/MBA | Datos existentes según contrato | Datos existentes según contrato | Igual lectura | No exigen rol para lectura pública | No disparan ingestión |
| Cron Verity `/api/ingest/{all,news,status}` | Requiere su secreto de servicio | Una sesión no lo sustituye | El rol tampoco lo sustituye | Política de servicio existente | No usa el secreto de servicio como rol ni permite acceso al panel |

Los casos positivos de administración se ejecutan con verificadores Firebase simulados y resultados controlados de repositorio/IA; las integraciones usan PostgreSQL real desechable. Esta tabla no acredita pruebas con cuentas Firebase reales ni evaluaciones IA reales. Los estados de éxito de los controllers siguen dependiendo de validación, existencia del recurso y disponibilidad del proveedor.

## Cambios de comportamiento intencionales

- Verity deja de autoingerir por middleware, listados vacíos, búsquedas vacías o lecturas locales/provinciales. `refresh=true` en lectura local relee datos guardados y devuelve metadatos `read_only`; no inicia trabajo. La frescura requiere el cron existente o el disparador administrativo. Batch y disparador manual requieren administración; el refresco global del lector deja de estar habilitado para usuarios ordinarios.
- MBA mantiene lectura pública de países, medios, perfiles, feeds y artículos. Se retiran alta de medios/feeds y sincronización/clasificación/análisis de páginas lectoras, conservando filtros. `/outlets/new` responde como página no encontrada. Los componentes de mantenimiento antiguos quedan sin montar; una futura UI administrativa debe enviar Bearer y pasar la misma comprobación.
- Las respuestas de observabilidad proyectan campos operativos permitidos y suprimen metadatos libres, identificadores personales, mensajes de error y otros campos que puedan contener entradas, prompts o secretos. Los errores generales MBA devuelven mensajes públicos fijos; el logger general Verity elimina las cabeceras de secretos admin/cron. El almacenamiento interno no se borra ni transforma. Los prompts del panel son versiones/hashes y metadatos, no cuerpos íntegros.
- La herramienta de altas/bajas conserva claims ajenos al rol, exige aplicación explícita y usa simulación sin red por defecto. No se ha aplicado a ninguna cuenta real.

## Límites iniciales y protección de red

| Variable | Default | Rango |
| --- | --- | --- |
| `VERITY_ADMIN_WRITES_PER_MINUTE` | 10 por UID/minuto | 1–1000 |
| `VERITY_ADMIN_MAX_CONCURRENT_OPERATIONS` | 1 por proceso | 1–10 |
| `MBA_ADMIN_WRITES_PER_MINUTE` | 10 por UID/minuto | 1–1000 |
| `MBA_ADMIN_MAX_CONCURRENT_OPERATIONS` | 1 por proceso | 1–10 |

Una configuración inválida rechaza el arranque/configuración del guard. El exceso devuelve 429 con `Retry-After`. El límite de concurrencia se conserva hasta terminar la promesa real, incluso si el cliente desconecta. Los límites existentes de ingestión Verity siguen aplicándose además. La auditoría administrativa identifica actor, operación/recurso y resultado sin registrar tokens, cuerpos o secretos.

MBA valida destinos RSS antes del alta y de cada descarga: HTTP(S), sin credenciales/fragmento, DNS público, rechazo de IP privada/loopback/link-local/reservada y direcciones de transición; el socket usa únicamente direcciones validadas. Cada redirección se revalida, máximo tres; se destruye la respuesta anterior antes de continuar. Límite 2 MiB, deadline DNS 5 s y HTTP 8 s por salto. Se rechazan respuestas comprimidas para no eludir el límite de bytes. El XML se interpreta después de la descarga acotada. El endpoint LLM configurado por operaciones puede ser privado para despliegue en VPS; no lo elige la entrada de usuario y no se siguen sus redirecciones con la clave.

Estos límites son locales por proceso y no constituyen un presupuesto monetario, cola distribuida ni validación de escalado. Añadir control compartido, idempotencia y egress/firewall antes de múltiples instancias. D5 de presupuesto y retención queda abierto antes de evaluaciones reales o despliegue con consumo habilitado.

## Evidencia ejecutada

Entorno Windows, Node 24.11.0/npm 11.6.1. Los comandos se ejecutan desde el paquete indicado; los backends excluyen integración en su configuración unitaria. No hubo llamadas reales a Firebase ni IA durante las pruebas.

| Paquete/comprobación | Comando | Resultado |
| --- | --- | --- |
| Verity backend | `npm.cmd run test:unit` | 686 pruebas, 68 archivos PASS |
| Verity frontend | `npm.cmd run test:run` | 269 pruebas, 40 archivos PASS |
| MBA backend | `npm.cmd run test:unit` | 152 pruebas, 22 archivos PASS |
| MBA frontend | `node_modules/.bin/vitest.cmd run __tests__` | 28 pruebas, 10 archivos PASS |
| Raíz | `npm.cmd run test:harness` | 32 pruebas PASS, incluidas seis de altas/bajas sin red |
| Verity backend | `npm.cmd run test:integration` | 103 pruebas, 7 archivos PASS |
| MBA backend | `npm.cmd run test:integration` | 14 pruebas, 2 archivos PASS |
| Verity frontend | `npm.cmd run test:e2e:admin` | 7 pruebas Playwright PASS, servidor de producción local 3101 |
| Cuatro paquetes | `node_modules/.bin/tsc.cmd --noEmit` / typecheck de paquete | PASS |
| Cuatro paquetes | `npm.cmd run build` | PASS |
| Revisión final | `git diff --check` y enlaces locales nuevos | PASS |

Total: **1.291 pruebas distintas** (1.135 unitarias de aplicación, 117 integraciones, 32 harness, 7 navegador). El navegador acredita navegación anónima, rechazo en las cinco APIs Next y cierre por caída de identidad con una compilación de producción; los actores autenticados y la revocación se verifican mediante pruebas de hooks/proxy/backend con identidades simuladas. No se afirma un login E2E real de Firebase.

DB: solo el proyecto `verity-integration-tests`, PostgreSQL/pgvector en loopback 55432 y PostgreSQL MBA en 55433, bases y propietarios exactos del harness. Se aplicaron las 14 migraciones existentes de Verity y las cinco MBA sobre bases nuevas, sin semillas ni migraciones nuevas. Se retiraron contenedores y almacenamiento tmpfs al terminar; el servidor de navegador se cierra por Playwright. Logs saneados locales en `tmp/baseline/` y `tmp/phase2/` (ignorados).

No se ha calculado coverage global ni ejecutado toda la suite E2E heredada, lint o CI; los gates de merge de CALIDAD.md y la consolidación de fase 5 siguen pendientes. Los avisos heredados de accesibilidad del sidebar y selección de raíz Next MBA no invalidaron estas comprobaciones ni se convierten en certificación de calidad global.

## Cierre y siguiente dependencia

Se cierra el lote local de implementación y validación de D2 con defensas operativas iniciales. Antes de exponer producción: configurar Firebase y secretos por entorno, asignar administradores mediante operaciones revisadas y comprobar login/alta/baja reales en staging; resolver B03 (configuración pública Firebase y restricciones/rotación), presupuestos/retención y límites compartidos si hay réplicas. Ningún rol real, secreto, dato de desarrollo/producción, push, merge o despliegue ha cambiado.

El siguiente paso del plan es D3: diagnóstico y decisión de embeddings/reindexación con métricas y presupuesto de una muestra antes de llamar proveedores reales o ejecutar backfills. D1/D4 siguen pendientes para la experiencia MBA; esta fase no los decide.
