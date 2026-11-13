# D5 y controles de calidad — cierre del lote local

Fecha: 2026-11-13. Rama: integration/verity-ecosystem; base de trabajo 024a183. Resultados locales con Node 24.11.0 / npm 11.6.1 en Windows. No se ha publicado en GitHub, ejecutado Actions remoto ni desplegado.

## Resultado y alcance

Se concreta la configuración operativa de ambos backends según [ADR-005](../../adrs/ADR-005-operational-controls.md): retención por defecto de 180 días para ejecuciones y 30 para debug, acotada y validada al iniciar el servicio. La vista previa cuenta impactos y devuelve fechas explícitas sin aplicar borrados. No se añade cron, ruta o proceso de limpieza. Las expiraciones debug ya almacenadas se conservan; cambiar configuración afecta las nuevas.

Se mantienen diez escrituras administrativas por minuto e identidad y una operación simultánea por proceso. También se rechazan opciones programáticas numéricas inválidas; los límites no equivalen a presupuesto monetario compartido. No cambia cuotas comerciales, modelo, índices ni permisos Firebase reales.

Se prepara un workflow de cuatro jobs: harness, matriz de paquetes, cobertura y navegador. Usa herramientas locales enumeradas, versiones fijadas, acciones por SHA, permisos de solo lectura y sin secretos de repositorio. El ejecutor separa generación de clientes/compilación de migraciones y arranque de aplicación. [Uso y límites](../../../tools/ci/README.md).

La línea base presentaba 53 errores de lint en el frontend principal. Se corrigen tipos, hidratación, estado derivado y componentes, conservando las reglas y añadiendo regresiones de elegibilidad publicitaria. Quedan 45 advertencias, sin errores. La búsqueda mantiene navegación por URL y los errores generales conservan la recarga completa.

MBA necesitaba el plugin de cobertura de su misma versión de Vitest: se añade @vitest/coverage-v8 1.6.1 como dependencia de desarrollo, sin cambiar versiones existentes. Se excluyen únicamente cliente Prisma generado y declaraciones .d.ts, que distorsionaban la medida. Se amplían regresiones reales de observabilidad, precios, prompts, URL y descubrimiento; no se rebajan umbrales ni se excluye código ejecutable de aplicación.

## Evidencia ejecutada

| Comprobación | Resultado |
| --- | --- |
| Backend Verity | 947 pruebas; tipos y build correctos. Cobertura: líneas 83,24%, sentencias 83,14%, funciones 84,74%, ramas 80,71%; supera sus cuatro umbrales del 80%. |
| Backend MBA | 244 pruebas; tipos y build correctos. Cobertura: líneas/sentencias 80,57%, ramas 84,54%, funciones 78,16%. Supera su umbral configurado de 80% de líneas; no exige 80% de funciones. |
| Frontend Verity | 358 pruebas; tipos, build y lint correctos (0 errores, 45 advertencias). |
| Frontend MBA | 28 pruebas; tipos, build y lint correctos (0 errores y advertencias). |
| Harness | 205 pruebas correctas. |
| Navegador aislado | 10 recorridos de portada/login y denegación administrativa anónima en build de producción, incluso con bypass antiguo configurado. Se abortan solicitudes externas. |
| MBA con API y PostgreSQL reales de pruebas | 5 recorridos sin mocks API; ocho tablas idénticas antes/después y cero intentos de proveedores. Después, 14 integraciones legacy pasan en la DB desechable. |
| Preview de retención, ambos PostgreSQL desechables | Cada uno devuelve una ejecución y un payload candidatos; hashes completos antes/después iguales, cero intentos de red y applied=false. |

Los previews prueban límites temporales estrictos: una fila anterior al corte es candidata; una creada exactamente en el corte se conserva; una expiración exactamente igual a la referencia aún no se vacía. Las fechas de fixtures se envían como texto UTC para evitar conversiones locales del driver. Solo se crean cuatro registros ficticios por base nueva. El comando rehúsa bases con tablas de aplicación no vacías y verifica el destino exclusivo y su propietario.

Las pruebas se ejecutan mediante node tools/ci/checks.cjs run con cada módulo y check: coverage/types/build de backends, unit/types/build/lint de frontends, root unit y verity-frontend browser. La cobertura ejecuta las mismas suites unitarias, sin sumarlas como pruebas distintas. También se comprueban tipos y lint de la configuración de navegador. Se valida sintaxis YAML con los cuatro jobs. Todas las órdenes finales terminan con código 0.

[Resumen saneado y hashes](../../../tests/harness/results/operational-quality-v1.summary.json). Logs locales no versionados: tmp/d5, tmp/d5-reader y tmp/d5-verity-retention. Los contenedores de prueba se retiran; puertos 55432, 55433, 3106, 3142 y 3144 cerrados. No se interviene en otros contenedores existentes.

## Pendientes y siguiente paso

D5 queda concretada y validada para configuración/vista previa local; su cumplimiento completo en producción permanece abierto. [TD-OPS-001/002](technical-debt.md) requieren plan de mantenimiento y activación de retención, así como importe/periodo y reserva monetaria persistente antes de certificar un techo global de gasto. No se aplica limpieza real ni se hace una llamada IA de pago.

Los resultados Windows no sustituyen una ejecución Linux limpia de Actions. La publicación del workflow y la protección de ramas están pendientes. El workflow actual automatiza unitarias, tipos, builds, lint, cobertura y smoke, pero no toda la integración DB ni E2E del [gate de calidad](../../CALIDAD.md). La validación real de Firebase en staging y TD-RAG-001/002 siguen abiertas; no se acredita RAG listo para producción.

El siguiente lote lógico es preparar la entrega reproducible en staging: automatizar integración DB/recorrido MBA en CI, definir configuración de entorno y comprobar Firebase real con identidades de prueba autorizadas. Publicación, roles reales, activación de limpieza, gasto IA y despliegue conservan sus puertas específicas.
