# V2-01: auditoría local integral y prioridades

Fecha: 2026-11-13. Base65f1df4, rama integration/verity-ecosystem. Diagnóstico completado; correcciones de producto pendientes. [Roadmap vigente](roadmap-v2.0.md).

Nota posterior de trazabilidad (2026-11-13): este informe describe la auditoría de65f1df4, sin reescribir sus resultados. La implementación posterior y la precisión de AUD010 están en el [informe local](v2-local-validation.md) y el backlog vigente:11P1/5P2. La sonda AUD010 empleó telemetría rechazante; el servicio real ya captura fallos DB ordinarios. No se afirma que se reprodujera una caída DB real.

## Conclusión

Se registran **16 incidencias nuevas: 12 P1 y 4 P2**. No hay P0 confirmado, lo que no equivale a una certificación de ausencia de vulnerabilidades. Las cuatro deudas previas RAG/OPS continúan abiertas y no se duplican. La v2.0 necesita correcciones antes de aceptación local o entrega.

Entregables: [backlog único con reproducción/cierre](v2-backlog.md), [matriz AC01–AC14 y guion de uso](v2-acceptance-matrix.md), [resumen de evidencia saneada](../../../tests/harness/results/v2-audit-v1.summary.json).

## Alcance real

Revisión dirigida por flujos críticos: Verity backend y frontend, integración MBA, AI Observer/proxy, identidad, perfil/favoritos, cuotas/coste, operaciones, datos y preparación de entrega. Se inspeccionan implementaciones y pruebas existentes; los hallazgos indican referencias y si su evidencia es estática o reproduce código en memoria. No se afirma una revisión exhaustiva línea por línea ni una auditoría de intrusión externa.

No se modifica código de aplicación, configuración privada, dependencias o tests de producto. No se arrancan aplicaciones/DB, ejecutan migraciones, navegador/UAT, Firebase real o proveedores IA; tampoco se consulta V1/VPS, publica GitHub o despliega. Las sondas usan dependencias/fixtures ficticios, código real cuando se indica, y red bloqueada. Sus resultados no certifican una ejecución end-to-end o DB concurrente.

## Comprobaciones actuales

Once órdenes explícitas de tools/ci/checks.cjs, todas con salida0: coverage de ambos backends, unit de ambos frontends y root, tipos de los cuatro módulos y lint de ambos frontends. La cobertura ya ejecuta las suites backend; no se suman de nuevo como unitarias distintas.

| Módulo | Resultado actual |
| --- | --- |
| Verity backend | 947 pruebas en76 archivos; tipos correctos; cobertura líneas83,24%, sentencias83,14%, funciones84,74%, ramas80,71%; umbrales configurados superados. |
| MBA backend | 244 pruebas en29 archivos; tipos correctos; líneas/sentencias80,57%, ramas84,54%, funciones78,16%; supera su gate configurado de80% líneas. |
| Frontend Verity | 358 pruebas en43 archivos; tipos y lint correctos;45 advertencias y0 errores. |
| Frontend MBA legado | 28 pruebas en10 archivos; tipos y lint correctos,0 advertencias. |
| Harness | 263 pruebas correctas. |

No se repiten builds, integración DB, navegador o cloud en este hito: las aplicaciones no cambiaron desde los lotes recientes y la auditoría no necesita esos efectos para identificar los fallos. Sus informes previos siguen disponibles con su SHA y alcance, sin convertirse en evidencia nueva del diagnóstico. Los tiempos de estas suites no son un ensayo de rendimiento del producto.

La zona crítica de CALIDAD exige más que la media global: ramas de auth ordinaria83,33%, paywall98,30%, analyze use case91,98% y Gemini58% en esta ejecución; quota.service y token-taximeter100%. Estos porcentajes no cierran la lógica crítica del controlador: la sonda de cuotas demuestra una conexión incorrecta aunque el servicio tenga100%. QA-02 debe cerrar reglas/ramas críticas y asserts de contratos; no bajar umbrales o excluir código.

## Hallazgos más relevantes

