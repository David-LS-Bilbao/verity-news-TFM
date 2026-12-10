# Resultado técnico del paquete B: consultas y navegación

Fecha: 10 de diciembre de 2026. **B implementado y validado técnicamente en local**. C-F y aceptación visual de David pendientes. Rama `feature/v2-admin-dashboard`, lote desde `03a5a8deb2fa51c47ee2b79212ac8a09afa3e009`. El commit que incorpora este informe identifica el resultado del lote; no se introduce su propio SHA circular. Las pruebas se ejecutaron sobre el árbol de trabajo indicado abajo; los cambios documentales posteriores no alteran ese código.

## Resultado disponible

La aplicación persistente está levantada en `http://127.0.0.1:3164/admin`. La entrada «Administración» del menú lleva al resumen. Nueve secciones: resumen, usuarios y accesos, planes y límites, noticias/RSS, MBA, AI Observer, sistema/datos, seguridad/auditoría y configuración. Observer conserva sus consultas existentes. El retorno a Noticias permanece visible.

Verity expone seis consultas propias: overview, página de usuarios, usuario por UID, políticas, fuentes y configuración. MBA expone su overview; mantiene su base y dominio. Next agrega las lecturas después de autorizar, reconstruye DTO permitidos y no devuelve errores privados. Solo GET; respuestas no-store. Límites de página 1-100, cursor opaco acotado y campos de identidad mínimos. La ausencia de perfil se representa como null; listar no crea perfiles.

Se reutiliza D2: token firmado con revocación y cuenta Firebase actual habilitada, con admin booleano estricto en ambos. FREE/PREMIUM y secretos internos no dan acceso. El proxy vuelve a verificar y ambos servidores autorizan antes de acceder a DB/directorio. Un 401/403 de una fuente no se convierte en éxito parcial. Si MBA falla con 503, Verity puede seguir visible después de autorizar. La memoria de interfaz se invalida por UID, retirada de acceso y logout; aborta/ignora respuestas tardías.

Cada medición incluye origen, observación UTC y estado. La interfaz muestra fecha Madrid, cero conocido, desconocido, dato antiguo y cobertura parcial. El catálogo estático no se presenta como historial. No se inventan DAU/MAU, total Firebase, historial de ingestas, incidencias o auditoría durable. Seguridad explica el alcance disponible.

El monitor local existente emite un resumen saneado del presupuesto; Next lee solo cinco snapshots fijos, sin secretos, rutas arbitrarias, comandos ni portal de accesos. Se mantienen los 40 GiB lógicos conjuntos, margen de 5 GiB, retención preview y copias configuradas. No se cambia su política desde el panel. El resumen monetario muestra el ledger canónico: máximo 4,00 EUR, reservas prudentes 3,216341 EUR y remanente 0,783659 EUR en esta comprobación; reservas no equivalen a factura. No se consume ni libera saldo al consultar.

## Entornos y conservación

- Perfil habitual `verity-v2-local`: aplicación 3164, APIs 3160/3162, PostgreSQL 55434/55435. Datos, favoritos e identidades conservados durante stop/start para reconstruir el frontend.
- Firebase real: staging `verity-news-staging-768c7`, tres identidades sintéticas ya existentes para roles FREE/PREMIUM/admin. No se cambia la cuenta de David ni sus claims. Su acceso Google personal ya fue comprobado por él en la fase anterior y no se simula aquí.
- Integración: PostgreSQL nuevos desechables 55432/55433, migraciones guardadas y limpieza por propietario. No se usa el corpus persistente como fixture destructivo.
- IA compartida y semántica apagadas. Cero llamadas IA nuevas; no se reserva ni modifica el ledger. Sin despliegue, push, merge, main o cambios en V1.

## Pruebas ejecutadas

Los comandos de harness se ejecutan desde la raíz; los de Vitest/ESLint desde el módulo indicado, con dependencias ya disponibles. Resultados de este lote, no cifras históricas de badges:

