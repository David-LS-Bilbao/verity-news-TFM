# Resultado técnico C: acceso y auditoría administrativa

Fecha: 14 de diciembre de 2026. **Implementación C y pruebas técnicas completadas en local**; primer propietario personal activado tras autorización explícita de David a las 17:14 Madrid y TOTP cloud pendiente de verificación. Rama `feature/v2-admin-dashboard`; base `f9ba3d301c224dfee88bedfcfe5045d553be3092`. El commit que incorpora este informe identifica el lote, sin su propio SHA circular. No cierra D-F, la fase 2 o la candidata pública.

## Resultado funcional

En `http://127.0.0.1:3164/admin/users` se consultan páginas Firebase y una cuenta exacta por UID, separando perfil/identidad y acceso base/efectivo. La gestión requiere capacidad actual o propiedad verificada, motivo, versión y confirmación. Incluye planes/concesiones programables y con caducidad; bloqueo/reactivación y revocación independientes; edición de administración solo para propietario con reautenticación y TOTP. Owner no se asigna/transfiere/retira desde web. La protección inicial de todas sus mutaciones se ajustó después por autorización de David: puede editar su propio plan/concesiones con auditoría; autoridad, bloqueo/revocación y otros propietarios conservan sus protecciones. Véase [la corrección específica](package-c-owner-self-access.md).

`/admin/security` muestra auditoría paginada con intención/resultado, actor/objetivo, motivo, fechas y snapshots permitidos. No es un contador inventado de incidencias ni una bitácora anunciada como inviolable. Las respuestas privadas son no-store, se reconstruyen por DTO y se invalidan por identidad/logout/denegación; respuestas tardías no repueblan otra sesión. Pendiente/parcial/incierto no aparece como completado.

El [contrato C](package-c-contract.md) fija las cuatro lecturas, cuatro acciones, códigos y política. Ambos backends usan la misma lista cerrada de capacidades. Las vías legacy Verity/MBA verifican su capacidad antes del controlador; batch IA Verity se restringe a propietario. Los secrets de cron no sustituyen identidad/capacidad. Se retiraron los operadores genéricos de roles para personas antes de cargar credenciales. Los fixtures conservan propiedad explícita y no afectan cuentas ajenas.

## Conservación, coste y migración

El reinicio del PC había reactivado dos contenedores UAT antiguos en 55432/55433. Se comprobaron etiquetas y se detuvieron sin eliminar datos. Se levantó inicialmente el perfil habitual y, para actualizarlo, se cerró con su gestor; las bases persistentes V2 siguen en 55434/55435. Los contenedores de V1 permanecen fuera del trabajo.

La migración aditiva `20261214120000_admin_access_audit` se probó primero en bases nuevas del harness. Antes de aplicarla localmente se comprobaron checksums/migraciones previas, que solo estuviera pendiente la ampliación prevista y que el gestor estuviera detenido. Se creó una copia manual fijada, restaurada y verificada. Después de migrar, las huellas/conteos de **16 tablas de datos Verity anteriores** (sin `_prisma_migrations`) y **nueve tablas MBA** permanecieron idénticos. Las tres tablas nuevas son admin_user_access, admin_operations y admin_authority_state; solo la última se inicializa con la fila global. No se modificaron cuentas Firebase en esa operación ni se reinició el ledger.

El perfil se reconstruyó y levantó con éxito, conservando corpus, favoritos e identidades. Tras los ensayos reales se creó otra copia verificada que ya incluye esquema y auditoría C, a las 11:39 Madrid. Los manifiestos/dumps y evidencias privadas están fuera de Git; `tmp/admin-c/schema-results.json` y `post-backup.json` contienen resúmenes saneados.

Concesiones administrativas son un overlay separado y versionado. Auth, DTO de perfil/artículo, directorio y reserva/informe mensual resuelven inicio/caducidad en cada petición. Cambiar o caducar no restablece plan base, estadísticas, reservas monetarias o mensuales. Promociones/perfil propio se coordinan con row lock y no pisan preferencias concurrentes. Cuota no habilita chat sin permiso funcional.

**Cero llamadas IA nuevas.** Se conserva el máximo único de 4 EUR y su registro canónico, con hash idéntico durante migración y ambos ensayos. Los importes reservados siguen siendo reservas prudentes, no factura. Sin push, merge, VPS, despliegue o activación de un nuevo proveedor/MFA de pago.

## Pruebas ejecutadas

