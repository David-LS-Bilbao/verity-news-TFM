# Corrección C: detalle y formulario al recuperar foco

Fecha: 14 de diciembre de 2026. Rama feature/v2-admin-dashboard; base 98d5bec. Incidencia comunicada por David durante UAT: tras dejar la ventana y volver a ella, desaparecía el detalle seleccionado; los controles nativos de plan/fecha podían verse interrumpidos.

## Causa y corrección

useAdminAccess reiniciaba admin=false/pending=true antes de cada verificación de window.focus. AdminShell sustituía por completo el contenido por la carga inicial y desmontaba selección, borrador, confirmación y referencias de intentos. No era una caducidad de la concesión ni una operación aplicada.

La revalidación de la misma identidad previamente confirmada conserva ahora el árbol mientras espera. El permiso visual sigue siendo un indicio: las API verifican identidad/autoridad actual antes de cada efecto. Un resultado negativo/error, logout, cambio de UID o evento explícito de denegación sigue retirando el contenido; una respuesta vieja no restaura el acceso. No se introduce caché autorizante ni se deshabilita la revalidación. No se aplica inert ni se deshabilitan los controles nativos al recuperar foco.

En el commit a1ee4fd el propietario quedaba protegido frente a todas las mutaciones de este panel, también plan y concesiones, conforme al contrato C inicial. La política posterior está descrita al final de este informe. Se aclaró el mensaje: propiedad y plan de producto son independientes; owner no convierte FREE en PREMIUM. La corrección no amplía permisos, cambia identidades ni desprotege al propietario.

## Evidencia ejecutada

- Regresión del hook antes del arreglo: cuatro casos nuevos fallan porque desaparece la confirmación visual durante la respuesta diferida; los ocho anteriores pasan. Tras el arreglo, 12/12 pasan.
- Regresión conjunta de hook, formulario, dashboard, lecturas y mutaciones: 68/68 correctas en cinco archivos.
- Nuevo test AdminShell + AdminUserManagement + hook reales: siete casos. Conserva los mismos nodos y plan/análisis profundo/fechas/motivo/confirmación durante y tras 200; 401/403/503, cambio UID, logout y denegación con respuesta tardía retiran los datos. Sin mutaciones.
- Suite frontend completa: **663/663**, 69 archivos, ejecutada con node node_modules/vitest/vitest.mjs run. Incluye los casos anteriores; no sumarlos de nuevo.
- TypeScript: node node_modules/typescript/bin/tsc --noEmit --incremental false, correcto. ESLint de los cuatro archivos de código/tests modificados, correcto.
- Build de producción con el gestor persistente: correcto; aplicación reconstruida y levantada en 3164, sin resets. Bases y cuentas conservadas.
- Chromium en 1440×1000 y móvil emulado 390×844: selección de plan, fechas y motivo, pausa de respuesta de foco, revisión y edición posterior; valores y confirmación conservados, sin desbordamiento horizontal. Captura móvil revisada.

El navegador usa login de la cuenta sintética de consulta del perfil propio. Solo su respuesta de autoridad UI se simula como propietaria dentro del contexto aislado del test, para habilitar el formulario; no cambia claims Firebase ni permisos del servidor. Todas las escrituras administrativas están bloqueadas por interceptación, con **cero intentos de escritura**. Solo se prepara/revisa la propuesta: no acredita una mutación cloud nueva. La prueba real de mutaciones C permanece documentada en [el informe C](package-c-results.md).

El recorrido se corrigió para seleccionar el desplegable por su nombre accesible, localizar el textarea sin depender de un texto exacto que incluye su contenido y cerrar el aviso de cookies antes de la prueba móvil. Los intentos previos del harness no enviaron mutaciones. Evidencia local saneada: tmp/admin-c/focus-browser-results.json y capturas focus-confirmation-1440.png / focus-confirmation-390.png, fuera de Git.

Cero IA, hash del ledger canónico idéntico. Chromium únicamente; móvil emulado, sin certificado de dispositivos físicos ni Firefox/WebKit. No se automatizó el Google personal. Para cargar el nuevo JavaScript en una pestaña abierta, recargar la página y volver a abrir el detalle.

D/E/F y la validación real de TOTP conservan sus pendientes. Sin merge ni despliegue.

## Evolución posterior de la política

La protección de plan descrita arriba corresponde al commit a1ee4fd y su revisión de foco. Después David autorizó una excepción exclusiva para plan/concesiones del propietario sobre sí mismo. La política y las pruebas actuales constan en [el ajuste de acceso propio](package-c-owner-self-access.md); la corrección de conservación del formulario se mantiene.