| Ámbito / comando | Resultado y alcance |
| --- | --- |
| `node tools/ci/checks.cjs run verity-backend unit` | 1.978 correctas, 116 archivos. Después del ajuste final de disponibilidad parcial se repitieron los 70 casos administrativos, todos correctos; no se atribuye una segunda suite completa al ajuste. |
| Backend: `node node_modules/vitest/vitest.mjs run tests/application/admin tests/infrastructure/admin tests/infrastructure/http/routes/admin-dashboard.routes.spec.ts --maxWorkers=2` | 70 correctas con el ajuste final: middleware por petición, lectura sin sincronizar perfiles, paginación/cursor/UID, errores y datos permitidos. |
| `node tools/ci/checks.cjs run verity-frontend unit` | 593 correctas, 65 archivos. Después se corrigió la etiqueta de procedencia RSS y se añadió una regresión; repetición afectada de 97 casos correcta. |
| Frontend: `node node_modules/vitest/vitest.mjs run tests/components/admin tests/hooks/admin-read.spec.tsx tests/lib/admin tests/lib/ai-usage --maxWorkers=2` | 97 correctas sobre el código final: UI, sesión/UID/respuestas tardías, proxy/DTO/snapshots y Observer. |
| MBA: `node node_modules/vitest/vitest.mjs run tests/unit/admin-dashboard.test.ts tests/unit/require-admin.test.ts tests/unit/admin-routes.test.ts --maxWorkers=2` | 70 correctas: 29 nuevas de dashboard y regresión de autorización/rutas. No se declara ejecutada la suite unitaria MBA completa. |
| `node --test tests/harness/local-admin-snapshot.test.cjs tests/harness/local-runtime.test.cjs` | 9 correctas; inspección sin reservar, perfil explícito, salida mínima, guardas de runtime y concurrencia. |
| `node tools/ci/checks.cjs run verity-backend types`, `run verity-frontend types`, `run mba-backend types` | Tres typechecks correctos sobre el código final. |
| `node tools/ci/integration.cjs run verity` | 148 correctas, 2 omitidas por configuración; 17 archivos ejecutados/2 omitidos, cleanup completado. Incluye tres casos nuevos con huellas/conteos de todas las tablas públicas antes/después, sin cambios por las consultas. |
| `node tools/ci/integration.cjs run mba` | 17 correctas, cuatro archivos, cleanup completado. Incluye dos casos nuevos con huella de ocho tablas de dominio/Observer antes/después. |
| Build de producción mediante `node --env-file=backend/.env.local tools/local/local.cjs start` | Correcto con la configuración privada cargada sin imprimirla; aplicación y APIs listas. No se compila mientras otro proceso usa/escribe su build. |
| `node tools/ci/checks.cjs run verity-frontend browser` | 15 correctas en Chromium/3106: smoke y denegaciones de proxy/UI, incluida caída del servicio de identidad. Sin proveedores reales. |
| ESLint de archivos frontend del lote | Cero errores; los nuevos archivos limpios. La revisión inicial amplia conserva cinco avisos anteriores de imágenes en Sidebar. |
| Revisión documental/Git | 105 enlaces relativos correctos, coherencia y diff/espacios revisados; 63 archivos del lote, sin patrones de credenciales introducidos; resultado identificado por el commit del lote. No se incluyen env, credenciales, snapshots privados o resultados con correos. |

## Navegador con staging y datos persistentes

Ensayo Playwright temporal `tmp/admin-b/browser-check.cjs` (local/ignorado) y resultado saneado `tmp/admin-b/browser-results.json`, sin tokens ni datos de cuenta guardados. Final correcto a las **15:00 Madrid**. Las pruebas durables de contrato, UI, integración y denegación están en sus suites del repositorio.

1. Invitado: página de denegación sin navegación privada; cinco lecturas proxy devuelven 401/no-store.
2. FREE y PREMIUM: UI denegada; cinco lecturas proxy y cinco Verity devuelven 403; overview MBA 403.
3. Admin: nueve enlaces navegables y lectura real en ambos dominios; overview/configuración/catálogo/políticas y directorio Firebase responden 200.
4. Usuarios: limit=1, cursor hacia otra identidad y detalle coincidente por UID; sin registrar correos, UID o credenciales en el informe.
5. Políticas mensuales conservadas: 500/5.000 análisis y 20/200 mensajes. No cuotas diarias o administración concedida por suscripción.
6. Móvil Chromium emulado 390×844: resumen, usuarios, catálogo, sistema y configuración sin desbordamiento horizontal. Escritorio 1440×1000; capturas de resumen/sistema revisadas visualmente, sin datos personales.
7. Teclado: enlace para saltar al contenido visible al recibir foco; activación lleva el foco a main. Enlaces/botones de navegación accesibles.
8. Durante la navegación administrativa, cero peticiones de mutación, ingesta, IA, indexación o mantenimiento. SHA-256 del archivo canónico de presupuesto idéntico antes/después (no se publica contenido). El worker RSS habitual sigue siendo independiente: la prueba de ausencia de escrituras DB atribuibles a GET está en la integración aislada.

La caída MBA, fechas antiguas y cambios de identidad se prueban con dobles deterministas en proxy/hook/UI; no se interrumpe Firebase ni se retiran permisos a David para simularlos. Firefox y WebKit no están instalados; no se descargan ni se declaran probados. Emulación no acredita dispositivo físico ni la matriz completa de F.

## Incidencias resueltas y límites

- Prisma MBA no pudo generar su DLL Windows mientras la API la tenía abierta. Se detuvo el gestor local conservando datos, se repitió integración y se obtuvo 17/17; después se reconstruyó y levantó la aplicación. No se cambian bases o motores para eludir el fallo.
- Se alinearon UID Firebase, validación de enteros/enums y disponibilidad parcial; respuestas inválidas no se aceptan como datos.
- La revisión visual detectó procedencia RSS etiquetada como DB: corregida, regresión añadida y probada, build actualizado y navegador repetido.
- Dos expectativas del ensayo temporal se ajustaron al comportamiento real: nombre del encabezado Observer y espera de navegación autorizada antes de probar foco. No eran fallos del producto; ensayo final completo correcto.

No hay escrituras nuevas de planes/roles/catálogo/configuración, auditoría durable, owner, delegaciones, revocación desde panel o gestión de copias web. Las operaciones administrativas antiguas conservan su política existente; el inventario y la extensión de capacidades en todas las vías se abordan en C/D. F conserva gates completos, revisión de seguridad, dispositivos y aceptación de David. No se certifica aquí la candidata final ni se cierra la fase 2.

## Siguiente paquete

C: bitácora durable y gestión protegida del acceso, partiendo de las consultas ya disponibles. Fijar primero coordinación, idempotencia, autorización y pruebas negativas. La configuración inicial de owner de David es una operación explícita separada, posterior a las guardas. No se realiza por inferencia de B. El retorno al itinerario local se mantiene tras el cierre revisado de la feature completa.