| Ámbito | Ejecución / resultado |
| --- | --- |
| Verity backend completo | `node tools/ci/checks.cjs run verity-backend unit`: 2.103 correctas en 119 archivos. Repetición final registrada en `tmp/admin-c/backend-unit-final.log`. |
| Verity frontend completo | `node tools/ci/checks.cjs run verity-frontend unit`: 652 correctas en 68 archivos; 84 afectadas repetidas tras ajustes de DTO/incertidumbre y UI. Tras aclarar la etiqueta de sincronización compartida Verity/MBA, las 13 de gestión vuelven a pasar. Repetición final en `frontend-unit-final.log`. |
| MBA backend completo | `node tools/ci/checks.cjs run mba-backend unit`: 347 correctas en 38 archivos. |
| Harness raíz completo | `npm run test:harness`: 833 correctas. Incluye política común, CLI retiradas, primer propietario, identidad, costes y preflights. |
| Núcleo C / HTTP | 91 dirigidas (68 service/policy y 23 de HTTP); idempotencia, conflicto, frescura/MFA, propiedad protegida, timeout, readback y barrera. Incluidas en la suite backend, no sumarlas de nuevo. |
| Primer propietario | 34 pruebas Node con dobles; límites de entorno, aprobación explícita, cuenta habilitada/verificada, escaneo acotado, preservación de claims y resultado incierto. No ejecutan grant real. |
| Tipos | Verity backend, frontend y MBA backend: tres typechecks finales correctos. |
| Integración Verity | `node tools/ci/integration.cjs run verity`: **156 correctas / 2 omitidas**, 19 archivos ejecutados / 2 omitidos, cleanup completado. Incluye seis casos C y dos de escritores de perfil, PostgreSQL real 55432 y Firebase en memoria. |
| Integración MBA | `node tools/ci/integration.cjs run mba`: **17 correctas**, cuatro archivos, cleanup completado. Añadida identidad delegada separada; admin de consulta sigue sin escribir y las huellas de ocho tablas no cambian en denegaciones. |
| Navegador de calidad | `node tools/ci/checks.cjs run verity-frontend browser`: **23 correctas** en build local/3106; anónimo no accede a C por GET/PATCH/POST, identidad caída deniega, smoke lector/login. Sin proveedores reales. |
| Build / estática | Build de producción con el gestor persistente correcto; ESLint de archivos frontend C y tipos correctos. Dockerfiles/allowlists V2 incluyen política común para build/runtime; no se construyeron ni publicaron imágenes en C. Dockerfile legacy no certifica el empaquetado V2. |

Integración verifica intención durable previa, mutex/barrera y preservación de filas. La prueba de pérdida de sesión termina únicamente un PID PostgreSQL obtenido de su propio pool nuevo de pruebas; comprueba que la intención sobrevive y el siguiente despacho queda bloqueado. Propiedad inmutable se prueba con solicitudes concurrentes. Un cambio propio de plan que compite con una versión administrativa antigua produce conflicto sin sobrescribir base o consumo.

## Firebase real: lote controlado

Ensayo temporal `tmp/admin-c/live-staging.cjs`, resultado saneado `live-results.json`, final correcto a las **11:25 Madrid**. Crea exclusivamente dos UID nuevos `verity-validation-*`, con marker/email/propiedad por invocación. Ninguno recibe owner. Se preparó un operador efímero con tres capacidades y un lector efímero; el ensayo no usa ni modifica la identidad personal o las tres cuentas persistentes como objetivos de cambios.

1. El token real y el registro actual del delegado permiten las capacidades previstas, sin propiedad.
2. Una concesión temporal responde COMPLETED y el perfil real del lector devuelve PREMIUM/análisis profundo; plan base y usageStats en PostgreSQL permanecen iguales.
3. Repetir exactamente la clave devuelve la misma operación; cambiar el payload con esa clave produce 409, sin duplicarla.
4. Bloquear responde con lectura posterior confirmada y el token del lector recibe 401. Reactivar responde como operación independiente y permite un nuevo login.
5. Revocar mantiene la cuenta habilitada, confirma un corte temporal posterior y el token previo recibe 401.
6. Quedan **cuatro operaciones completadas** en auditoría y la barrera libre. Las dos identidades y sus perfiles/políticas propias se retiraron con comprobación de propiedad; la auditoría se conserva. Cero IA, ledger intacto, ninguna cuenta personal cambiada.

Este ensayo no acredita TOTP real ni delegación desde una cuenta propietaria real. Esas puertas siguen expresas.

## Interfaz real y límites de la comprobación

Ensayo final `tmp/admin-c/browser-readonly.cjs` con resultado `browser-results.json`, correcto a las **11:37 Madrid**. Chromium 1440×1000 y móvil emulado 390×844; sin dispositivo físico ni Firefox/WebKit instalados. Las escrituras administrativas están bloqueadas por el propio recorrido del navegador.

