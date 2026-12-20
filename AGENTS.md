# Instrucciones del repositorio

## Alcance y fuentes

- Verity (`backend/`, `frontend/`) es la experiencia principal de noticias. MBA (`media-bias-atlas/`) aporta la sección lectora de medios y conserva dominio, backend y base propios. AI Observer es administración privada transversal; una sesión de usuario no acredita permisos admin.
- Consulta [spec.md](docs/specs/verity-ecosystem/spec.md) al cambiar comportamiento, permisos o contratos; consulta [plan.md](docs/specs/verity-ecosystem/plan.md) para ejecutar una fase o registrar su cierre. Distingue requisitos, código observado, antecedentes y decisiones pendientes. No es necesario leer el plan completo para un cambio menor. D1 adopta vistas lectoras /medios con backend MBA separado (docs/adrs/ADR-003-mba-reader-navigation.md). Embeddings/RAG y V2-03 están verificados técnicamente en local (docs/specs/verity-ecosystem/hito3-closure.md); aceptación humana y activación productiva mantienen las puertas de docs/specs/verity-ecosystem/technical-debt.md; D2 adopta Firebase Auth con claim admin verificado y registro actual (docs/adrs/ADR-001-firebase-administrative-identity.md). D4 conserva mínimo/cohorte y muestra fechas observadas con cobertura, sin caducidad automática (docs/adrs/ADR-004-mba-sample-dates.md).
- Las instrucciones explícitas del usuario delimitan el trabajo. Para esta versión, estas instrucciones contextualizan `docs/AI_RULES.md`, `.github/instructions/COPILOT_INSTRUCTIONS.instructions.md` y `agentesIA/`: se conserva separación de dominio/datos de MBA, pero no se exige producto o frontend separado. El código describe el presente, no invalida los cambios solicitados.
- Los manifiestos describen Next.js, no Vite como aplicación; el contenedor de dependencias Verity usa pgvector. Revisa utilidades Chroma legacy antes de reutilizarlas. Los runbooks históricos no fijan puertos, ramas, resultados de tests ni permisos actuales. No ejecutes sus pasos fuera del encargo.

## Campaña V2 de validación local

- La rama `v2/local-validation` parte de `integration/verity-ecosystem` en `23a0f74565b59ffdf2d1f92b4f2fca001f9f6f39`. Lee [el README de la campaña](docs/specs/v2-local-validation/README.md), [el plan](docs/specs/v2-local-validation/plan.md), [los criterios de aceptación](docs/specs/v2-local-validation/acceptance.md) y [el protocolo de pruebas](docs/specs/v2-local-validation/test-protocol.md) antes de ejecutar una fase. Los documentos históricos conservan su propio SHA y alcance.
- Esta campaña termina en una candidata verificada **en local** con RSS y medios reales, Verity/MBA/Observer integrados, IA y RAG evaluados, seguridad y móvil revisados. No ejecutar staging remoto, acceder al VPS, sustituir V1, migrar producción ni etiquetar una release por inferencia de este plan.
- Inventariar y recorrer el catálogo RSS completo en bases V2 aisladas; registrar por feed cobertura, errores y datos efectivamente disponibles. Considerar toda noticia, URL y metadato externo como entrada no confiable. No usar credenciales, contenedores o bases de V1 como atajo.
- El máximo único de IA sigue siendo 4 EUR acumulados para todo el proyecto, incluida V2. Conservar el registro canónico y sus reservas históricas; antes de cada lote real, verificar proveedor/modelo/tarifa/perfil, coste máximo y parada. Si la comparación multimodelo no cabe en el saldo prudente, mantenerla pendiente en lugar de reiniciar o ampliar el presupuesto.
- Cada agente o lote devuelve archivos modificados, SHA, destinos, pruebas realmente ejecutadas, resultados, coste y limitaciones. Corregir y repetir pruebas afectadas. La revisión visual previa conforme no cierra calidad editorial ni UAT con noticias reales.

## Perfil local persistente

