# Especificación del dashboard administrativo V2

Fecha: 10 de diciembre de 2026. Propuesta aprobada; alcance completo de la feature. Base `6487805b41094e1ccaa07a94ffcb06eef9aff056`. B implementa navegación y consultas según [su contrato](package-b-contract.md) y [su evidencia](package-b-results.md). C implementa la extensión de autoridad y las acciones de acceso según [su contrato](package-c-contract.md) y [evidencia](package-c-results.md). La propiedad personal se activó por operación explícita el 14 de diciembre según el informe C. El [paquete D](package-d-contract.md) implementa fuentes y MBA. El [paquete E](package-e-results.md) incorpora políticas y mantenimiento local. Quedan la verificación real TOTP y F.

## Experiencia y alcance

Crear `/admin` dentro de Verity con identidad visual común, navegación propia, retorno a Noticias e indicador LOCAL/STAGING. Conservar enlaces profundos de `/admin/ai-usage`; integrar Observer sin duplicar métricas o motores. Adaptar tarjetas, filtros/tablas a móvil, foco, teclado y tacto. Carga, vacío, error, dato antiguo, no disponible y cobertura parcial son estados diferentes.

La tabla describe la entrega completa prevista; el lote B ofrece consultas y estados explícitos de lo todavía no instrumentado.

| Sección | Entrega prevista |
| --- | --- |
| Resumen | Salud, fuentes disponibles, noticias únicas, usuarios/perfiles separados, incidencias, presupuesto IA, espacio y última copia verificada. |
| Usuarios y accesos | Listado/búsqueda paginados, identidad mínima, proveedor, verificación, estado, plan y permisos efectivos. |
| Planes y límites | Políticas FREE/PREMIUM, cuotas mensuales, concesiones temporales y versión activa. |
| Noticias y RSS | Catálogo efectivo por medio/categoría/feed, frescura, imágenes, intentos, fallos y sincronizaciones acotadas. |
| MBA | Países, medios, feeds, trabajos/perfiles con tamaño y fechas de muestra; datos insuficientes explícitos. |
| IA y Observer | Resumen, ejecuciones, versiones y comparador existentes, configuración efectiva y bloqueos. |
| Sistema y datos | Salud/colas, capacidad, copias, verificación y preview de retención con adaptador restringido. |
| Seguridad y auditoría | Cambios, denegaciones, operaciones parciales, correlación y avisos locales. |
| Configuración | Parámetros enumerados y tipados, procedencia, versión, vigencia y necesidad de reinicio. |

## Acceso y usuarios

Aplicar [permissions.md](permissions.md). Identidad/rol Firebase, plan y permiso funcional son independientes. FREE/PREMIUM y Google no conceden administración. Propietario exige admin+owner estrictos en token y registro actual, habilitado y con revocación comprobada. Admin sin delegación recibe lecturas; escrituras exigen permiso específico o propiedad según matriz. Sin segunda lista autorizante en PostgreSQL.

La evolución D2 debe cubrir rutas administrativas antiguas afectadas: esconder un control nuevo no protege una ruta antigua permisiva. Durante B se conserva la seguridad existente de lectura; no se declara implantada delegación completa hasta C/D y sus pruebas.

Usuarios: datos mínimos necesarios, sin acceso general a conversaciones, búsquedas o favoritos privados. Identidad Firebase y perfil Verity pueden no existir juntos: mostrar discrepancia sin crear perfiles al listar. Consultas Firebase paginadas/reconciliación acotada; sin barrer todas las cuentas en cada apertura.

Cambio de plan/permiso con motivo, alcance, inicio/caducidad, versión y lectura posterior. El propietario verificado puede editar su propio plan y concesiones de producto, sin cambiar autoridad ni permitir bloqueo/revocación propios desde este panel; otros propietarios siguen protegidos. Conservar consumo y gasto. Defaults mensuales actuales: FREE 500 análisis/20 mensajes; PREMIUM 5.000/200. Cuota no habilita chat sin plan/entitlement. No activar ENTERPRISE ni límites diarios por estar en constantes.

Bloquear/reactivar y revocar son acciones distintas; bloquear no borra datos. Sin eliminación de cuentas inicial. Prohibir autoelevación y pérdida de último propietario. Bootstrap de propietario requiere procedimiento privilegiado explícito posterior a implementación; el expediente no modifica a David.