- Privacidad: búsqueda semántica pública entrega análisis/razonamiento interno; detalle/búsqueda omiten identidad en la caché; se persisten consultas administrativas y el perfil acepta respuestas de la sesión anterior.
- Identidad y operación: la sesión ordinaria omite comprobación de revocación/cuenta; el refresco global administrativo no adjunta Bearer. Las guardas administrativas D2 sí mantienen su validación y no se declaran rotas por ello.
- Cuotas: contador/periodo incoherentes en análisis, ausencia de comprobación mensual en ambos chats y escrituras no atómicas de estadísticas.
- MBA: fallo de observabilidad después de COMPLETED vuelve el análisis FAILED y provoca nuevo proveedor; rutas directas públicas exponen rawJson/errorMessage sin DTO.
- Datos: limpieza de noticias selecciona favoritos antes del borrado por IDs y puede eliminar un favorito concurrente por cascada.
- P2: contrato inválido de una fuente hace caer Observer completo, lotes500 no alcanzan pendientes antiguos, consumo propio devuelve agregado de proceso y perfil puede quedar vacío tras fallo.

No se afirma una filtración real de secretos en producción ni un coste real generado por estas sondas. Sus casos reproducen controladores/use case/QueryClient con datos ficticios y muestran mecanismos que deben corregirse.

## Evidencia adicional

Sondas ad-hoc ignoradas en tmp/v2-audit y resultados incluidos en el resumen versionado:

- verity-core-probes: FREE con500 análisis se pasa como0; dos chats al límite no invocan verificación de cuota; controlador de búsqueda anónimo conserva análisis/internal_reasoning.
- frontend-cache-probes: QueryClient reutiliza marcadores ficticios entre identidades en claves de artículo/búsqueda; dehydrate incluye consulta admin montada con gcTime0. Todavía no prueba de recorrido completo en navegador.
- mba-observer-probes: PENDING→COMPLETED→FAILED tras rechazo de completeRun con failRun posterior correcto, y nuevo proveedor al repetir; GET overview real con fetches simulados devuelve500 por fuente malformada aunque la otra es sana.
- cleanup-race-probe: orden de llamadas del job real en memoria y modelo de cascada consistente con el esquema; demuestra ausencia de revalidación de favoritos. La prueba de concurrencia con PostgreSQL queda pendiente.

Las cuatro familias registran cero intentos externos y ninguna DB real. Los escenarios estáticos restantes no se presentan como pruebas ejecutadas. Logs de los once checks: tmp/v2-audit, no versionados.

## Fortalezas y descartes

La autorización administrativa comprueba token/registro actual y deniega por fuente; el proxy lector usa allowlist/DTO/límites; las lecturas MBA previas conservan datos y no disparan proveedor. La cohorte y las fechas coinciden con las reglas de muestra mínimo5/empate/ausencias. Las listas de noticias incluyen UID; los hallazgos de caché se refieren a otras claves concretas. useAdminAccess invalida respuestas antiguas y revalida al recuperar foco.

No se encuentra escalada al editar preferencias: updateProfile preserva entitlements. El use case antiguo de favoritos sin rutas/imports activos se descarta como hallazgo. El paywall se comprueba antes de caché y la vía de análisis normal retira razonamiento interno; la exposición aparece en otra vía. No se inventan defectos nuevos por reutilizar observaciones históricas.

## Hito cerrado y siguiente lote

V2-01 queda completado como diagnóstico con backlog priorizado, mapa de aceptación, alcance de evidencia y guion UAT. No cierra AC globales ni acepta producto. Las prioridades y pruebas de cierre están preparadas para revisión y ejecución.

El siguiente lote V2-02 recomendado empieza por exposición/identidad de datos: AUD001/011, seguidos de AUD002/003/004, en commits pequeños con regresiones. Después identidad/operación, cuotas y durabilidad. Resolver en paralelo la decisión técnica RAG/OPS cuando haya protocolo y permisos pertinentes. Las pruebas de David y el ensayo VPS vendrán después de las correcciones y la cadena conjunta.

## Revisión posterior de planificación

La revisión2 del [roadmap](roadmap-v2.0.md) sustituye el orden de implementación recomendado en este informe: contratos02A, identidad/DTO02B, estado cliente02C, integridad y arranque local02D, consumo02E y resiliencia02F, con RAG/OPS como recorridos explícitos. Los hallazgos, sus prioridades y evidencias no cambian; no se han aplicado correcciones por actualizar la planificación.
