# Paquete F · Primera validación técnica del panel

18 de diciembre de 2026 · **Antecedente del [cierre local](package-f-final.md)** · [Plan](plan.md) · [Matriz de aceptación](acceptance.md)

La integración de PostgreSQL que quedó pendiente en E ya pasó. Se corrigieron dos fallos en las comprobaciones de MBA y un problema de uso móvil en AI Observer. David confirmó el funcionamiento de las secciones revisadas en local. El código definitivo se comprobó en la ronda posterior.

## Alcance y trazabilidad

- Rama `feature/v2-admin-dashboard`. Punto de partida publicado `bfdbc0d3b92024913f1904ae2d1913a8f0942646`, sobre `v2/local-validation` en `6487805`. Las correcciones de F son locales. Los resultados recogen varias ejecuciones y aún no certifican un único commit final.
- Windows 11 Pro, Node 24.11.0, Docker Desktop y Playwright 1.58.1. Integración en bases desechables en 55432/55433. Las comprobaciones de interfaz usaron el perfil local de V2 y cuentas de prueba de Firebase de staging, sin cambiar permisos, cuotas ni cuentas personales.
- No se ejecutaron purgas, restauraciones sobre las bases persistentes, llamadas de IA, despliegues ni fusiones. La huella del registro de presupuesto se mantuvo estable. El límite conjunto sigue en 4 €.

## Resultados reproducibles

Desde la raíz, usar `node tools/ci/checks.cjs run <módulo> <control>` para los cinco primeros módulos de la tabla. Ejecutar las compilaciones de interfaz sin compartir la carpeta de compilación de una sesión activa. Véase la [guía de pruebas](../../../tools/ci/README.md).

| Módulo o comando | Control | Superadas |
| --- | --- | ---: |
| `root` | `unit` | 847 |
| `verity-backend` | `unit` | 2.156 |
| `mba-backend` | `unit` | 382 |
| `verity-frontend` | `unit` | 731 |
| `mba-frontend` | `unit` | 28 |
| `node tools/ci/integration.cjs run verity` | PostgreSQL, migraciones y operación aislada | 166 |
| `node tools/ci/integration.cjs run mba` | PostgreSQL, migraciones y operación aislada | 19 |
| `verity-frontend` | `browser` | 29 |
| `node tools/ci/reader.cjs run` | Lectura MBA con navegador y comparación de las tablas | 5 |
| **Total** | **Sin sumar repeticiones, cobertura ni recorridos exploratorios** | **4.363** |

Dos pruebas opcionales de reproducción RAG de Verity quedaron omitidas (`rag-qualified-replay.spec.ts` y `rag-qualified-replay-v2.spec.ts`). Los cuatro módulos de la aplicación pasaron tipos y compilación. Ambos frontends pasaron el control de estilo. Verity mantiene 44 avisos y cero errores.

| Backend · control `coverage` | Sentencias | Ramas | Funciones | Líneas |
| --- | ---: | ---: | ---: | ---: |
| Verity | 88,13 % | 87,66 % | 88,13 % | 89,22 % |
| MBA | 84,90 % | 84,08 % | 82,31 % | 85,30 % |

Las 29 pruebas de navegador y los cinco recorridos del lector se ejecutaron antes del último ajuste visual. Después se repitieron las pruebas de componentes, tipos, estilo, compilación local y la matriz de navegadores del panel. Repetir los controles aplicables sobre la candidata final.

## Incidencias resueltas

1. **Lector MBA.** La comprobación esperaba ocho tablas y rechazaba la novena, `mba_feed_operations`, añadida en D. Ahora exige las nueve por nombre y compara todo el contenido antes y después. Se añadieron dos pruebas de regresión. En la repetición no cambiaron los datos y se registraron cero intentos de conexión externa del lector.
2. **Cobertura de MBA.** El primer control falló con el 79,02 % de líneas frente al mínimo del 80 %. Se añadieron 16 pruebas de gestión de fuentes con dobles para permisos, alcance por medio, exclusión, repetición de operaciones, errores y lectura del resultado. Se conservaron los umbrales.
3. **AI Observer en móvil.** La cabecera, los filtros y las tablas podían ensanchar la página. Se corrigieron las columnas, las etiquetas y la estructura de encabezados. Los controles tienen más espacio táctil y cada tabla dispone de una zona desplazable accesible por teclado. Se añadió una prueba de estructura y accesibilidad.

## Acceso, privacidad y uso del panel

