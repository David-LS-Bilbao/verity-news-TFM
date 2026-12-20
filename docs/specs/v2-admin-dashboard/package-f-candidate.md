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

## Integración local de la candidata · 20 de diciembre de 2026

Ejecución secuencial sobre `4ce8b6835b2ffdfab4fc844f87d2456df7da3306`. La diferencia respecto a `e1c42cc` solo afecta a documentación. Se utilizó Docker Desktop con PostgreSQL desechable en memoria. Cada ejecución creó y eliminó su propio contenedor y red.

| Comando | Resultado | Destino de prueba |
| --- | --- | --- |
| `node tools/ci/integration.cjs run verity` | 166 superadas y 2 opcionales omitidas | Verity en 55432 |
| `node tools/ci/integration.cjs run mba` | 19 de 19 superadas | MBA en 55433 |
| `node tools/ci/reader.cjs run` | 5 de 5 recorridos superados | Otra base MBA en 55433, API en 3142 e interfaz en 3144 |

Los dos servidores pasaron las comprobaciones de migración, copia, vista previa, aplicación de la retención, restauración y alertas con datos de prueba. Los dos casos opcionales de Verity son `rag-qualified-replay.spec.ts` y `rag-qualified-replay-v2.spec.ts`. Requieren habilitar expresamente la reproducción de vectores aprobados y siguen fuera de la batería estándar.

El lector usó la API real de MBA y datos sintéticos. Se verificaron el directorio, las fichas, la comparación de muestras, los filtros al volver atrás, el acceso móvil emulado, los países sin datos, la denegación de escrituras anónimas y de acceso a AI Observer, y la distinción entre fechas de muestra y sincronización RSS. Las nueve tablas coincidieron antes y después, incluida `mba_feed_operations`. Huella SHA-256 de la instantánea de prueba `9d711fc1393162933a301713446b1f854d1a47cbb4f4770f16aa3e2a67fd11b3`. El servidor del lector registró cero intentos de conexión externa. El ensayo no autentica contra Firebase real.

Al finalizar no quedaban recursos de Docker de estos tres proyectos ni puertos temporales ocupados. Los contenedores originales conservaron sus identificadores. Las pruebas no utilizaron V1 ni las bases persistentes de V2 en 55434 y 55435. Docker indicó que las dos bases de V2 estaban saludables y marcó `verity-news-chromadb` de V1 como `unhealthy`. No se investigó la causa ni se intervino sobre V1.

## Antes de reintegrar

1. Revisar la recarga en Firefox. Con la sesión de pruebas de V2, comprobar el cambio de identidad, el cierre de sesión seguido de Atrás y la recuperación de pestañas. Confirmar que no reaparecen datos, borradores ni permisos de la identidad anterior. Completar la [lista de revisión](package-f-results.md#comprobaciones-específicas-y-cierre-pendiente).
2. Revisar la diferencia completa, documentar las incidencias y exigir cero P0/P1. Tras aceptación y reintegración revisada, retomar el catálogo RSS de la [fase 2](../v2-local-validation/README.md).

Los dispositivos físicos quedan en [TD-ADM-005](../verity-ecosystem/technical-debt.md#td-adm-005--validación-en-dispositivos-físicos) para después del primer despliegue controlado de V2. Se mantiene la emulación local. Este trabajo no modificó V1, las bases persistentes, Firebase ni el VPS. No se hicieron llamadas de IA ni se publicó la rama.
