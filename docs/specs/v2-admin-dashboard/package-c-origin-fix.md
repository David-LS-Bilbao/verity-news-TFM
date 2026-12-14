# Corrección del origen al guardar desde la aplicación local

Fecha: 14 de diciembre de 2026. Rama feature/v2-admin-dashboard; base 485e091. Incidencia UAT de David: confirmar un cambio mostraba Acceso administrativo y ocultaba el formulario pese a conservar el rol propietario.

## Causa reproducida

NextRequest/NextURL normalizan 127.0.0.1 e IPv6 loopback a localhost, tanto en nextUrl como en request.url. El proxy comparaba Origin del navegador (http://127.0.0.1:3164) con nextUrl.origin (http://localhost:3164). Esto producía 403 CAPABILITY_REQUIRED antes de despachar el cambio; el hook lo interpretaba como denegación de administración y retiraba el panel. Las comprobaciones de interfaz anteriores bloqueaban las escrituras y no habían ejercitado este punto de la cadena real.

La prueba previa al arreglo reprodujo el rechazo de los orígenes válidos IPv4/IPv6. Detectó además que Origin localhost podía aceptarse erróneamente con Host 127.0.0.1. No se convierte a los distintos loopback en una lista de equivalencias permisiva.

## Corrección y protecciones

- El proxy compara Origin con protocolo de la petición y Host real validado, conservando host y puerto. Rechaza Host con rutas, credenciales, espacios, barras inversas o listas; no toma x-forwarded-host como autoridad. Sin Host se conserva el origen de la URL; sin Origin se conserva el comportamiento existente de clientes Bearer no navegador. Un reverse proxy futuro debe conservar Host/protocolo y validarse en su entorno.
- Origen distinto, otro puerto/protocolo, Origin null y entradas malformadas se rechazan con 403 ORIGIN_MISMATCH antes de la escritura. La comprobación de administración actual sigue ocurriendo antes de despachar.
- El cliente muestra ese error específico sin confundirlo con pérdida de rol ni borrar el formulario. No finge guardado ni reintenta automáticamente; un reintento explícito mantiene su UUID. Un 401 o un 403 real de autoridad continúa retirando el acceso. REAUTH_REQUIRED y MFA_REQUIRED conservan sus tratamientos previos.
- No se cambia la política de propietario, los campos permitidos, frescura/MFA, motivo, idempotencia, versión o auditoría. No hay migración, cambio de claves, ampliación de presupuesto o modificación de la cuenta personal.

## Verificación

Las regresiones del proxy usan NextRequest real, Host y Origin de navegador: IPv4, localhost e IPv6 válidos; puertos/protocolos/hosts distintos, alias loopback cruzado, null, rutas, credenciales y encabezado reenviado malicioso denegados sin despacho. Las del hook verifican error visible, ausencia de éxito/reintento automático y preservación de UUID, manteniendo las denegaciones 401/403. TypeScript, ESLint de los cuatro archivos afectados y build local correctos. Suite frontend completa: **690/690 correctas en 69 archivos**, ejecutada mediante node tools/ci/checks.cjs run verity-frontend unit; incluye 39 casos del proxy y 22 del hook de mutaciones.

## Guardado real de extremo a extremo

Ensayo tmp/admin-c/origin-live-save.cjs completado a las **18:17 Madrid**, con Firebase de staging, aplicación persistente reconstruida y Chromium. Se crearon dos identidades nuevas propias con UUID, email y marker por invocación. Solo el operador recibió administración delegada con users.plan.write; ninguna recibió owner. Su perfil y el del lector eran propios del ensayo.

El navegador inició sesión con el operador, consultó al lector por UID, completó plan PREMIUM/concesión de análisis profundo/motivo y pulsó Guardar cambios → Confirmar y guardar cambios. Sin mocks de autoridad, sin sustituir el Origin y con una única escritura permitida al objetivo exacto por el guard del test. Origin real http://127.0.0.1:3164; proxy y backend reales.

Resultado: HTTP 200, COMPLETED, operación b66cf3e2-95c9-4cea-93fa-d7dd72369db4. La sesión administrativa siguió abierta y la lectura del perfil lector devolvió PREMIUM/análisis profundo. SQL confirmó una sola fila de auditoría, plan de base y usageStats intactos y barrera libre. Las dos identidades y sus perfiles propios fueron retirados con comprobación de propiedad; la auditoría se conserva. Cero IA, hash del ledger idéntico y ninguna cuenta personal modificada.

Lectura independiente de la cuenta personal antes y después confirma admin/owner verdaderos, correo verificado, habilitada y coordinador listo. No se automatizó su sesión Google ni se cambió su plan. Este lote cloud verifica un operador delegado; la excepción propia owner permanece acreditada por los tests de servicio/HTTP/PostgreSQL del [ajuste anterior](package-c-owner-self-access.md), sin crear un segundo propietario cloud.

Evidencia saneada local, fuera de Git: tmp/admin-c/origin-live-save-results.json y origin-frontend-unit.log. No contiene contraseñas, tokens ni claves. D/E/F y TOTP real conservan sus pendientes. Sin despliegue.

Para recuperar una pestaña que muestra la denegación antigua: recargar con Ctrl+F5 desde http://127.0.0.1:3164/admin/users, abrir el detalle propio y confirmar de nuevo el cambio deseado. El error reproducido ocurría antes del despacho; ante cualquier estado incierto distinto debe revisarse su auditoría antes de repetir.
