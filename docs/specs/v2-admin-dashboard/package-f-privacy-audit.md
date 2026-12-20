# Paquete F · Auditoría de privacidad y seguridad

18 de diciembre de 2026 · [Matriz ADM](acceptance.md) · [Resultados de F](package-f-results.md) · [Seguimiento](../verity-ecosystem/technical-debt.md#td-adm-004--privacidad-en-el-panel-y-los-servidores)

Actualización del 20 de diciembre. Véase el [cierre local de F](package-f-final.md) para la repetición con Firebase y la comprobación pendiente de IAM.

## Segunda auditoría local

**18 de diciembre de 2026 · F-01, F-02 y F-03 corregidas y verificadas en la copia de trabajo.** Las tres incidencias quedan cerradas en el alcance local. Se conserva debajo el diagnóstico inicial. La actualización de [ADM16–ADM18](acceptance.md) figura en el informe final.

### Resultado y condiciones de reapertura

| Hallazgo | Cambio y evidencia de repetición |
| --- | --- |
| F-01 · P1 | El registro general de Verity ya no serializa URL, parámetros, cuerpo, cabeceras, agente, dirección IP ni objetos de error. Genera la referencia de petición en el servidor. La bitácora administrativa usa la plantilla de ruta y mantiene el actor verificado para atribución. Se excluyen eventos administrativos de la pasarela de registros a Sentry y se filtran rutas administrativas en los eventos y trazas observados. El ensayo con registro activo dio cero coincidencias de marcadores privados, incluso en JSON incorrecto. Se comprobó el destino de telemetría con dobles. |
| F-02 · P2 | Verity y MBA devolvieron 400 con `no-store` al recibir JSON inválido, sin reproducir el marcador recibido. El error interno simulado de Observer devolvió 500 sin diagnóstico original, con referencia de soporte y `no-store`. Se cubrieron también denegaciones, límites, tamaño excesivo, el intermediario web y un método no admitido con 405. |
| F-03 · P2 | Aviso permanente antes de confirmar el motivo en accesos, fuentes, MBA y operaciones. La interfaz y el intermediario detectan patrones y ambos servidores aplican la [política compartida](../../../tools/admin/reason.cjs) antes de registrar la intención. Se verificaron el rechazo sin escritura de datos sensibles y la conservación del texto ordinario. Las lecturas ocultan motivos históricos detectados sin reescribir originales, versiones, huellas ni claves de idempotencia. |

Los motivos válidos siguen visibles solo dentro de las vistas administrativas ya autorizadas para cada ámbito. Se rechazan patrones de credenciales, correos, teléfonos españoles, DNI/NIE y caracteres de control. Es una detección por formato y puede omitir nombres, formatos desconocidos o texto ambiguo. Los registros antiguos no se han inspeccionado ni purgado. La revisión no acredita el borrado en destinos externos ni la configuración de un proveedor real de telemetría.

Durante la integración se detectaron trazas adicionales de los chats. Se retiraron las preguntas, títulos y detalles de documentos recuperados y los mensajes originales de errores de proveedor en los dos casos de uso. Se conservaron las métricas agregadas y se ampliaron los dos ensayos de conversación, sin cambiar los prompts. Se repitió la integración de Verity tras el ajuste. Los 166 casos superados incluyeron el recorrido de chat sobre artículo, sin coincidencias de los patrones anteriores de preguntas y documentos en la salida. La revisión de trazas de las demás funciones lectoras, incluidos favoritos, análisis y búsqueda, pertenece a la campaña general de V2 y no queda certificada por esta auditoría del panel.

### Ejecución repetida

Misma rama y HEAD de la primera auditoría, con los cambios locales de corrección. Se usaron Windows, Node 24.11.0, entornos inertes para pruebas unitarias, compilación web con configuración ficticia y dos bases PostgreSQL de uso exclusivo para integración en 55432/55433. No se usaron las bases persistentes, Firebase real ni servicios externos de IA o telemetría. Se actualizaron los manifiestos de compilación de los dos servidores para incluir el módulo compartido de motivos. No se construyeron imágenes de despliegue.

| Control repetido | Resultado |
| --- | ---: |
| Infraestructura y herramientas | 863 |
| Servidor de Verity | 2.167 |
| Servidor de MBA | 387 |
| Interfaz de Verity | 751 |
| Integración de Verity | 166 y dos omisiones opcionales de RAG |
| Integración de MBA | 19 |
| Navegador en la compilación local | 30 |
| **Total sin contar repeticiones** | **4.383 superadas** |

Se incorporaron 53 pruebas nuevas respecto de esas mismas baterías del primer recorrido, además de ampliar comprobaciones existentes. Aquí no se incluyen las 28 pruebas de la interfaz independiente de MBA ni los cinco recorridos del lector de la ronda anterior. La selección específica de privacidad pasó sus 797 casos (44 de infraestructura, 312 de Verity, 165 de MBA y 276 de interfaz). Se incluye dentro del total. Los 44 avisos de estilo de la interfaz se mantienen, sin errores. Cobertura de líneas en Verity del 89,39 % y en MBA del 85,38 %, sin reducir umbrales.

Para repetir los controles, ejecutar desde la raíz con la sesión local detenida y los puertos de pruebas libres.

```powershell
node tools/ci/checks.cjs run root unit
node tools/ci/checks.cjs run verity-backend types
node tools/ci/checks.cjs run verity-backend coverage
node tools/ci/checks.cjs run mba-backend types
node tools/ci/checks.cjs run mba-backend coverage
node tools/ci/checks.cjs run verity-frontend types
node tools/ci/checks.cjs run verity-frontend unit
node tools/ci/checks.cjs run verity-frontend lint
node tools/ci/checks.cjs run verity-frontend build
node tools/ci/checks.cjs run verity-frontend browser
node tools/ci/integration.cjs run verity
node tools/ci/integration.cjs run mba
```

Los controles de cobertura vuelven a ejecutar los casos unitarios. El navegador usó Chromium y la aplicación de prueba en 127.0.0.1:3106. Los auxiliares locales de la auditoría inicial se volvieron a ejecutar. La protección de archivos se verificó en los 88 elementos del perfil y de las copias, sin leer sus contenidos. Los 996 campos del CSV estático se revisaron sin detectar prefijos de fórmula. Si cambia la ubicación de las copias, volver a revisar los permisos.

Las regresiones permanentes incluyen el [registro HTTP y errores de Verity](../../../backend/tests/infrastructure/http/middleware/admin-privacy.spec.ts), los [errores de MBA](../../../media-bias-atlas/backend/tests/unit/admin-privacy.test.ts), los [motivos administrativos](../../../tests/harness/admin-reason.test.cjs) y la [paridad de filtros y telemetría web](../../../frontend/tests/lib/admin/privacy.spec.ts). Reabrir TD-ADM-004 si reaparecen marcadores en respuestas, registros o telemetría, falta la protección de caché o se registra un motivo rechazado.

## Primera auditoría · Evidencia histórica anterior a las correcciones

**Dictamen inicial · ADM17 no superado.** El registro general de Verity podía incluir datos de solicitudes administrativas. Las tres incidencias descritas a continuación motivaron la segunda auditoría.

## Qué se comprobó

- Rama `feature/v2-admin-dashboard`, HEAD `bfdbc0d3b92024913f1904ae2d1913a8f0942646`, con 16 archivos modificados y dos nuevos al inicio. Base de comparación `6487805`. Windows, Node 24.11.0. El árbol de trabajo incluye los ajustes previos de F. Los resultados corresponden a este estado local.
- Revisión de código y pruebas de componentes en procesos aislados, con identificadores ficticios, Sentry desactivado, dobles y servicios de datos desconectados. No se consultaron historiales privados, archivos de credenciales ni contenidos de las copias. No hubo cambios de cuentas, operaciones reales del panel, pruebas sobre V1 o el VPS, publicación ni consumo de IA.
- Se usaron como referencias las guías OWASP de [autorización por solicitud](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html), [datos que excluir de los registros](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html#data-to-exclude) y [seguridad de las API](https://cheatsheetseries.owasp.org/cheatsheets/REST_Security_Cheat_Sheet.html). Esta revisión se limita a la función administrativa de V2 y sus dependencias directas.

## Hallazgos iniciales y criterios de cierre

### F-01 · P1 · Datos privados en registros HTTP de Verity

**Confirmado en componentes.** El [registro HTTP](../../../backend/src/infrastructure/http/middleware/request.logger.ts) conserva la URL y parámetros en el objeto de petición y repite la URL en el mensaje. El [gestor de errores](../../../backend/src/infrastructure/http/middleware/error.handler.ts) entrega el error completo al registrador. El [registro central](../../../backend/src/infrastructure/logger/logger.ts) oculta determinadas cabeceras, pero no cubre todos esos campos.

En pruebas con el registrador real y un destino de prueba, aparecieron el identificador de la cuenta consultada y el cursor de paginación. Al procesar un cuerpo JSON inválido apareció también su marcador en dos eventos de error. No aparecieron los marcadores de autorización, cookie, secreto interno ni motivo de una solicitud válida. La bitácora administrativa específica usa plantillas de ruta, pero eso no evita las copias del registro general.

**Alcance.** El [lanzador local](../../../tools/local/local.cjs) emplea [procesos con salida estándar descartada](../../../tools/ci/ecosystem.cjs) y configuración aislada. El [adaptador de Sentry](../../../backend/src/infrastructure/logger/sentry-stream.ts) puede recoger esos mensajes si se habilita. Se demostró lo que emite el componente al capturar su salida, sin acreditar almacenamiento histórico ni envío a terceros. La prioridad responde a que el contenido de una solicitud puede acabar fuera de la bitácora autorizada.

**Cierre exigido.** Usar una lista explícita de campos técnicos, plantilla fija de operación, identificador de correlación seguro, resultado y duración. Excluir URL original, parámetros, cuerpo y errores en bruto de mensajes, objetos y telemetría. Mantener el rastro autorizado de cambios. Probar éxito, denegación, error de análisis y error interno con nivel de registro activo, incluido el destino de telemetría simulado. Exigir cero marcadores privados en todos los destinos y conservar evidencia del resultado de la operación.

### F-02 · P2 · Errores anteriores a la autorización y diagnósticos internos

**Confirmado en componentes.** En [Verity](../../../backend/src/infrastructure/http/server.ts) y [MBA](../../../media-bias-atlas/backend/src/infrastructure/http/server.ts), el procesamiento del cuerpo precede a la protección de las rutas. El JSON inválido produjo 500 sin `Cache-Control: no-store` en ambos. Verity devolvió además la ruta con el identificador ficticio y el identificador de petición recibido. MBA devolvió un error genérico. Esto no demuestra que una caché guardara la respuesta ni que se accediera a datos de otra cuenta.

En otra prueba del controlador de AI Observer con un servicio simulado que lanzó un error de infraestructura, la respuesta directa de Verity incluyó el diagnóstico ficticio en `details.originalMessage`. Se conservó `no-store`. El caso prueba el tratamiento de esa excepción, sin demostrar que el servicio real la produzca ni que el intermediario web la reenvíe.

**Cierre exigido.** Aplicar la política de no almacenamiento antes del procesamiento del cuerpo y de las salidas tempranas. Devolver un error de cliente apropiado para JSON inválido, mensajes públicos estables y un identificador de soporte controlado. Repetir en ambos servidores y el intermediario para errores de formato, autorización, límites y fallos internos. Comprobar que nadie recibe cuerpos, rutas con identificadores, detalles técnicos o diagnósticos originales.

### F-03 · P2 · Motivo de cambios visible en el historial

**Riesgo preventivo por diseño.** El motivo libre forma parte de la auditoría. [Accesos](../../../backend/src/application/admin/admin-access.service.ts), [operaciones locales](../../../tools/local/admin-operations.cjs) y [fuentes](../../../frontend/components/admin/feed-management.tsx) conservan o muestran ese texto. Las comprobaciones de longitud y formato no impiden que un operador escriba datos personales o credenciales por error. La vista de auditoría muestra el motivo a los administradores autorizados. No se ha inspeccionado texto real ni constatado un incidente.

**Cierre exigido.** Advertir antes de guardar, impedir patrones inequívocos de credenciales en el servidor y definir qué detalle necesita cada permiso. Considerar motivos normalizados. Probar marcadores ficticios, verificar que un rechazo no introduce el texto en registros y comprobar que la auditoría válida sigue siendo útil. Acordar alcance y conservación antes de delegar acceso amplio.

## Controles con evidencia favorable

| Área | Evidencia y límites |
| --- | --- |
| Identidad y permisos | [Verity](../../../backend/src/infrastructure/http/middleware/admin-auth.middleware.ts) y [MBA](../../../media-bias-atlas/backend/src/infrastructure/http/middleware/require-admin.ts) comprueban revocación, UID, estado de cuenta y administración estricta en token y registro actual. Se revisaron capacidades y protección del propietario según la [matriz](permissions.md). Se usaron pruebas con dobles. |
| Cambio de usuario | El panel separa memoria por UID y descarta respuestas tardías. AI Observer incluye UID en sus consultas y usa `gcTime: 0`. La sesión limpia consultas privadas antes del cierre y al cambiar de identidad. Las pruebas específicas incluyen respuestas tardías. El recorrido anterior administrador → invitado → FREE en Chromium se conserva como evidencia previa. |
| Respuestas y almacenamiento | Se revisaron las listas de campos de usuarios, fuentes, política y métricas de IA, así como la supresión de diagnósticos en los resultados normales de Observer. No se identificó escritura propia de los datos del panel en almacenamiento persistente del navegador en los componentes revisados. La persistencia de la sesión de Firebase es independiente. Se mantiene la excepción F-02. |
| Operación | Se revisaron las acciones enumeradas, los controles de permisos, idempotencia, exclusión y límites. No se identificaron comandos arbitrarios, edición de secretos, borrado de cuentas, purga o restauración sobre la base activa desde el panel. El servicio local ejecuta tareas predeterminadas. |
| Archivos privados | Revisión de permisos de Windows sobre 39 elementos del perfil y 49 de la ubicación de copias, incluidos los directorios raíz. Sin concesiones adicionales a las identidades previstas, enlaces de sistema de archivos ni errores de lectura de permisos. Se revisaron reglas de acceso, sin abrir contenidos ni probar restauraciones o cifrado de las copias. |
| CSV y repositorio | El CSV estático de D contiene 83 filas y 996 campos sin prefijos detectados de fórmula o control. No se localizó exportador CSV del panel. En 237 archivos de trabajo cambiados o nuevos respecto de la base, la revisión por patrones encontró un delimitador de ejemplo preexistente en el README, sin material de clave. No se hizo un análisis completo del historial de Git ni de archivos privados. |

## Pruebas y repetición

Se ejecutó una selección de las pruebas locales de `tools/ci/checks.cjs` con `environment('unit')`. Estos casos se solapan con el primer recorrido de F y no se suman a las 4.363 pruebas anteriores.

| Alcance | Resultado |
| --- | ---: |
| Infraestructura, roles, permisos, operaciones, fuentes y resumen local | 43 |
| Verity backend, 16 archivos | 301 |
| MBA backend, 9 archivos | 160 |
| Verity frontend, 18 archivos | 256 |
| **Total superadas** | **760** |

Se seleccionaron los archivos de infraestructura `admin-permissions`, `admin-operations`, `admin-rss`, `local-admin-snapshot` y `firebase-admin-role`. En los otros tres módulos se filtró Vitest por `admin`, `ai-usage`, `auth-session-cache`, `operational-policy`, `logger` y `own-profile-write`. Las pruebas de Verity usan registro silencioso en modo test. El ensayo complementario activó la salida JSON del registrador en un proceso aislado para que la ausencia de eventos no se confundiera con un filtrado correcto.

**Repetición local.** Desde la raíz, `node tmp/admin-f/privacy-tests.cjs` repite la selección y `node tmp/admin-f/privacy-audit.cjs` observa los marcadores en respuestas y registros. Ambos auxiliares están fuera de Git. El segundo reproduce resultados y no es una prueba de aceptación automática. Los primeros tres éxitos utilizan una respuesta simulada para aislar el registrador. El ensayo de MBA sustituye las rutas y la conexión a datos. Los casos ya tienen regresiones permanentes. Repetirlas sobre la candidata final.

## Pendientes fuera del ensayo

- La [validación de Firebase de staging](../verity-ecosystem/firebase-staging-validation.md) registra la sustitución comunicada de una clave anterior. Falta evidencia independiente de que la clave antigua ya no sea válida en IAM. Verificarlo en el proyecto de pruebas sin copiar claves, conforme a la [guía de Google Cloud](https://docs.cloud.google.com/iam/docs/best-practices-for-managing-service-account-keys). No se cambió IAM ni se usaron claves en la auditoría.
- Siguen abiertas TD-ADM-001 a TD-ADM-003, incluyendo la comprobación real del segundo factor antes de delegar ampliamente. La prueba en dispositivos físicos quedó aplazada el 20 de diciembre según [TD-ADM-005](../verity-ecosystem/technical-debt.md#td-adm-005--validación-en-dispositivos-físicos). La candidata local conserva su validación por commit. No se repitió la navegación con identidades reales ni se auditaron proveedores externos.
- F-01 a F-03 se cerraron en la [segunda auditoría](#segunda-auditoría-local). Sobre la candidata definitiva, repetir las pruebas, el cambio de cuenta, el botón Atrás y la recuperación de pestañas. Se conserva la conformidad visual anterior de David.
