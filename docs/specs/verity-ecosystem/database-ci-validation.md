# Integración con base de datos automatizada — lote local

Fecha: 2026-11-13. Base 353a5de, rama integration/verity-ecosystem. Entorno local Windows, Node 24.11.0 / npm 11.6.1; PostgreSQL en contenedores Linux. Sin publicación, despliegue ni ejecución remota de GitHub Actions.

## Resultado

Se incorpora la matriz database-integration al workflow existente. Cada job instala desde lockfile y ejecuta uno de los dos backends con una base nueva del compose de pruebas. El ejecutor separado [integration.cjs](../../../tools/ci/integration.cjs) imprime un plan por defecto; solo run verity o run mba inicia servicios. No se amplía el ejecutor de unitarias para aceptar destinos reales.

La secuencia valida Docker local/Linux, ausencia de recursos del proyecto, exclusión mutua y puerto libre; genera el cliente Prisma local; arranca únicamente la DB del módulo; verifica identidad y aplica migrate deploy; ejecuta la configuración real de integración; retira los recursos en finally. No usa migrate dev, reset, servicios de desarrollo, bases heredadas o credenciales reales.

El entorno hijo elimina credenciales, destinos e inyección Node heredados. Conserva solo variables de sistema necesarias, incluidas las rutas de instalación Windows que Docker necesita para localizar Compose. Verity conserva dobles de ingesta/proveedores y fetch bloqueado; MBA conserva proveedor desactivado y Firebase simulado. No es un firewall de red del sistema operativo ni una prueba de Firebase/IA reales.

La cancelación espera el cierre del subproceso antes de limpiar. Un bloqueo atómico en el directorio temporal del sistema impide dos ejecuciones del mismo módulo bajo la misma cuenta; si queda un bloqueo tras una terminación forzada, se debe investigar su proceso antes de retirarlo. Un marcador de propiedad se crea tras el preflight y antes del arranque; GitHub tiene un paso always adicional que solo limpia cuando existe ese marcador. Un fallo de cleanup hace fallar la comprobación. No se reutiliza ni elimina un proyecto preexistente.

## Validación ejecutada

| Orden desde raíz | Resultado |
| --- | --- |
| node tools/ci/integration.cjs run verity | 108 pruebas en ocho archivos; salida 0, migraciones y cleanup completos. |
| node tools/ci/integration.cjs run mba | 14 pruebas en dos archivos; salida 0, migraciones y cleanup completos. |
| node tools/ci/checks.cjs run root unit | 221 pruebas; incluye 16 nuevas sobre preflight, entorno, fallos, cancelación y propiedad. |

Se comprueban también sintaxis Node, parseo del workflow y diff. Tras ambas integraciones no quedan contenedores, redes o volúmenes de sus proyectos; puertos 55432/55433 cerrados y marcadores retirados. No se modifican otros servicios existentes. La primera ejecución detectó falta de descubrimiento de Compose bajo el entorno saneado de Windows; se corrigió antes de repetir ambas integraciones completas.

[Resumen saneado](../../../tests/harness/results/database-ci-v1.summary.json). Logs locales no versionados: tmp/ci-database/verity.log, mba.log y harness.log. [Instrucciones y límites](../../../tools/ci/README.md). Se corrige además el ejemplo previo de retención: el flag desechable válido es exactamente 1, no true.

## Pendientes

La automatización está preparada y comprobada localmente; falta su publicación autorizada y primera ejecución limpia en GitHub Ubuntu. El recorrido lector de navegador con MBA/DB real sigue validado en el lote anterior y todavía separado de CI; este lote automatiza las suites backend. Las aserciones legacy permisivas no se convierten por ello en contratos estrictos; también se ejecuta la smoke exacta de entorno de Verity.

Siguiente trabajo: incorporar el recorrido lector real a CI y preparar staging para Firebase con identidades de prueba autorizadas. No cambia la deuda TD-RAG-001/002 o TD-OPS-001/002, ni activa borrados, llamadas IA de pago, roles reales o despliegue.