## Métricas

Aplicar [contracts.md](contracts.md). Cada valor declara fuente, periodo, observación y cobertura. Desconocido es null, no cero. Sin históricos anteriores a instrumentación ni DAU/MAU derivados de updatedAt. Visitas/sesiones y actividad agregada requieren definición/instrumentación nueva: no disponibles mientras falten.

- Artículos únicos por ID/URL canónica, sin multiplicar pertenencias por categoría.
- Datos Verity/MBA separados; identidades Firebase/perfiles DB etiquetados como poblaciones diferentes.
- Ingesta: intentos/éxitos, duración, entradas válidas, nuevas, repetidas y fallidas por feed; el endpoint provisional no acredita historial.
- IA: ejecuciones, modelos, versiones, mediciones/cobertura; estimación separada de factura. Presupuesto solo del registro canónico, nunca suma de Observer.
- Salud CPU/RAM/disco exige recolector explícito. Scripts Windows/Docker no son API portable.

## Catálogo e ingesta

El catálogo efectivo combina RSS_SOURCES de versión 0 con altas y cambios persistentes. Alimenta al worker respetando identidades y pausas. La tabla Source de descubrimiento local sigue separada.

Validar destinos/redirecciones contra SSRF; no URLs, headers o comandos arbitrarios. Sincronizar feed/lote enumerado con exclusión, límites e idempotencia. Una pausa no cancela retroactivamente trabajo ya despachado. Lecturas no descargan ni analizan. Conservar IDs, cuerpos extraídos, paywall, análisis, imágenes recuperadas y favoritos durante refrescos de metadatos.

MBA conserva backend/base propios y sus casos de uso autorizados. No escribir sus tablas desde Verity. Clasificación/análisis real exigen presupuesto/perfil/guard y siguen bloqueados en offline. Éxito técnico no equivale a aceptación editorial.

## Configuración y operación

Parámetros enumerados, esquemas/rangos estrictos, defaults, entorno, versión y momento de aplicación; versión esperada contra actualizaciones perdidas. Nunca editor libre de `.env`, comandos o secretos.

Modelos/prompts: mostrar runtime, receta, versión/evaluación conocidos. Publicación/edición libre aplazada. Modificar metadatos no certifica cambio del runtime. Publicaciones futuras exigirán evaluación y compatibilidad del índice.

Techo IA de 4 EUR acumulados inalterable. Reducir límites operativos admitidos y solicitar pausa de nuevos despachos no devuelve reservas ni anula gasto ya enviado. No habilitar proveedores por disponer del panel.

Espacio: presupuesto lógico conjunto de 40 GiB; aviso al 70 %, revisión al 85 %, bloqueo al 95 % y mínimo de 5 GiB libres. No cuota física Docker. Retención de 30 días en preview conservando favoritos; sin botón vaciar. Copias: fecha/estado/verificación por restauración y alertas. Solicitud solo con acción enumerada/destino configurado y exclusión hasta terminar verificación/rotación. Sin restore sobre activo, SQL/shell o socket Docker.

## Auditoría y fallos

Autorizar antes de consultas sensibles, red o mutaciones en ambos backends/proxy. Caché por UID/ámbito e invalidación al logout/cambio/denegación; nunca permiso cacheado ante caída Firebase.

Auditoría durable de actor, objetivo, acción, motivo, campos permitidos antes/después, fechas, resultado y correlación. Sin edición/borrado UI ni promesa de inviolabilidad. Sin tokens, claves, contenidos privados completos o headers arbitrarios. Exportaciones acotadas/saneadas y protección contra fórmulas CSV.

Firebase/PostgreSQL no comparten transacción atómica. Registrar intención y resultado, serializar claims/autoridad y verificar lectura posterior. Fallo incierto queda parcial/reconciliable, no éxito total. Sin auditoría previa o coordinador disponible, rechazar mutación sensible.

## Fuera de alcance

Despliegue/VPS/V1/main, nueva facturación/Analytics, eliminación de cuentas, lectura general privada, secretos, SQL/shell, borrado masivo/purga, restore activo, ampliar dinero, publicación libre prompts/modelos y frameworks de agentes. [acceptance.md](acceptance.md) fija evidencia; [plan.md](plan.md), secuencia.
