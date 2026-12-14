# Acceso de producto propio del propietario

Fecha: 14 de diciembre de 2026. Rama feature/v2-admin-dashboard; base a1ee4fd. David autorizó expresamente permitir al propietario cambiar su propio plan/concesiones, manteniendo protección de autoridad y auditoría.

## Comportamiento vigente

- PATCH /api/admin/users/:uid/access admite al propietario sobre sí mismo: mismo UID, admin y owner booleanos verdaderos en token firmado y cuenta actual habilitada. La comprobación se repite dentro del coordinador; no basta ser administrador, tener una capacidad delegada, un token antiguo sin propiedad o un indicador owner malformado.
- Solo plan FREE/PREMIUM/base, concesión de análisis profundo e inicio/caducidad. La propiedad no se asigna/transfiere/retira por formulario, ni se permite bloqueo o revocación del propietario desde él. Otro propietario permanece protegido, también para plan/concesiones.
- Se usa el overlay de producto existente: conserva plan base, preferencias, consumo mensual, reservas y registro monetario. No cambia claims Firebase ni llama a updateUser, setCustomUserClaims o revokeRefreshTokens para esta acción.
- Motivo, revisión y confirmación explícitas, versión esperada, UUID de idempotencia, intención auditada antes de guardar y lectura posterior siguen siendo obligatorios. Un conflicto no sobrescribe cambios; un fallo de auditoría impide el cambio y la incertidumbre conserva sus barreras.
- La UI cruza identidad actual/contexto con el UID de authority y del objetivo. Para el propietario propio ofrece exclusivamente Cambiar plan o concesión. Mantiene el borrador al recuperar foco y retira contenido cuando se deniega acceso o cambia la sesión.

Propiedad y plan siguen separados: no se convierte automáticamente a PREMIUM. Sin fin, la concesión continúa hasta otra modificación. Al caducar se vuelve al acceso base, sin reiniciar consumo. PREMIUM incluye análisis profundo por plan; retirar una concesión independiente no anula lo incluido en PREMIUM.

## Pruebas ejecutadas

| Comprobación | Resultado |
| --- | --- |
| Nueva regresión backend antes del cambio | 3 casos positivos rechazados con OWNER_PROTECTED; 15 restantes correctos. Confirma la protección excesiva previa. |
| Backend dirigido | 109/109 en servicio, nuevos 18 casos propios y contratos HTTP. |
| Backend completo | 2.121/2.121, 120 archivos; node tools/ci/checks.cjs run verity-backend unit. |
| Frontend dirigido | 26/26, gestión y conservación de detalle/foco; seis casos de gestión nuevos. |
| Frontend completo | 669/669, 69 archivos; node tools/ci/checks.cjs run verity-frontend unit. |
| Integración PostgreSQL | 160 correctas / 2 omitidas, 19 archivos ejecutados / 2 omitidos; node tools/ci/integration.cjs run verity; cleanup completado. |
| Tipos | Backend y frontend: node node_modules/typescript/bin/tsc --noEmit --incremental false, correctos desde cada módulo. |
| Estática/build | ESLint de los dos archivos frontend afectados correcto; build frontend con el gestor persistente y build backend del harness correctos. |

Los 10 casos de integración administrativa incluyen cuatro nuevos: un flujo HTTP propietario sobre sí mismo con plan/concesión, una sola fila durable tras replay, conflicto por payload/versión, consulta del acceso y auditoría; y tres rechazos separados de autoridad/bloqueo/revocación. Comparación SQL confirma plan base, preferencias y usageStats idénticos; SDK de escritura no invocado y coordinador libre. Son PostgreSQL real desechable e identidad en memoria, no Firebase cloud. Las suites completas incluyen las dirigidas; no sumar resultados duplicados.

El primer intento del harness rechazó puertos ocupados por dos contenedores UAT antiguos. Se identificaron por etiquetas y se detuvieron sin borrar datos; después la integración creó bases nuevas propias en 55432. El perfil habitual conserva 55434/55435 y V1 quedó fuera del trabajo. No se aplicaron migraciones nuevas sobre las bases persistentes.

## Interfaz local y límites

Se reconstruyó y levantó el perfil persistente en http://127.0.0.1:3164/admin/users, conservando datos y cuentas. Chromium 1440×1000 y móvil emulado 390×844: propietario propio con una única opción access; plan, fechas, motivo, confirmación y edición posterior funcionan y sobreviven al foco. Sin desbordamiento horizontal; captura móvil revisada.

Para aislar el ensayo visual se usó la cuenta sintética de consulta del perfil y se simularon exclusivamente la autoridad owner y el snapshot propio dentro del navegador. Las escrituras administrativas estaban bloqueadas: cero intentos enviados, cero claims cambiados. Este ensayo comprueba la UI; la mutación y auditoría se acreditan con HTTP/SQL en la integración desechable. No se automatizó la sesión Google personal ni se cambió el plan de David. Sin Firefox/WebKit ni dispositivo físico en este lote.

Evidencia saneada local, fuera de Git: tmp/admin-c/owner-self-backend-unit.log, owner-self-frontend-unit.log, owner-self-integration.log, owner-self-browser-results.json y capturas owner-self-confirmation-1440.png / owner-self-confirmation-390.png. Cero IA y hash del ledger canónico conservado. El techo único de 4 EUR y sus guardas no cambian.

Recargar la pestaña con Ctrl+F5, abrir el propio detalle, seleccionar plan/concesión y fechas, indicar un motivo de 10–500 caracteres, pulsar «Guardar cambios» y después «Confirmar y guardar cambios» en el resumen. Solo después de COMPLETED consultar el acceso actual para ver el resultado. Una fecha futura programa el cambio: no lo hace efectivo antes del inicio. Si hay incertidumbre, consultar auditoría antes de repetir.

TOTP real, recuperación privilegiada de operaciones inciertas y D/E/F conservan sus pendientes. Este lote no asigna nuevas autoridades ni integra/despliega la feature.

## Mejora de visibilidad del guardado

Tras la revisión de David se sustituyen los nombres «Revisar operación» / «Confirmar operación» por **Guardar cambios** / **Confirmar y guardar cambios**, con botones azules de alto contraste y ancho completo en móvil. El formulario explica los dos pasos; al preparar la propuesta el foco pasa al título del resumen y muestra «Paso 2 de 2 · Cambios pendientes de guardar». Guardar cambios por sí solo no despacha la mutación.

Validación de esta mejora: 26/26 pruebas de gestión/foco; comprueban ausencia de escritura antes de confirmar, foco en el resumen y envío único. TypeScript, ESLint y build local correctos. Chromium 1440×1000 y móvil emulado 390×844: botones visibles, foco correcto, valores conservados y sin desbordamiento. Captura móvil revisada. Autoridad/objetivo simulados solo en el contexto de navegador y escrituras administrativas bloqueadas, con cero intentos; no se modificaron cuentas reales. Evidencia local tmp/admin-c/save-action-browser-results.json y capturas save-action-confirmation-*.png. Ledger intacto y cero IA. La suite completa anterior sigue siendo la evidencia histórica del cambio de permisos; no se declara repetida en este ajuste de presentación/foco.

## Corrección posterior del proxy de guardado

La falsa denegación al guardar desde 127.0.0.1 fue causada por normalización de origen en Next, no por pérdida de propiedad. El [informe de origen](package-c-origin-fix.md) registra el ajuste y un guardado real navegador/proxy/backend con identidades efímeras propias; la política de acceso propio descrita aquí permanece intacta.
