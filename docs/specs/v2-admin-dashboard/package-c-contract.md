# Paquete C: auditoría y gestión protegida del acceso

Fecha: 14 de diciembre de 2026. Rama `feature/v2-admin-dashboard`; base `f9ba3d301c224dfee88bedfcfe5045d553be3092`. David autorizó continuar C y levantar de nuevo el perfil local. El alcance comprende implementación/pruebas/migración aditiva preservando datos. La continuación inicial no autorizaba asignar owner a una cuenta real ni cambiar su identidad por inferencia, desplegar o publicar. Addendum: David autorizó expresamente la primera propiedad personal después del cierre técnico; se completó el 14 de diciembre de 2026 según [el informe C](package-c-results.md), sin ampliar ese permiso a otras identidades.

## Contrato de lectura

Se conserva envelope B `success/data/meta` (`verity-admin/v1`, observación UTC, periodo estado actual). Next reconstruye DTO permitidos y mantiene no-store; Firebase se verifica por petición en ambos servidores y proxy.

| Ruta Verity / proxy Next equivalente bajo `/api/internal/admin` | Datos |
| --- | --- |
| GET `/api/admin/authority` | uid, owner, capacidades vigentes, necesidad de reautenticación/TOTP y disponibilidad de escritura. Sin claims arbitrarios. |
| GET `/api/admin/users/:uid/access` | version SHA-256, plan/concesión base, acceso efectivo, override con inicio/caducidad, admin/owner/capacidades/estado. No crea perfil; 404 si no existe. |
| GET `/api/admin/audit?limit=20&cursor=...` | Página acotada 1-100, cursor opaco, orden fecha+UUID descendente, cambios antes/después saneados. |
| GET `/api/admin/operations/:id` | Operación concreta y resultado conocido; no reintenta ni reconcilia automáticamente. |

Búsqueda en interfaz exacta por UID, acotada a una identidad. No se barre Firebase ni se registra un filtro de correo. Auditoría almacena solo snapshots de política/estado, no conversaciones, preferencias completas, consumo, claves o payloads privados.

## Operaciones enumeradas

| Ruta | Campos además de expectedVersion/reason |
| --- | --- |
| PATCH `/api/admin/users/:uid/access` | plan FREE/PREMIUM/null y/o deepAnalysis boolean/null, startsAt ISO, expiresAt ISO/null. |
| POST `/api/admin/users/:uid/status` | disabled boolean; bloqueo y reactivación, sin borrar datos. |
| POST `/api/admin/users/:uid/revoke-sessions` | Sin campos de autoridad o contraseña; revocación separada del bloqueo. |
| POST `/api/admin/users/:uid/administration` | admin boolean y capacidades cerradas; nunca owner desde web. |

Motivo 10-500 caracteres, versión esperada y `Idempotency-Key` UUID. Clave única por actor; cambio de objetivo/acción/payload con la misma clave produce 409. Mismo intento devuelve su operación anterior sin repetir efectos. No retry automático de aplicación. La UI ofrece «Guardar cambios» para preparar el resumen y «Confirmar y guardar cambios» para despachar una única operación; el foco pasa al resumen y el primer paso no escribe; conserva referencia de intento y oculta respuestas antiguas tras logout/cambio de UID.

COMPLETED se confirma con 200 después de lectura posterior; PENDING/PARTIAL/RECONCILIATION_REQUIRED con 202 indican incertidumbre. FAILED por conflicto tardío devuelve 409 y referencia auditable. Fallo de transporte/DTO después de despachar no se presenta como error de campos: el proxy informa resultado incierto. GET solo consulta.

## Origen del navegador

La mutación verifica Origin contra protocolo y Host validado de la petición; Next normaliza loopback a localhost en su URL, por lo que esa URL no basta para comparar el host original. Sin equivalencia general entre alias, sin confiar en x-forwarded-host y conservando puerto/protocolo. Un fallo devuelve 403 ORIGIN_MISMATCH antes de despachar; no equivale a pérdida de administración en la UI. Otros 401/403 de autoridad conservan sus guardas. Evidencia y límites en [el informe de origen](package-c-origin-fix.md).

## Política de autoridad

