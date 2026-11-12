# Integraciones Verity: ejecución aislada

Las suites de esta carpeta se ejecutan únicamente mediante `npm run test:integration` y `vitest.integration.config.ts`. Están excluidas de la configuración predeterminada y de `test:unit`.

Consulta el [harness compartido](../../../tests/harness/README.md) para las bases desechables, variables, puertos y límites. Ya no existe un fallback de integración hacia la base de desarrollo.

Antes de importar suites se exige `VERITY_TEST_DATABASE_URL` explícita, base `verity_news_integration_test`, loopback en puerto 55432 e `INTEGRATION_DATABASE_DISPOSABLE=1`. Los parámetros que cambian host o esquema se rechazan. Nunca uses una base de datos existente que contenga información que quieras conservar.

## Alcance de las suites históricas

- `routing-logic.spec.ts`: categorías, ubicación y paginación; crea datos con Prisma.
- `analyze.controller.spec.ts`: API de análisis con DB.
- `news.controller.spec.ts`: importa servidor y contenedor de dependencias.
- `rate-limiting.spec.ts`: contratos HTTP con Express y mocks.
- `ssrf-protection.spec.ts`: validación de URLs, incluye consultas DNS.

Los comentarios antiguos sobre mocks no bastan: algunas suites inicializan clientes y autoingesta reales. El setup ahora simula autoingesta, ingesta reactiva, IA y scraping; SSRF usa DNS determinista. El guard protege la selección de DB y no sustituye esos mocks. No se validan proveedores IA reales ni nuevos permisos administrativos.

## Preparación y validación

1. Crear únicamente los servicios desechables del compose de pruebas, en un lote autorizado.
2. Preparar por separado el esquema Verity con su Prisma local y destino validado.
3. Conservar aislamiento externo, limpieza y fixtures suficientes para el alcance local.
4. Ejecutar integración serial y registrar resultados reales, sin atribuir resultados históricos.

Las pruebas nuevas deben simular proveedores externos y justificar cualquier escritura en la DB desechable. No ejecutar seeds, migrate dev o limpieza global sobre desarrollo/producción para preparar este entorno.

`environment-smoke.spec.ts` exige status 200 y contenido exacto en health/readiness y una noticia realmente persistida. Parte de las suites históricas conserva aserciones permisivas que no equivalen a contratos exhaustivos.