- La sesión habitual se administra con `tools/local/local.cjs`; consulta [el runbook](docs/specs/v2-local-validation/local-persistence.md). Proyecto Docker `verity-v2-local`, bases dedicadas en 55434/55435 y volúmenes permanentes. Nunca dirigir seeds, resets, migraciones de bases desechables, limpieza del harness o `down -v` hacia estos datos.
- El estado privado está fuera del repositorio y las copias en D:, con ACL y DPAPI del usuario. Cargar credenciales solo mediante los módulos del perfil; no imprimirlas ni inspeccionar su texto. Stop y restart conservan datos e identidades.
- Retención de noticias en preview, sin borrado automático: se conserva el corpus solicitado. Los umbrales de espacio bloquean ingesta; no eliminan datos. Una purga requiere instrucción explícita y evidencia concreta de preview/copia verificada. No inferir autorización de borrado por disponer del código legacy de limpieza.

## Protección del trabajo y de los datos

- Comprueba estado, rama y diff antes y después. Conserva cambios ajenos; no uses reset, clean, stash, cambios de rama, commits, merges o publicación sin autorización aplicable. No hagas force push.
- No muestres valores de secretos ni leas contenido de credenciales. No subas `.env`, service accounts, clientes Prisma generados ni resultados con datos sensibles. Usa nombres de variables y evidencia saneada.
- No instales, arranques servicios, ejecutes migraciones/seeds/backfills o despliegues por inferencia de un runbook. Verifica alcance y destino de cada operación de datos; pruebas de integración usan bases aisladas. El Dockerfile Verity migra al arrancar y Playwright puede iniciar el frontend.

## Desarrollo y comprobaciones

- Conserva Clean Architecture, validación en infraestructura, contratos válidos y separación de migraciones. Ningún dominio escribe directamente en las tablas del otro. Evalúa coste, versión y posibilidad de caché antes de cambiar prompts o proveedores.
- Aplica [docs/CALIDAD.md](docs/CALIDAD.md) proporcionalmente al cambio: documentación requiere revisión de fuentes, enlaces y diff; lógica requiere pruebas de comportamiento; auth/coste/paywall requieren casos positivos y negativos. Los gates previos a merge de aplicación siguen vigentes. No escribas tests que solo repitan la implementación.
- Comandos contrastados con manifiestos/configuración, no certificados por ejecución; cada fila se ejecuta desde su directorio, con dependencias ya preparadas:

| Directorio | Validación disponible |
| --- | --- |
| `backend` | `npm run typecheck`, `npx vitest run`, `npm run test:coverage`, `npm run build` |
| `frontend` | `npx tsc --noEmit`, `npm run test:run`, `npm run lint`, `npm run build`, `npm run test:e2e:smoke` |
| `media-bias-atlas/backend` | `npx tsc --noEmit`, `npx vitest run`, `npm run build` |
| `media-bias-atlas/frontend` | `npx tsc --noEmit`, `npx vitest run`, `npm run lint`, `npm run build` |

- En PowerShell usa `npm.cmd`/`npx.cmd` si los wrappers `.ps1` están bloqueados; no cambies la política para resolverlo. No permitas descargas imprevistas por `npx`. La raíz no es un workspace npm; dispone de test:harness. Consulta límites de coverage/lint y aislamiento en el plan.
- El [harness de integración](tests/harness/README.md) exige destino explícito por módulo y base desechable local. Las configuraciones predeterminadas excluyen integración; `test:unit` no acredita el gate completo. Ejecuta `npm run test:harness` en raíz para comprobar el preflight sin DB. No ejecutar suites legacy con proveedores reales solo por tener un destino válido.
- No declares una prueba superada sin ejecutarla. Informa comando, resultado, commit/entorno y limitaciones; separa comprobación documental de tests, resultados históricos y evaluaciones IA reales. No publiques secretos en logs de validación.

## Subagentes y edición paralela

- Usa subagentes para tareas independientes cuando aporten valor y la sesión los permita; comprueba herramientas/capacidad reales. No cambies configuración ni instales un framework de agentes.
- Antes de delegar edición, acuerda responsable y lista exclusiva de archivos por agente, contratos compartidos y orden de integración. Los subagentes pueden compartir archivos: no supongas aislamiento automático.
- Si se necesitan worktrees, registra rama/ruta y propietario de cada uno, creados solo dentro del alcance autorizado; evita compartir archivos editables. Coordina también bases, servicios y puertos: un worktree no los aísla.
- Reserva archivos comunes a un único editor. Cada agente devuelve diff y evidencia; el coordinador revisa el conjunto y resuelve conflictos sin sobrescribir trabajo ajeno. No hagas merges solo por recibir un resultado de subagente.

## Operación y calidad

