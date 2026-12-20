# Paquete F · Candidata local del panel

20 de diciembre de 2026 · Rama `feature/v2-admin-dashboard` · [Criterios](acceptance.md) · [Primera revisión](package-f-results.md)

**Validación parcial.** Código de referencia `e1c42ccaf9ecd4e4f239f3368782bb3e6d0c3bb3`. La revisión visual anterior sigue registrada. El cierre de ADM16–ADM18 y la reintegración en `v2/local-validation` permanecen pendientes.

## Historial del navegador y permisos

Al simular que el navegador conservaba una página administrativa en memoria, tres pruebas detectaron que el formulario privado seguía montado. Al guardar la página en el historial, Verity retira el contenido privado e invalida las respuestas anteriores. Al recuperarla vuelve a consultar los permisos antes de mostrarlo. Cambiar de ventana sin abandonar la página conserva el borrador si el usuario sigue autorizado.

Los 12 casos de `admin-focus-retention.spec.tsx` pasaron con identidades simuladas. El recorrido de invitado en `admin-access.spec.ts` comprueba la denegación de acceso a Usuarios al entrar, volver atrás, recargar y abrir otra pestaña. También verifica que no se envían consultas a la API interna de administración en ese recorrido. Abrir una pestaña nueva y simular eventos de restauración no certifica el cierre de una sesión real de Google ni la restauración de una sesión completa por el navegador.

## Comprobaciones sobre la candidata

Se ejecutó `node tools/ci/checks.cjs run <módulo> <control>` con dependencias locales y proveedores aislados. El recuento excluye las repeticiones del mismo caso en distintos motores.

| Módulo | Controles | Pruebas que pasaron |
| --- | --- | ---: |
| `root` | `unit` | 863 |
| `verity-backend` | `types`, `coverage`, `build` | 2.167 |
| `mba-backend` | `types`, `coverage`, `build` | 387 |
| `mba-frontend` | `types`, `unit`, `lint`, `build` | 28 |
| `verity-frontend` | `types`, `unit`, `lint`, `build` | 756 |
| `verity-frontend` | `browser` en Chromium | 31 |

Pasaron 4.232 pruebas de la batería estándar. Compilaron los cuatro módulos. La cobertura de líneas fue del 89,39 % en el backend de Verity y del 85,38 % en el de MBA. La interfaz de Verity conserva 44 avisos de lint, sin errores.

### Comprobación adicional del acceso anónimo

Se ejecutaron los dos primeros recorridos de `frontend/tests/e2e/admin-access.spec.ts` con Playwright, un trabajador, sin reintentos, contra la compilación local en 127.0.0.1. Firefox usó 1280 × 900. Chromium y WebKit usaron 390 × 844 con emulación táctil. Las peticiones externas se bloquearon en las páginas probadas. El servidor de pruebas respondió con `next start`, que emitió un aviso por la configuración `standalone`. Esta prueba solo cubre la interfaz local. Queda fuera de su alcance el arranque del artefacto de despliegue.

- En la primera pasada sobre `e1c42cc` pasaron 5 de 6. Firefox no mostró a tiempo el aviso de acceso denegado tras recargar. En una comprobación instrumentada de ese recorrido pasaron 2 de 3. En el caso fallido el navegador notificó la carga, pero la lectura posterior de la página agotó el tiempo. No se pudo determinar la causa.
- Al repetir por separado la matriz completa tres veces pasaron 18 de 18, sin cambiar el código. Los fallos coinciden con otras baterías en paralelo. Se mantiene la incidencia de Firefox abierta para contrastarla durante la revisión de sesiones. El tiempo agotado no demuestra que se mostraran datos privados ni permite certificar esa ejecución.
- Para reproducir la matriz se puede partir de `frontend/playwright.quality.config.ts`, limitar a `admin-access.spec.ts` y a los títulos que contienen `anonymous navigation never` o `guest history`, definir los tres perfiles anteriores y usar `--repeat-each=3 --workers=1 --retries=0`. La configuración temporal y los registros quedan fuera de Git.

## Revisión local de la rama

La referencia local `v2/local-validation` en `6487805` es ancestro de la candidata. El cambio del paquete F desde `bfdbc0d` pasa `git diff --check`. Frente a la rama base, Git marca 616 líneas por retornos de carro de Windows, frente a 618 antes de F. La comprobación con `core.whitespace=cr-at-eol` pasa. Se evita una conversión masiva de archivos en esta corrección.

## Antes de reintegrar

1. Repetir con Docker Desktop disponible los controles de integración en PostgreSQL desechable mediante `node tools/ci/integration.cjs run verity`, `node tools/ci/integration.cjs run mba` y el recorrido del lector con `node tools/ci/reader.cjs run`, de uno en uno. Los 166 y 19 casos del 18 de diciembre corresponden a la revisión anterior.
2. Revisar la recarga en Firefox. Con la sesión de pruebas de V2, comprobar el cambio de identidad, el cierre de sesión seguido de Atrás y la recuperación de pestañas. Confirmar que no reaparecen datos, borradores ni permisos de la identidad anterior. Completar la [lista de revisión](package-f-results.md#comprobaciones-específicas-y-cierre-pendiente).
3. Revisar la diferencia completa, documentar las incidencias y exigir cero P0/P1. Tras aceptación y reintegración revisada, retomar el catálogo RSS de la [fase 2](../v2-local-validation/README.md).

Los dispositivos físicos quedan en [TD-ADM-005](../verity-ecosystem/technical-debt.md#td-adm-005--validación-en-dispositivos-físicos) para después del primer despliegue controlado de V2. Se mantiene la emulación local. Este trabajo no modificó V1, las bases persistentes, Firebase ni el VPS. No se hicieron llamadas de IA ni se publicó la rama.