Invitado/FREE/PREMIUM no renderizan navegación privada. Admin de consulta recorre las nueve secciones, ve las cuatro operaciones reales, consulta por UID y conserva los controles de cambio bloqueados. En Mi Perfil, sincronización global queda deshabilitada sin sources.sync. Resumen/usuarios/auditoría/catálogo/sistema no desbordan horizontalmente; el salto de teclado lleva el foco a main. Capturas de detalle/auditoría escritorio/móvil revisadas, sin contraseñas o correos personales guardados. Cero escrituras administrativas del navegador y ledger idéntico.

El recorrido previo ampliado alcanzó el límite de peticiones (429). Se mantuvo la configuración y se reinició el gestor conservando datos para una pasada final acotada. Otra expectativa anterior pedía 403 a un payload vacío que el proxy rechazaba con 400; no fue una operación aceptada. La revisión automática rechazó repetir solicitudes de mutación sobre cuentas persistentes por el riesgo de alterarlas. Se completó la alternativa de navegador solo lectura con bloqueo de escrituras; las mutaciones reales ya estaban verificadas únicamente con cuentas nuevas propias. No se eludió esa revisión ni se repitió el lote rechazado.

## Revisión y decisiones pendientes

Se corrigieron antes de la ampliación: comprobación de corte de revocación de precisión de un segundo; mapping Prisma accidental en una relación existente; pérdida de VERSION_CONFLICT/operationId en fallo tardío; y respuesta sobredimensionada/DTO inválido después del despacho que debía considerarse incierta. Se añadieron y ejecutaron regresiones. No se declaró éxito basándose solo en que una promesa del SDK se resolviera.

`tools/firebase/local-owner.cjs` es un procedimiento privilegiado separado, no una API web. El plan inerte y la inspección real previa de solo lectura confirmaron que la cuenta personal era elegible, verificada, administradora, sin owner y con coordinador listo. Posteriormente David dio autorización expresa y se ejecutó una única asignación real, verificada como COMPLETED. Exige `--apply`, `--approved-first-owner`, motivo/UUID, perfil V2 activo y escaneo acotado que rechaza otro propietario; usa la misma intención/mutex/barrera, preserva claims y lee el resultado. No crea cuentas ni modifica plan/gasto. Su actor de auditoría reservado identifica al procedimiento local, no una segunda autoridad de usuarios.

[TD-ADM-001 y TD-ADM-002](../verity-ecosystem/technical-debt.md) registran TOTP real y recuperación privilegiada de incertidumbre. Mientras falte TOTP se deniega delegación amplia; una barrera incierta no se libera por antigüedad. No hay un incidente activo oculto por estas deudas. Las acciones durables de fuentes/MBA/configuración/operación siguen en D/E; candidatos, navegadores/dispositivos, gates finales y aceptación en F.

Activación real del primer propietario completada el 14 de diciembre de 2026 a las **17:14 Madrid** (16:14:26 UTC), únicamente en Firebase `verity-news-staging-768c7`, sobre la identidad personal existente indicada por David. Operación `8e2cf5f1-d18c-43a3-bb48-6c4626aa05c5`, actor `privileged-owner-bootstrap`, estado COMPLETED y lectura independiente posterior con admin/owner verdaderos y coordinador libre. Se conservaron los demás claims por comprobación del procedimiento, y los snapshots de auditoría confirman plan base/efectivo, análisis profundo, concesión y estado habilitado sin cambios. El registro monetario conserva su hash y no hubo llamadas IA. Las 34 pruebas del procedimiento se repitieron correctamente antes del cambio. Evidencia saneada local en `tmp/admin-c/owner-verification.json`; correo, UID, credenciales e idempotencia no se publican. El arranque del perfil requirió reconstrucción, sin resets; las inspecciones previas con perfil aún inactivo fueron denegadas antes de modificar la identidad. Debe cerrarse sesión e iniciarse de nuevo con Google para obtener el token con la propiedad; no se automatizó el login personal.

Tras la activación se creó una copia manual fijada, restaurada y verificada a las **17:16 Madrid**, que incluye la nueva auditoría PostgreSQL; no es una exportación ni una copia de recuperación de Firebase Auth. Evidencia local saneada en `tmp/admin-c/owner-backup.json`.

Siguiente paquete: D (fuentes y MBA) en el orden acordado. Sin integración a la rama principal o despliegue por inferencia.

## Corrección posterior a la revisión humana

David detectó pérdida del detalle/formulario al recuperar foco de la ventana. Corregida y verificada con 663 pruebas frontend, tipos, build y navegador de escritorio/móvil emulado; véase [el informe específico](package-c-focus-fix.md). Propiedad protegida y autoridad por petición permanecen intactas.