| Criterio | Evidencia del primer recorrido | Límite |
| --- | --- | --- |
| ADM01–ADM06 | En Chromium, invitado, FREE y PREMIUM quedaron fuera de la vista protegida. Tres consultas por el intermediario y tres directas por perfil devolvieron 401 sin sesión y 403 con plan lector. Se añadieron seis casos de navegador para peticiones GET y POST sin sesión en D/E. | Muestra de rutas. Conservar las pruebas específicas de [B](package-b-results.md). |
| ADM07–ADM15 | Regresión de [C](package-c-results.md), [D](package-d-results.md) y [E](package-e-results.md) con integración desechable. Se comprobó el estado verificado de copias diaria y semanal. | No se probaron cambios sobre el propietario. Quedan la recuperación supervisada de operaciones inciertas y TOTP real antes de delegar administración. |
| ADM16 | Nueve secciones sin desbordamiento de página en las cuatro configuraciones indicadas abajo. Salto por teclado en escritorio, interacción táctil emulada y comprobación de las dos tablas de Observer. | Revisión visual conforme. Pruebas en dispositivos físicos aplazadas por David hasta después del despliegue según [TD-ADM-005](../verity-ecosystem/technical-debt.md#td-adm-005--validación-en-dispositivos-físicos). Mantener teclado y tacto en emulación. |
| ADM17 | En Chromium, administrador → cierre de sesión → invitado → FREE sin recuperar acceso administrativo. Seis respuestas con `no-store` y sin indicios de tokens o claves privadas en la muestra. Cero escrituras administrativas durante los recorridos. | La [auditoría de privacidad y seguridad](package-f-privacy-audit.md) detectó un P1 y dos P2, corregidos y verificados posteriormente en local. El CSV estático de D tiene 83 filas de datos y 996 campos sin prefijos de fórmula peligrosos. No se encontró una exportación CSV del panel para probar. |
| ADM18 | Evidencia local y correcciones registradas. | F-01 resuelta en local. Pendientes revisión de diferencias, pruebas sobre el commit definitivo y reintegración. |

Las seis lecturas revisadas corresponden a resumen, usuarios, fuentes Verity y MBA, política operativa y auditoría. Los recorridos usaron una sesión de navegador aislada. Para reproducirlos, iniciar con una cuenta de prueba, visitar cada sección desde el menú, usar los filtros de Observer, cerrar sesión, volver a la URL protegida y repetir con una cuenta FREE. Se bloquearon recursos externos de imágenes, medios y fuentes tipográficas y la actualización automática de noticias. Este recorrido no prueba la carga real de RSS.

| Motor | Ventana inicial | Modalidad |
| --- | --- | --- |
| Chromium 145.0.7632.6 | 1440 × 900 | Escritorio |
| Firefox 146.0.1 | 1280 × 900 | Escritorio |
| Chromium 145.0.7632.6 y WebKit 26.0 | 390 × 844 | Móvil emulado |

En los tres motores se comprobó también Observer a 320, 390, 768 y 1024 píxeles de ancho. Tras la corrección quedaron cero controles fuera de la pantalla y las tablas conservaron su propio desplazamiento. WebKit emulado no acredita una prueba en Safari de iPhone. Los registros auxiliares se conservan localmente en `tmp/admin-f/`, fuera del repositorio.

## Revisión de David · 18 de diciembre de 2026

- [x] Revisión visual y funcional de las secciones del panel local. David confirmó que funcionan y no comunicó incidencias en este recorrido.

La conformidad corresponde a la versión local revisada. No se especificaron el dispositivo, el navegador ni el resultado individual de cada escenario. Se conserva la lista de comprobaciones específicas para completar la evidencia sin repetir la revisión general.

## Resultado de la auditoría

La [auditoría de privacidad y seguridad](package-f-privacy-audit.md) está terminada. Los ensayos complementarios identificaron los hallazgos F-01, F-02 y F-03. Las 760 pruebas de la primera auditoría se solapan con las baterías anteriores. La segunda ejecución verificó las tres correcciones en local, con 53 pruebas nuevas y comprobaciones adicionales en casos ya existentes. Se retiraron también las trazas de las preguntas de los chats. La evidencia posterior figura en el [informe de privacidad](package-f-privacy-audit.md#segunda-auditoría-local).

## Alcance revisado el 20 de diciembre de 2026

La validación local mantiene las pruebas de navegación y sesiones, el escritorio y los móviles emulados. La deuda [TD-ADM-005](../verity-ecosystem/technical-debt.md#td-adm-005--validación-en-dispositivos-físicos) recoge las comprobaciones en hardware real y sus criterios de cierre tras el despliegue de V2. No se contabilizan como pruebas realizadas.

La [validación de la candidata](package-f-candidate.md) recoge por separado la corrección del historial del navegador, las pruebas con identidad simulada y los controles pendientes sobre una sesión real.

## Comprobaciones específicas y seguimiento

El [cierre local de F](package-f-final.md) distingue las revisiones de David, las comprobaciones automatizadas y las limitaciones.

- [x] David confirmó el acceso con Google, las nueve secciones y el regreso al lector en Chrome o Edge de escritorio antes del último ajuste de persistencia.
- [x] Revisar el plan propio sin guardar. El detalle entre pestañas se verificó con identidades temporales. Las protecciones del propietario se mantienen según C.
- [x] Revisar fuentes, MBA, cuotas, pausa y copia. La primera matriz de F recoge las pruebas de navegación, filtros, teclado y vistas estrechas.
- [x] Cerrar sesión y comprobar Atrás, recarga, detalle abierto y cambio de identidad en las pruebas de Firebase de staging.
- [x] Corregir F-01, F-02 y F-03 y repetir la auditoría con datos ficticios.
- [x] Completar ADM16–ADM18 sobre la candidata y revisar las [deudas](../verity-ecosystem/technical-debt.md) TD-ADM-002 y TD-ADM-003. Mantener bloqueada la delegación amplia hasta comprobar el segundo factor real.
- [x] Congelar la candidata, repetir controles, revisar cualquier P2 con mitigación y exigir cero P0/P1. Tras aceptación y revisión de la reintegración, volver a la fase 2 de [validación local](../v2-local-validation/README.md). El despliegue queda fuera del alcance.
