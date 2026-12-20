# Paquete F · Validación de sesiones y seguridad

20 de diciembre de 2026 · [Matriz de aceptación](acceptance.md) · [Auditoría de privacidad](package-f-privacy-audit.md) · [Integración con PostgreSQL](package-f-candidate.md)

## Candidata y alcance

Candidata local `070b4d4b5efebf9fd1acd00fa4092a47200e1cbb` en `feature/v2-admin-dashboard`. La corrección de Firebase está en `ab06a79` y la ampliación de las pruebas en `0e334ca`. La única diferencia de `6ea31a5` respecto a `0e334ca` es el aislamiento del SDK de Firebase en una prueba de recuperación de perfil con DOM simulado. El último cambio, `070b4d4`, afecta únicamente a la espera entre transiciones de la prueba de invitado. El código de la aplicación es idéntico desde `ab06a79`. La base de reintegración es `6487805` de `v2/local-validation`. Los cambios posteriores a `c889272` se limitan al arranque de sesión, sus pruebas, las pruebas del entorno aislado y la documentación.

Se usó el proyecto Firebase de staging acordado, servidores ligados a 127.0.0.1 y bases desechables independientes en 55432 y 55433. No se usaron las bases persistentes, V1, el VPS, los proveedores de IA ni el portal de cuentas. El ensayo no está autorizado para otorgar propiedad ni cambiar permisos personales.

## Incidencias y controles

1. **Preparación de PostgreSQL.** La migración de auditoría crea una fila inicial de coordinación. El ensayo rechazaba incluso una base recién migrada. Ahora exige exactamente la fila `global` sin operación activa, y rechaza el resto de datos previos. La regresión incluye tabla ausente, cero filas, duplicados, identidad distinta, operación activa y datos preexistentes.
2. **Pérdida del detalle en varias pestañas.** Se reprodujo una pérdida temporal de sesión al abrir otra pestaña. Las lecturas administrativas habían devuelto 200. Al revalidar el rol volvía el panel, pero el detalle se había desmontado. Se sustituyó la selección tardía de almacenamiento por una sola inicialización de Firebase con `browserLocalPersistence` y el mecanismo de ventanas de Google. El servidor omite las clases de navegador. El control de permisos sigue siendo obligatorio por petición. No se ignoran cierres de sesión ni se conserva contenido privado mientras se resuelve un cambio de identidad.
3. **Pruebas de Firefox.** Se observaron esperas agotadas al forzar recargas y al alternar perfiles. Durante las repeticiones se constató una respuesta 429 en `/api/user/me` al agotar el límite común de 300 peticiones por IP cada 15 minutos. Ese resultado explica los rechazos observados en la consulta del perfil, sin atribuir a dicho límite todos los tiempos agotados anteriores. Se separaron las ejecuciones, se espera la navegación autenticada y se dejan terminar las precargas antes de cambiar de documento. Las aserciones se mantienen. El entorno de pruebas identifica explícitamente el 429 local y falla sin relajar el límite.
4. **Representación en servidor.** La primera compilación con la nueva inicialización rechazó las clases exclusivas del navegador. Se corrigió el uso durante la generación de páginas y se añadió una prueba específica.

## Evidencia de identidad

- Las 24 comprobaciones de `tools/firebase/validate.cjs run` cubrieron Verity y MBA con el SDK real. Incluyen token inválido, rol añadido y retirado, revocación, cuenta deshabilitada, rehabilitada y eliminada. Se retiraron los dos usuarios temporales.
- El proveedor Google está habilitado y tiene cliente configurado. Firebase autoriza 127.0.0.1. David confirmó desde Chrome o Edge de escritorio el acceso como propietario, la revisión de las nueve secciones y la salida con Atrás antes de la corrección de varias pestañas. Tras el cambio, una ventana aislada alcanzó el formulario oficial de Google con respuesta 200. No se completó otra identificación personal. La comprobación de varias pestañas usa identidades temporales con correo y contraseña de Firebase real. No se contabiliza como una segunda prueba humana de Google.
- En las bases de prueba se verifican dos perfiles lectores y un administrador temporal. El detalle se consulta por el UID de una identidad del ensayo. La prueba exige que permanezca visible al volver a la pestaña con sesión vigente. Tras salir desde otra pestaña exige denegación en el detalle abierto, Atrás, recarga y una pestaña nueva. Al iniciar sesión con un lector comprueba otra vez las vistas, la ausencia de datos administrativos visibles y la identidad correcta del perfil. La prueba no reinicia el sistema operativo ni restaura una sesión tras un cierre forzoso del navegador.

