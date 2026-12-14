# D2 — Firebase como autoridad de identidad administrativa

Fecha: 2026-11-12. Decisión aceptada por el usuario: conservar Firebase Auth y continuar la fase 2. La implementación y su validación se registran por separado en la especificación y el cierre de fase.

## Autoridad y comprobación

Firebase Auth identifica a las personas. El claim booleano `admin: true` es la autoridad del rol; ni una sesión, ni preferencias editables, ni una suscripción PREMIUM lo conceden. Ambos servidores verifican el ID token con `verifyIdToken(token, true)` y consultan el usuario actual con `getUser(uid)`: exigen claim estricto tanto en token como en registro y cuenta habilitada. No almacenan una segunda lista de administradores en PostgreSQL. No hay bypass de desarrollo para esta frontera.

La comprobación del registro actual evita que un token aún vigente conserve un rol retirado. El alta exige renovar el token o iniciar sesión de nuevo. La retirada elimina primero el claim y después revoca refresh tokens; una petición nueva se deniega por el registro actual aunque falle la segunda operación. Las peticiones ya autorizadas y en curso no se cancelan retroactivamente. No se promete revocación antes de que Firebase confirme la actualización.

Las consultas privilegiadas hacen llamadas adicionales a Firebase. Si no se puede verificar identidad/rol, se deniega el acceso: 401 para credencial ausente/inválida/revocada/cuenta deshabilitada; 403 para identidad válida sin administración; 503 para configuración o servicio de identidad no disponibles. No se degrada a autorización por secreto interno ni se usa caché del rol para permitir acceso.

## Panel y servidores

Verity ofrece `GET /api/admin/session` sin consulta de aplicación: acredita el rol actual. El proxy Next consulta esa ruta antes de acceder a las fuentes y reenvía el Bearer a cada backend. Las cuatro rutas `/api/admin/ai-usage/{overview,runs,prompts,compare}` de ambos servidores exigen además `ADMIN_API_SECRET`, exclusivamente en servidor. `CRON_SECRET` no lo sustituye. Un 401/403 de cualquier fuente invalida toda la respuesta; una caída de una fuente permite datos parciales después de acreditar administración.

El navegador obtiene solamente una indicación del permiso desde `/api/internal/ai-usage/session`, sin recibir secretos internos. La ruta del panel entrega una carcasa sin datos ni controles administrativos hasta verificar el rol en servidor. No se introduce una segunda sesión en cookies: los datos y el acceso al panel dependen de Bearer. Los enlaces se ocultan a lectores; cada API vuelve a comprobar autorización. La interfaz vuelve a comprobar al recuperar foco y oculta el panel si recibe una denegación. La caché de observabilidad se separa por UID y se descarta al desmontar sus consultas.

Las siete operaciones de escritura MBA requieren administración antes de validaciones con red, lecturas operativas, persistencia o IA. Las vistas lectoras conservan filtros y datos ya calculados; no ofrecen alta, sincronización ni análisis. En Verity, batch e ingestión manual requieren administración y las lecturas públicas dejan de disparar autoingestión. Los análisis/chats personales conservan su política de sesión y cuotas: el rol no concede PREMIUM.

## Altas, bajas y servicios

La herramienta `scripts/firebase-admin-role.cjs` se ejecuta desde un entorno privilegiado de operaciones con Firebase Admin explícitamente configurado. Por defecto es una simulación sin conexión. Solo `--apply` modifica Firebase; no se ha ejecutado contra cuentas reales en esta fase. Conserva claims ajenos al rol. Las operaciones sobre el mapa completo de claims deben serializarse: Firebase no ofrece una actualización parcial atómica de ese mapa mediante esta API.

Los secretos de servicio pertenecen al servidor o al programador de tareas. Las rutas cron existentes mantienen su alcance e identidad propios; su credencial no concede administración de usuario ni acceso al panel. No se crean nuevos jobs de MBA ni un modo alternativo de usar `ADMIN_API_SECRET` como identidad de usuario. Para nuevas tareas automáticas será necesaria una identidad de servicio con alcance explícito, límites y rotación propios antes de habilitarlas.

## Operación y evolución

Ambos backends deben usar el mismo proyecto Firebase por entorno, con credenciales diferentes entre desarrollo, staging y producción. El frontend recibe únicamente configuración pública de Firebase Auth. Configurar secretos fuera del repositorio y aplicar mínimo privilegio. No se han leído credenciales privadas ni cambiado configuración o roles en la nube.

Otros proveedores de inicio de sesión, MFA u otros servicios Firebase pueden incorporarse después con una decisión concreta. Analytics requiere su propia evaluación de utilidad, datos, consentimiento y retención; conservar Auth no activa automáticamente esos servicios ni obliga a mover los backends o sus bases desde el VPS.

Los límites operativos iniciales de MBA se aplican por proceso: no equivalen a presupuesto monetario ni a coordinación distribuida. Antes de escalar a múltiples procesos/instancias, usar un almacén compartido de límites y una cola con exclusión/idempotencia por recurso. Los límites de gasto y retención de D5 siguen pendientes antes de autorizar evaluaciones reales o ampliaciones de consumo.

Fuentes primarias: [custom claims](https://firebase.google.com/docs/auth/admin/custom-claims), [revocación de sesiones](https://firebase.google.com/docs/auth/admin/manage-sessions), [verificación de ID tokens](https://firebase.google.com/docs/auth/admin/verify-id-tokens).


## Actualización C — 14 de diciembre de 2026

La descripción del operador genérico anterior es histórica: `--apply` y `local-admin.cjs grant` han sido retirados antes de cargar credenciales. [ADR-006](ADR-006-administrative-capabilities.md) y [el contrato C](../specs/v2-admin-dashboard/package-c-contract.md) definen la política actual de capacidades, propiedad y auditoría. El procedimiento privilegiado de primer propietario requiere aprobación explícita separada, usa el mismo coordinador/barrera y no se ejecuta por actualizar este documento.
