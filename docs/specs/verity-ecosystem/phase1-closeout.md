# Cierre de fase 1 - entorno local y comprobaciones iniciales

Fecha: 12/11/2026. Rama: `integration/verity-ecosystem`.
Estado: **fase 1 cerrada para el entorno local de integración; reproducción limpia y disponibilidad verificadas**.

## Alcance y resultados

Se consolidó el entorno, se corrigieron B01 y B02 y se preparó/ejecutó integración sobre bases nuevas desechables. No se implementaron permisos administrativos, navegación integrada ni un modelo nuevo de embeddings. No hay merge ni despliegue de producto.

| Comprobación | Resultado local |
| --- | --- |
| Verity backend unitarias | 630 pruebas, 64 archivos, PASS |
| Verity frontend unitarias | 231 pruebas, 36 archivos, PASS |
| MBA backend unitarias | 53 pruebas, 14 archivos, PASS |
| MBA frontend unitarias | 27 pruebas, 9 archivos, PASS |
| Verity integración PostgreSQL/HTTP | 94 pruebas, 6 archivos, PASS |
| MBA integración PostgreSQL/HTTP | 7 pruebas, 2 archivos, PASS |
| Guard y preflight | 26 pruebas, PASS |
| Tipos y compilación | Los cuatro módulos, PASS |

Total: 941 unitarias + 101 de integración + 26 del harness = 1.068 pruebas, sin duplicar los casos dirigidos que forman parte de sus suites. No es una medición de cobertura ni una evaluación IA real.

## Correcciones y commits de alcance separado

- `1e81e4b`: entorno local, Node 24.11.0, puertos canónicos, plantillas seguras y exclusión de generados.
- `6c80097`: B02, carga backend/.env desde src/dist antes de importar clientes; prioridad del proceso, producción sin archivo local, PORT 3002 validado; 12 regresiones.
- `9edfa4d`: B01, mocks Firebase compatibles con TypeScript y vi.stubEnv; tres casos de configuración/persistencia, sin cambiar Firebase de aplicación.
- `7c9b4bf`: API MBA frontend por defecto 3002 y tres regresiones con fetch simulado.
- `c566c85`: harness, integración PostgreSQL/HTTP y evidencia de esta fase. El commit de cierre documental es posterior y no cambia código.

B01 y B02 están cerrados localmente. La plantilla Firebase ya no contiene valores reales. La configuración pública Firebase hardcodeada en la aplicación y las acciones de Google Cloud siguen como B03 para la fase de configuración/seguridad; no se afirma haber restringido o rotado ninguna clave.

## Entorno y aislamiento

Verity API/UI: 3000/3001. MBA API/UI: 3002/3004. PostgreSQL de pruebas: 55432 y 55433, solo loopback. Se conservaron Node 24.11.0, npm 11.6.1, Prisma 7.3.0 en Verity y 5.22.0 en MBA; lockfiles sin cambios.

Se arrancó Docker Desktop y únicamente los dos servicios del proyecto `verity-integration-tests`. Se comprobó base vacía y propietario, se aplicaron 14 migraciones Verity y 5 MBA mediante migrate deploy guardado y se verificó una segunda ejecución sin migraciones pendientes. No se consultó ni modificó una base de desarrollo o producción.

MBA migrate diff devuelve 0. Verity devuelve 2 únicamente por `articles_embedding_idx`, índice HNSW con vector_cosine_ops creado deliberadamente en la migración SQL de pgvector y no representado por el datamodel Prisma. Se contrastó contra pg_indexes y el SQL original; no se eliminó ni ocultó ese índice para obtener un diff vacío.

El setup Verity simula autoingesta, ingesta reactiva, Gemini, Jina y metadata; fetch externo falla explícitamente. SSRF usa DNS determinista. MBA utiliza provider desactivado en integración. Las rutas HTTP, repositorios y PostgreSQL de las integraciones son reales. La smoke exige 200 exacto en health/readiness y recupera una noticia realmente persistida. Los fixtures locales se alinearon con la muestra mínima actual; no se cambió el algoritmo del producto.

## Evidencias y repetición

- Logs saneados en tmp/baseline/final-* y tmp/phase1c/, ignorados por Git.
- Comandos de repetición: `tests/harness/README.md`.
- Historial de diagnóstico y pruebas previas: `baseline.md`.
- Primer intento de integración: los contenedores se habían detenido; se descartó ese resultado de disponibilidad. Se repitió el arranque y preparación de forma continua y se consiguieron los resultados anteriores.
- Reproducción completada desde git archive del commit `c566c857521911ccabda900d68551c194ef64ea7`: 24 pasos, todos con exit 0. No se copiaron node_modules, archivos .env ni credenciales del checkout de trabajo; npm ci reinstaló los cinco paquetes desde lockfiles y caché offline. Se generaron clientes locales y se repitieron tipos, unitarias, harness, cuatro builds, preparación de DB e integraciones. Los recuentos son los mismos; no se suman ambas ejecuciones.
- Disponibilidad real desde los builds de la copia limpia: Verity API 3000 y UI 3001, MBA API 3002 y UI 3004, todos HTTP 200. Readiness Verity confirmó consulta SQL. Las UIs se comprobaron por HTTP, no mediante login real o navegación E2E completa.
- PostgreSQL observado en las imágenes locales: Verity pgvector/pg16 con PostgreSQL 16.12; MBA postgres:16-alpine con 16.11. Las etiquetas de imagen no son digests inmutables; se registra esta limitación para CI posterior.
- Se cerraron los procesos de disponibilidad y los dos contenedores del proyecto de pruebas. Su tmpfs se descartó; no se detuvo Docker Desktop ni se tocaron otros proyectos. La copia temporal se eliminó tras comprobar ruta y marcador; se conservan los logs y JSON de resultados en tmp/phase1c.

## Límites y siguiente fase

No se ha medido cobertura global nueva, ejecutado el E2E completo con identidad real, certificado seguridad administrativa ni validado embeddings/proveedores en vivo. Algunos tests legacy conservan aserciones permisivas; la smoke exacta evita usar solo su verde como prueba del entorno. El endurecimiento exhaustivo pertenece a QA posterior.

No se usaron credenciales reales ni se hicieron llamadas IA facturables. Las compilaciones Next pueden descargar fuentes y emitir telemetría de build sin token Sentry; no son ejecuciones offline. B03, decisiones D1-D4 y los límites de consumo/retención pendientes de D5 no quedan resueltos por cerrar esta fase local.

La preparación del entorno queda cerrada. El siguiente trabajo es definir la autoridad administrativa (D2) y proteger AI Observer y operaciones MBA, con pruebas 401/403 y ausencia de efectos tras denegación.

El cierre cubre el entorno local y la porción de aislamiento de AC14. No cierra los criterios de autorización/privacidad de producción que dependen de fase 2, ni certifica una release lista para publicar.