## Resultados reproducibles

No se suman los pasos de navegación a las pruebas unitarias ni se cuentan de nuevo los casos repetidos en diferentes motores. Los ensayos se ejecutaron con las dependencias instaladas en Windows.

| Control | Evidencia |
| --- | --- |
| `node tools/ci/checks.cjs run root unit` | 864 pruebas. Incluyen 33 del entorno de integración del ecosistema. |
| Interfaz de Verity con `tools/ci/checks.cjs` | Tipos, compilación y lint correctos con 44 avisos y cero errores. 758 pruebas en 74 archivos en `6ea31a5` y 31 pruebas de navegador en `070b4d4`. |
| `node --env-file=backend/.env.local tools/ci/ecosystem.cjs run` | 93 comprobaciones en la ejecución estándar sobre `0e334ca`, incluidas 62 de Chromium. Se verificaron los dos servidores, revocación, aislamiento de perfiles y favoritos, caída controlada de MBA, Observer parcial, instantánea MBA intacta y limpieza. |
| Firefox y WebKit | 62 pasos de sesión por motor en escritorio de 1440 × 1000. Se ejecutó `visual` de `tests/harness/ecosystem-browser.cjs` dentro del mismo entorno desechable con el motor indicado. WebKit pasó en la matriz adicional de `0e334ca`. En esa ejecución falló la recarga de perfil de Firefox, que después pasó en una ejecución aislada en `6ea31a5`. |
| Invitado y acceso administrativo | En la primera repetición pasaron 17 de 18. Firefox agotó la espera tras recargar al volver atrás. Tras dejar terminar las precargas entre transiciones pasaron 18 de 18, sin reintentar fallos. Se repitieron tres veces dos recorridos con Firefox de escritorio y Chromium y WebKit con emulación táctil. La anterior [candidata](package-f-candidate.md) detalla los tamaños. |
| `node tools/ci/reader.cjs run` | Cinco recorridos del lector con API y base de MBA reales y datos sintéticos. Nueve tablas sin diferencias y ningún intento de contacto con proveedores. |
| Servidores y MBA | Se conservan las [comprobaciones de los módulos sin cambios](package-f-candidate.md), incluidos los 166 casos de integración de Verity y 19 de MBA. Siguen omitidas las dos reproducciones opcionales de vectores RAG. El árbol de los dos backends, MBA y los ejecutores de CI no cambió desde `e1c42cc`. |

Los ensayos de diagnóstico que se interrumpieron o dieron errores se tratan como tales. Se corrigieron los defectos de arranque y preparación de datos y se volvió a ejecutar el recorrido. Todos los ensayos retiraron las identidades y bases que crearon. Los registros auxiliares permanecen fuera de Git. No se guarda aquí información identificativa, credenciales ni datos de sesión.

## Revisión de cierre

| Criterio | Evidencia y decisión |
| --- | --- |
| ADM01–ADM03 | Se comprobaron identidad actual, retirada de rol con el token anterior, bloqueo, revocación y accesos de lector. La navegación protegida exige nueve enlaces para administración. |
| ADM04–ADM06 | El lector no obtiene perfiles ni análisis ajenos. El intermediario de AI Observer devuelve las dos fuentes y admite una caída aislada de MBA. Se conserva la revisión de las respuestas y la auditoría de registros de [F](package-f-privacy-audit.md). |
| ADM07–ADM10 | Se mantienen los resultados de [C](package-c-results.md) para concesiones, concurrencia, propietario y delegación. Las comprobaciones de esta ronda se limitaron a identidades temporales. |
| ADM11–ADM12 | [D](package-d-results.md) e [integración aislada](package-f-candidate.md) cubren catálogos, sincronización y auditoría. La ronda no activa RSS ni califica la calidad editorial. |
| ADM13–ADM15 | [E](package-e-results.md) y la restauración de prueba cubren políticas y operación. Se conserva el límite único de 4 € sin reinicio del consumo. |
| ADM16–ADM17 | Se conserva la [matriz previa de teclado, móvil emulado y escritorio](package-f-results.md) y la revisión de David. Se añadieron controles de pestañas, historial, sesión y cambio de identidad. |
| ADM18 | Revisión del cambio frente a `6487805`, pruebas de la candidata, correcciones y límites documentados. No quedan incidencias P0/P1 identificadas dentro del alcance local del panel. Los riesgos de otras fases mantienen sus propios bloqueos. |