- D5 conserva límites por proceso y retención 180/30 por defecto, con configuración estricta y vista previa sin borrado (docs/adrs/ADR-005-operational-controls.md). No activar limpieza sobre datos reales por disponer del método; TD-OPS-001/002 siguen pendientes.
- El plan de CI está en tools/ci/checks.cjs: por defecto solo imprime; ejecutar únicamente checks enumerados. No confundir código del workflow con ejecución remota, ni unitarias/cobertura con integración o E2E. Conservar umbrales y ejecutar las pruebas aisladas requeridas antes de merge.

- La integración DB automatizada usa tools/ci/integration.cjs, solo bases nuevas del compose de pruebas. Sin argumentos muestra el plan; run verity|mba incluye migraciones guardadas y limpieza. No usarlo para datos existentes ni confundirlo con Firebase real o E2E lector.

- La preparación de login/Google/admin personal V2 se documenta en `docs/specs/v2-local-validation/firebase-local-auth.md`. `tools/firebase/local-readiness.cjs` es inerte por defecto y limita las mutaciones explícitas al staging V2; `local-admin.cjs` exige cuenta personal existente, habilitada, correo verificado e indicación explícita de David. Nunca usarla en automatizaciones para promover cuentas nuevas, marcar correo verificado o retirar su identidad personal. No inferir aceptación pública de la verificación técnica local.

- Firebase staging se valida mediante tools/firebase/validate.cjs y su guía, separado de CI. Plan/check sin conexión; run solo con configuración privada y proyecto de staging explícito. Nunca inspeccionar backend/.env.local ni registrar tokens; operar exclusivamente sobre identidades efímeras propias. Offline no acredita Firebase real.

- La cadena local real está en tools/ci/ecosystem.cjs (plan inerte; run solo staging acordado, bases nuevas e identidades efímeras propias). No ejecutar a la vez con reader/integration/root harness ni otro build frontend; comparten locks/build. IA desactivada; Firebase real no acredita RAG ni aceptación humana.
- Toda IA de pago de esta campaña y de V2.0 comparte el único máximo acumulado de 4 EUR en tools/test-budget/guard.cjs, incluyendo las reservas históricas. No reinicializar, borrar, copiar a dos destinos ni devolver reservas para repetir. Los presupuestos históricos cerrados no se reutilizan. La decisión de techo está en docs/specs/verity-ecosystem/hito5-global-ai-budget.md; TD-OPS-002 sigue abierta hasta probar traslado, empaquetado y corte efectivo de facturación. No activar IA de pago en el VPS por disponer del guard local.

## Feature administrativa V2

- Rama `feature/v2-admin-dashboard`, desde base consolidada `6487805b41094e1ccaa07a94ffcb06eef9aff056` de `v2/local-validation`. Antes de implementar, leer `docs/specs/v2-admin-dashboard/README.md`, su AGENTS, spec, permissions, contracts, plan y acceptance. La preparación A es documental; B incorpora navegación y consultas reales con D2 según su contrato/evidencia. C incorpora owner/capacidades, auditoría durable y acciones de acceso probadas. D incorpora catálogos, sincronización e historial según [el contrato D](docs/specs/v2-admin-dashboard/package-d-contract.md). Usar el catálogo efectivo en el worker, comprobar permisos por dominio y mantener bloqueada la IA en local. E incorpora [política local y mantenimiento](docs/specs/v2-admin-dashboard/package-e-results.md). Respetar el registro privado, la autenticación reciente y el límite acumulado de 4 EUR. No recrear el registro para resolver errores, reintentar trabajos inciertos ni purgar desde el panel. [F cerrado en local](docs/specs/v2-admin-dashboard/package-f-final.md). Mantener separadas la evidencia preliminar y la validación del commit final. La activación inicial de propiedad fue autorizada expresamente por David y completada el 14 de diciembre de 2026; véase el informe C. Esto no autoriza nuevas asignaciones, transferencias o retiradas. `tools/firebase/local-owner.cjs` es el único procedimiento de primer propietario preparado: staging/perfil propio, plan inerte, mutex/barrera/auditoría, sin transferencia o retirada web. No ejecutarlo por inferencia de este estado.
- Trabajar B-F en orden y por lotes revisables. Mantener autorización Firebase por petición, separación de dominios, corpus persistente, techo único de 4 EUR y retención preview. No asignar owner, delegaciones o bloquear/revocar a David por inferencia de los documentos. Al cierre revisado regresar a fase 2 local; sin despliegue.