Helper común `tools/admin/permissions.cjs`, usado por Verity/MBA. Administración exige `admin === true` en token firmado y cuenta actual habilitada. Owner exige además owner estricto en ambos. Delegados requieren intersección de arrays válidos y cerrados en token/cuenta; tipos extraños o capacidades desconocidas no amplían acceso.

Capacidades: users.plan.write, users.status.write, users.sessions.revoke, sources.write, sources.sync, mba.write, mba.ai.request, operations.backup.request. La propiedad permanece inmutable desde web: ningún campo de formulario/API la asigna o retira, y los cambios de autoridad, bloqueo y revocación sobre propietarios quedan protegidos. Excepción autorizada por David: el propietario verificado puede modificar solo su propio plan/concesiones mediante PATCH access; UID actor=objetivo, admin/owner estrictos en token y cuenta actual habilitada. Otro propietario y los indicadores malformados mantienen OWNER_PROTECTED. Se conservan versión, motivo, vigencia, idempotencia, intención y resultado auditados; no se escriben claims Firebase para esta acción. Operador no modifica administradores ni se autoeleva. Dos solicitudes concurrentes no eliminan la última propiedad por las vías habilitadas.

Bloqueo/reactivación/revocación exigen `auth_time` firmado de hasta cinco minutos (margen de reloj futuro máximo 30 s). Cambios administrativos exigen además propietario y TOTP firmado. Renovar ID token no cambia el momento de autenticación; Google por sí solo no prueba TOTP. Referencias: [ID token](https://firebase.google.com/docs/reference/admin/node/firebase-admin.auth.decodedidtoken), [custom claims y máximo de 1.000 bytes](https://firebase.google.com/docs/auth/admin/custom-claims). No se activa un proveedor, MFA de pago o facturación para superar una guarda.

La herramienta legacy genérica para personas está retirada antes de cargar credenciales. La preparación de primer propietario, si se incorpora al lote, es un procedimiento privilegiado explícito separado con el mismo coordinador y auditoría; no una ruta web ni una ejecución automática sobre David.

## Persistencia y fallos

Migración aditiva `20261214120000_admin_access_audit`: admin_user_access (overlay versionado), admin_operations (intención/resultado) y admin_authority_state (barrera global). Firebase conserva la autoridad; estas tablas no son una lista alternativa de administradores.

Coordinación: advisory lock de sesión PostgreSQL directo más barrera durable confirmada antes del SDK. No se confunde una conexión perdida con autorización para repetir. Timeout, crash o resultado incierto conservan barrera hasta revisión/recuperación privilegiada explícita. No caduca sola, no hay rollback ficticio Firebase/DB ni botón para borrar auditoría. La lectura no libera barrera. Retirar rol precede a revocar sesiones; revocación comprueba frontera temporal efectiva con readback, no solo una promesa resuelta.

Overlay se resuelve en autenticación, DTO de perfil/artículo, directorio administrativo y reserva/informe mensual. Inicio incluido y caducidad excluida. No reescribe plan base ni preferences/usageStats ni ledger de 4 EUR. Los writers de perfil/promoción se serializan sobre la fila users; conflictos con base concurrente no borran cambios y devuelven versión en conflicto. Cuota no concede chat sin permiso funcional.

## Compatibilidad y validación

Las operaciones legacy Verity/MBA adoptan gates específicos antes del controlador. Trigger/categorías/global RSS exigen sources.sync, clear-cache sources.write; rutas cron de escritura exigen además identidad/capacidad, no basta secreto. Batch IA Verity queda restringido a propietario, pues el catálogo aprobado no define una capacidad delegada de IA Verity. MBA exige mba.write/sources.sync/mba.ai.request según acción; los guardas de gasto/offline se conservan. Auditoría durable/historial de esas operaciones se completa en D, no se inventa en C.

Pruebas offline de autorización, idempotencia, conflicto, pérdida de conexión/barrera, privacidad, cuota y expiración; integración exclusivamente 55432/55433 con cuentas en memoria. Perfil persistente 55434/55435 conserva corpus/favoritos y cuentas reales; antes de la ampliación se exige copia restaurada/verificada y huellas idénticas de las tablas originales. Toda prueba cloud posterior usa identidades nuevas propias, sin owner ni cambios en David. Sin llamadas IA ni ampliación del techo único de 4 EUR.

Resultados ejecutados, SHA y limitaciones se registran en el informe de C al cierre. Este contrato no declara aprobada una prueba por describirla.