## Límites y seguimiento

- [TD-ADM-001 y TD-ADM-002](../verity-ecosystem/technical-debt.md). El segundo factor real sigue sin habilitarse y la delegación amplia permanece bloqueada. Si una operación tiene resultado incierto, se conserva su registro y se bloquean escrituras hasta conciliarla. No se repite por tiempo agotado.
- [TD-ADM-003](../verity-ecosystem/technical-debt.md#td-adm-003--continuidad-del-registro-operativo-local). Conservar el registro de políticas y mantenimiento por separado. La restauración de PostgreSQL no certifica la recuperación de ese registro.
- [TD-ADM-004](package-f-privacy-audit.md). F-01 a F-03 mantienen sus regresiones. Una consulta de metadatos de la cuenta de servicio de pruebas devolvió 403 en IAM. Se mantiene la sustitución comunicada por David. Falta que un responsable con acceso verifique la retirada de la clave anterior. No se cambiaron claves ni permisos.
- [TD-ADM-005](../verity-ecosystem/technical-debt.md#td-adm-005--validación-en-dispositivos-físicos). La prueba de equipos reales permanece aplazada por decisión de David al primer despliegue controlado. Quedan fuera de esta aceptación los correos de recuperación, la segunda comprobación personal de Google tras el ajuste y la disponibilidad en producción.
- [TD-ADM-006](../verity-ecosystem/technical-debt.md#td-adm-006--varias-pestañas-y-navegación-concurrente). La sesión con varios navegadores comparte la cuota por IP. Separar las pruebas largas y revisar respuestas 429 antes de investigar un error de identidad. Repetir el acceso de propietario con dos pestañas antes de liberar V2. Reabrir F si reaparece información administrativa tras la salida, se pierde el detalle con sesión válida o un lector consigue permisos de gestión.

## Reproducción de las pruebas

Desde la raíz, usar el entorno privado de staging ya configurado. No copiar los archivos de configuración ni publicar la salida de una sesión personal. Los controles de infraestructura, de integración y de navegador con compilación propia se ejecutan sin ocupar a la vez el mismo proyecto Docker, los puertos ni el directorio de compilación.

```powershell
node --env-file=backend/.env.local tools/firebase/validate.cjs check
node --env-file=backend/.env.local tools/firebase/validate.cjs run
node --env-file=backend/.env.local tools/ci/ecosystem.cjs run
node tools/ci/checks.cjs run root unit
node tools/ci/checks.cjs run verity-frontend types
node tools/ci/checks.cjs run verity-frontend lint
node tools/ci/checks.cjs run verity-frontend unit
node tools/ci/checks.cjs run verity-frontend build
node tools/ci/checks.cjs run verity-frontend browser
node tools/ci/reader.cjs run
```

El comando estándar del ecosistema ejecuta Chromium. Para repetir un motor adicional en otro entorno desechable del mismo ejecutor se puede usar esta función desde la raíz con Node y la configuración de staging. Los parámetros de sesión se pasan solo en memoria. Si el recorrido falla, el ejecutor registra la etapa y comprueba la limpieza.

```js
const runner = require('./tools/ci/ecosystem.cjs')
const browser = require('./tests/harness/ecosystem-browser.cjs')
const engine = 'firefox' // o 'webkit'
runner.run(process.env, {
  runChecks: ctx => browser.visual(ctx.identities, ctx.projectId, ctx.signal, engine)
}).then(result => {
  console.log(result.status, result.failedCheck, result.cleanup)
  process.exitCode = result.status === 'passed' ? 0 : 1
}).catch(() => { process.exitCode = 1 })
```

## Continuidad

Reintegración local por avance directo de `v2/local-validation` desde `6487805`, sin reescritura ni publicación. Se vuelve a la [fase 2 de fuentes RSS y artículos](../v2-local-validation/phase2-progress.md). El panel no cierra las fases de IA, RAG, calidad de fuentes, seguridad global ni despliegue.
