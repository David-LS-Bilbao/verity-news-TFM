# Permisos administrativos objetivo

Estado al 14 de diciembre: política C implementada y probada; primera propiedad personal activada tras aprobación explícita. Segundo factor real pendiente. David autoriza además editar plan/concesiones del propio propietario, manteniendo su autoridad protegida. Amplía [D2](../../adrs/ADR-001-firebase-administrative-identity.md) conservando Firebase como autoridad. No cambia cuentas actuales.

Convenciones fijadas en [ADR-006](../../adrs/ADR-006-administrative-capabilities.md). C incorpora helper común de capacidades para ambos servidores, con token y cuenta actual, reautenticación y TOTP. Las pruebas cloud usan solo dos identidades nuevas propias, retiradas después; no asignan owner. El primer propietario personal se activó por procedimiento privilegiado explícito según el informe C; las pruebas cloud efímeras anteriores no asignaron owner.

## Identidad y claims

1. Cada petición protegida verifica ID token con revocación y obtiene la cuenta actual: habilitada y UID coincidente. Si no puede comprobarse, denegar.
2. Administración requiere booleano estricto `admin: true` en token firmado y registro actual. `owner: true` sin admin no concede acceso.
3. Propietario requiere además `owner: true` en ambos. Es el claim adicional propuesto; no se hereda de la administración actual.
4. Capacidades de operador propuestas: `adminCapabilities`, array acotado de nombres enumerados. El permiso debe figurar tanto en token como en registro actual; ausencia/tipo inválido/capacidad desconocida no concede escritura. Validar límite Firebase de claims y preservar campos ajenos.
5. Propietario obtiene capacidades de política server-side. El cliente no aporta actor, rol o permisos autorizantes. Registrar actor desde identidad verificada.

Compartir nombres y comprobar paridad de política entre backends. Una bitácora o coordinador DB no constituye una segunda lista de administradores autorizante.

## Matriz

| Operación/capacidad | Invitado/lector | Admin sin delegación | Admin delegado | Propietario |
| --- | --- | --- | --- | --- |
| `admin.read` resumen/Observer/estado saneado | No | Sí | Sí | Sí |
| `users.read` identidad mínima/consumo agregado | No | Sí | Sí | Sí |
| `users.plan.write` plan/concesión admitida | No | No | Sí, alcance explícito; nunca admin/owner | Sí, incluido su propio plan/concesiones; otro owner protegido |
| `users.status.write` bloquear/reactivar lector | No | No | Sí, nunca admin/owner | Sí, con protecciones |
| `users.sessions.revoke` revocar lector | No | No | Sí, nunca admin/owner | Sí, con protecciones |
| `sources.write` catálogo/feed admitido | No | No | Sí | Sí |
| `sources.sync` una fuente Verity/MBA sin IA | No | No | Sí | Sí |
| `mba.write` catálogo MBA | No | No | Sí | Sí |
| `mba.ai.request` clasificar/analizar | No | No | Sí, además guard IA | Sí, además guard IA |
| `operations.backup.request` copia configurada | No | No | Sí, si adaptador listo | Sí, si adaptador listo |
| Roles administrativos/delegaciones | No | No | No | Sí |
| Cuotas, pausa IA y recálculo de la vista previa de retención | No | No | No | Sí, con autenticación de los últimos cinco minutos |
| Alta/transferencia de propietario | No | No | No | Procedimiento privilegiado separado; sin UI inicial |
| SQL/shell, secretos, purga, restore activo | No | No | No | No desde esta feature |

Auditoría solo saneada según ámbito. No incluir cuerpos de chats, búsquedas o favoritos ajenos. El cambio de plan no concede administración ni permite cambiar la propia autoridad. La excepción sobre una cuenta propietaria se limita a PATCH access cuando actor y objetivo comparten UID y admin/owner son booleanos verdaderos en token y cuenta actual habilitada. Solo plan, análisis profundo e inicio/caducidad; sin bloqueo, revocación o administración propia. Otro propietario y claims malformados permanecen protegidos. Motivo, versión, idempotencia, intención durable y lectura posterior siguen siendo obligatorios.

## Reautenticación y autoridad

Frescura aplicada por C: `auth_time` verificado de hasta cinco minutos en cambios de rol/delegación, política global, bloqueo/reactivación y revocación. No aceptar fechas del navegador. Renovar ID token no acredita autenticación reciente; si falta frescura, `REAUTH_REQUIRED`, sin efectos.

La delegación administrativa amplia no se habilita hasta definir y probar segundo factor adecuado; entrar con Google no acredita MFA automáticamente. Con política activa y prueba ausente, `MFA_REQUIRED`. No activar SMS o facturación por inferencia.

Inicializar propietario con procedimiento privilegiado específico sobre cuenta verificada expresamente indicada por David, después de implementar guardas; nunca primer registro, seed genérico o correo en frontend. Sin autoelevación ni campo owner en editor de planes.

Retirada de rol, bloqueo de admin y transferencia requieren coordinación serial exclusiva, intención durable, comprobación actual de autoridades y resultado leído de nuevo. El coordinador abarca todas las vías de mutación relevantes, incluidas herramientas operativas que se mantengan. Si no garantiza exclusión para preservar último propietario, rechazar; no contar usuarios solo en cliente ni confiar en un listado leído antes del lock. No suponer transacción atómica Firebase/PostgreSQL.

Retirar primero el permiso y después revocar sesiones. Si falla revocación, las nuevas peticiones deniegan por registro actual y la operación queda parcial para reconciliar; no se cancelan peticiones ya autorizadas. Alta exige token nuevo. Retirada se aplica en siguiente petición verificada, sin caché permisiva.

## Compatibilidad y errores

B no incorpora escrituras nuevas. D retira las escrituras antiguas de fuentes tras las comprobaciones de identidad. El [contrato D](package-d-contract.md) recoge los permisos y las rutas vigentes. La sincronización manual se limita a una fuente activa por operación. `ADMIN_API_SECRET` y `CRON_SECRET` no sustituyen identidad de usuario y siguen exclusivamente en servidor.

401: credencial ausente/inválida/revocada/cuenta deshabilitada. 403: identidad válida sin capacidad o requisito de reautenticación/MFA. 409: conflicto de versión/coordinación/último propietario protegido. 503: identidad/auditoría/coordinación no disponibles. Mensajes saneados sin datos del objetivo para actores denegados.
