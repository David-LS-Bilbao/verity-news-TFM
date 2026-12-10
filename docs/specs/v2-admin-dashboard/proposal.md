# Verity News V2: propuesta de dashboard administrativo

> Propuesta aprobada por David el 10 de diciembre de 2026. El texto siguiente conserva el diagnóstico previo a la consolidación. La base, la rama ya creada y el estado de preparación vigentes están en [README.md](README.md) y [preparation.md](preparation.md); las funciones siguen sin implementar.

## Propuesta de administración integral

10 de diciembre de 2026. Propuesta 1.0 para revisión de David. Alcance exclusivo local; sin cambios de aplicación, cuentas, bases o ramas.

### Recomendación

Crear un área Administración dentro de Verity que reúna la gestión del producto y de sus tres componentes: Verity News, Media Bias Atlas (MBA) y AI Observer. AI Observer debe conservarse como la sección especializada en IA, integrada en ese centro de administración.

El trabajo tiene prioridad ahora: permite observar y controlar las pruebas con noticias y usuarios reales. Debe completarse como una feature independiente y después regresar al itinerario de validación local, que continúa en fase 2.

> Resultado esperado: conocer qué está ocurriendo, gestionar accesos y límites, detectar incidencias y ejecutar únicamente operaciones autorizadas y auditadas, sin comprometer el corpus actual ni el presupuesto.

### La primera entrega que recomiendo

- Inicio /admin con resumen real, alertas, fecha de actualización y enlaces de diagnóstico.
- Usuarios, acceso efectivo, planes y cuotas; operaciones pequeñas, verificadas y con historial.
- Noticias, fuentes RSS e ingestas; administración de MBA y acceso al Observer existente.
- Salud, capacidad, copias, preview de retención y auditoría de cambios.
- Configuración limitada a parámetros tipados y versionados. Las operaciones de mayor riesgo tendrán un procedimiento específico.

### Punto de partida observado

Rama local v2/local-validation; HEAD 71d41aa3361b68df1e4c5df48fb72b3ec50d4a35 más cambios sin commit. Antes de este informe había 108 archivos modificados o nuevos. Firebase y persistencia fueron verificados en la tarea anterior; este informe examina su código y documentación, sin repetir aquellas pruebas.

Esta propuesta no cierra la fase 2, no autoriza despliegue y no altera V1, main, el VPS o el techo único de 4 EUR.

## Qué existe y qué falta

Hay una base reutilizable avanzada. La carencia es un centro administrativo común y varios contratos de gestión; mostrar botones encima de las rutas actuales no bastaría.

| Área | Base observada | Trabajo necesario |
| --- | --- | --- |
| Entrada administrativa | Observer en /admin/ai-usage y sincronización en Perfil. | Crear /admin y navegación administrativa coherente. |
| Identidad y seguridad | Firebase real, admin en token y registro actual; revocación comprobada. | Permisos por operación, protección del propietario y control reforzado de cambios sensibles. |
| Usuarios y acceso | Perfil propio, plan FREE/PREMIUM y permiso deepAnalysis. | Listado y detalle admin, bloqueo, revocación y cambios auditados de plan/permisos. |
| Cuotas | Límites mensuales aplicados por el backend. | Políticas editables con versión y evidencia de que se aplican realmente. |
| RSS Verity | Catálogo principal en código y sincronización admin limitada. | Estado e historial por feed; catálogo gestionable conectado al worker real. |
| MBA | Lecturas públicas y siete operaciones de escritura con autorización. | Interfaz de gestión, seguimiento de trabajos y cobertura de muestras. |
| IA / Observer | Resumen, ejecuciones, prompts, comparador y costes estimados. | Integrar la interfaz y añadir contexto de presupuesto y configuración efectiva. |
| Operación local | Salud, volúmenes, copias verificadas y control de espacio. | Adaptador de estado seguro; estos scripts no son una API web portable. |
| Auditoría | Logs de accesos y operaciones. | Historial durable y consultable de cambios, motivos y resultados. |

### Tres precisiones importantes

- GET /api/ingest/status devuelve actualmente una respuesta provisional; no acredita el último éxito ni el estado de todos los feeds.
- La tabla Source de Verity se usa para descubrimiento local. Editarla no modifica por sí solo el catálogo principal RSS_SOURCES.
- User.updatedAt se actualiza al sincronizar el perfil durante autenticación: no es una medición fiable de visitas ni de usuarios activos diarios.

## Contenido y navegación propuestos

El enlace Administración abrirá /admin. Dentro habrá un menú propio, un retorno claro a Noticias y un indicador permanente de entorno: LOCAL / STAGING. El Observer mantendrá enlaces compatibles con su ruta actual.

| Sección | Contenido principal |
| --- | --- |
| 1. Resumen | Estado Verity/MBA/Firebase, artículos, usuarios, últimas ingestas, incidencias, presupuesto IA, espacio y última copia verificada. |
| 2. Usuarios y accesos | Búsqueda y paginación; proveedor, verificación, estado, plan, permisos efectivos, consumo propio resumido e historial de cambios. |
| 3. Planes y límites | Políticas FREE/PREMIUM, cuotas mensuales, permisos funcionales, concesiones temporales, motivo, vigencia y versión activa. |
| 4. Noticias y RSS | Inventario por medio/categoría/feed; frescura, imágenes, duplicados, fallos y sincronizaciones acotadas con resultados. |
| 5. Media Bias Atlas | Países, medios, feeds, sincronizaciones, clasificación, análisis, muestra/fechas y perfiles con datos insuficientes. |
| 6. IA y AI Observer | Reutilizar resumen, ejecuciones, versiones y comparador. Mostrar modelos efectivos, cobertura de medición, límites y estado habilitado/bloqueado. |
| 7. Sistema y datos | Salud, colas, tamaño de ambas bases, margen de disco, copias verificadas, restauraciones ensayadas y preview de retención. |
| 8. Seguridad y auditoría | Cambios de acceso/configuración, revocaciones, operaciones rechazadas, fallos, correlación y avisos pendientes de atender. |
| 9. Configuración | Parámetros admitidos, valor efectivo, procedencia, versión, autor, fecha y si requiere reinicio. Estado de proveedores sin mostrar claves. |

### Forma de uso

- Portada breve con enlaces al detalle; filtros de periodo, componente, fuente y estado donde proceda.
- Estados de carga, vacío, error, dato antiguo y cobertura parcial. Un fallo de MBA no debe ocultar todo Verity.
- Acciones con resultado verificable. Los trabajos largos muestran identificador, progreso disponible y resultado final; nunca éxito anticipado.
- Diseño móvil: tarjetas legibles, filtros plegables y tablas adaptadas. Evitar depender de hover o de desplazamientos interminables.

## Niveles de acceso y gestión de usuarios

Hay que mantener tres conceptos independientes: identidad/rol administrativo en Firebase, plan de producto en Verity y permisos funcionales. FREE/PREMIUM no son roles administrativos. Google identifica; no concede privilegios.

| Nivel propuesto | Alcance |
| --- | --- |
| Invitado | Consulta pública de noticias y medios; sin cuenta Firebase anónima creada por este modo. |
| Usuario FREE / PREMIUM | Datos propios y funciones según plan, permisos y cuota. Ningún acceso administrativo. |
| Administrador operativo | Lecturas administrativas y operaciones concretas delegadas, con motivo y auditoría; sin elevar su propio rol. |
| Propietario | Autoridad adicional para delegar/retirar administración y modificar políticas sensibles. Primera titularidad: la cuenta de David ya autorizada. |

Propietario y administrador operativo son una propuesta nueva, no roles existentes ya implantados. Requieren una decisión de permisos documentada que amplíe D2 manteniendo admin verificado en ambos servidores. Recomiendo un permiso adicional de propietario validado en servidor; no una lista de correos escrita en el frontend.

### Acciones que debería ofrecer Usuarios

- Consultar perfil mínimo, proveedor, correo verificado, estado Firebase y acceso efectivo con explicación del motivo.
- Cambiar plan o concesión funcional con motivo, fecha de inicio/caducidad y confirmación de lectura posterior.
- Bloquear/reactivar acceso y revocar sesiones como operaciones separadas y auditadas. Bloquear no borra el contenido del usuario.
- Delegar o retirar administración solo mediante el flujo del propietario, con reautenticación reciente y protección del último propietario.
- No conceder PREMIUM automáticamente al administrador ni borrar contadores para simular una ampliación de cuota.

### Límites iniciales que deben conservarse

| Plan | Análisis / mes | Mensajes / mes |
| --- | --- | --- |
| FREE | 500 | 20 |
| PREMIUM | 5.000 | 200 |

Una cuota de mensajes no concede acceso al chat: sigue siendo necesario el plan o permiso funcional que lo habilite. Las constantes diarias y ENTERPRISE no deben anunciarse como controles efectivos o planes disponibles sin implementación y validación específicas.

La configuración mostrará el acceso efectivo: por ejemplo, chat permitido por plan pero temporalmente bloqueado por presupuesto global. No bastará con mostrar un interruptor aislado.

## Métricas fiables y su procedencia

Cada métrica debe declarar fuente, periodo, actualización, cobertura y unidad. Un dato no disponible se muestra como desconocido; no como cero. No se suman recuentos incompatibles entre Verity y MBA.

| Métrica | Definición / fuente y trabajo |
| --- | --- |
| Usuarios | Identidades Firebase y perfiles PostgreSQL son poblaciones distintas. Mostrar ambos y sus diferencias; consultas paginadas y reconciliación acotada. |
| Actividad de usuarios | DAU/MAU, visitas, retención y sesiones requieren definición e instrumentación nueva. No derivarlos de updatedAt ni de número de perfiles. |
| Noticias | Contar artículos únicos por ID/URL canónica en Verity. Las pertenencias múltiples a categorías no son noticias adicionales. |
| RSS | Último intento, éxito, duración, entradas válidas, nuevas, repetidas y fallidas por feed. Necesita registro durable donde hoy falte. |
| Calidad lectora | Cobertura de imagen, fecha, fuente y enlace; antigüedad por categoría. Denominador y muestra explícitos; falta de imagen no equivale por sí sola a fallo. |
| MBA | Medios/feeds y artículos de su propia base; perfiles calculados, tamaño y fechas de muestra, clasificación pendiente y datos insuficientes. |
| IA / Observer | Ejecuciones, modelo, versión, tokens conocidos, latencia y errores. Conservar cobertura de medición; coste estimado separado de factura. |
| Presupuesto IA | Techo único de 4 EUR, reservas prudentes y saldo autorizado del registro canónico. No reconstruirlo sumando costes estimados de Observer. |
| Sistema y copias | Estado de servicios, colas y mediciones disponibles. CPU/RAM/disco del host requieren recolector explícito, no suposiciones del navegador. |
| Espacio y retención | Presupuesto lógico conjunto 40 GiB; aviso 28, revisión 34 y corte 38 GiB, además del margen libre de 5 GiB. Retención actual: preview. |

### Históricos y actualización

Registrar cuándo comenzó cada serie. Si solo existe el estado actual no se puede dibujar una evolución anterior. Recomiendo refresco moderado con fecha visible y consultas agregadas/paginadas; las consultas de métricas no deben activar RSS, modelos o mantenimientos.

Las alertas iniciales vivirán en el panel. El envío por correo u otro canal necesitará configuración y prueba propias; no se presupone que una alerta visible ya se haya entregado fuera de la aplicación.

## Configuración y operaciones seguras

### Catálogo, noticias y MBA

Gestionar altas/correcciones de medios y feeds, categorías, activación y pausas, siempre con validación de URL y protección frente a destinos internos. Un único catálogo efectivo debe alimentar al worker: no mantener un editor que cambie una tabla mientras la ingesta sigue leyendo otra lista estática.

Sincronizar un feed o un lote acotado conserva exclusión, límites e idempotencia. Una pausa no cancela mágicamente un trabajo en curso: el panel debe describir su estado real. Las noticias mantienen IDs, pertenencias, análisis y favoritos. La retirada editorial debe diseñarse con motivo e historial; la primera entrega no tendrá borrado masivo.

### Planes y parámetros

Guardar ajustes en un repositorio de configuración tipada y versionada, con comparación de versión para evitar sobrescrituras simultáneas. Definir valor por defecto, rango, entorno y momento de aplicación. Empezar por límites existentes, permisos y parámetros de tareas; evitar un editor libre de variables de entorno.

### Modelos y prompts

Primera entrega: ver configuración efectiva, receta, versión, estado y última evaluación disponible. Publicar prompts o cambiar modelos requiere pruebas, registro de versión, tarifa verificada y compatibilidad del índice. Un cambio en una tabla de metadatos no acredita que el runtime lo aplique. La edición y publicación libres quedan para un incremento posterior.

### IA y dinero

El panel puede mostrar y reducir límites operativos admitidos, y solicitar una pausa controlada de IA. No puede ampliar el techo acumulado de 4 EUR, borrar reservas ni conceder llamadas sin el guard existente. Una pausa debe impedir nuevos despachos y explicar los que ya estén en vuelo; no revierte gasto ya realizado.

### Copias, espacio y retención

Mostrar estado, caducidad de copias, verificación y preview actual. Solicitar una copia solo mediante un adaptador local con acciones enumeradas y destino configurado. Restaurar sobre la base activa, ejecutar SQL/shell, montar el socket Docker o lanzar comandos arbitrarios no formará parte de la interfaz. Retención continúa en preview: esta feature no autoriza borrar noticias actuales.

> El navegador no recibe contraseñas, tokens de servicio, ADMIN_API_SECRET, CRON_SECRET, claves de proveedores o rutas editables de archivos. La configuración privada permanece fuera del panel.

## Arquitectura, seguridad y auditoría

Mantener una experiencia web común y tres responsabilidades separadas: interfaz Next, casos de uso administrativos en Verity y MBA, y un adaptador de operación local restringido. No fusionar bases ni escribir directamente en las tablas del otro dominio.

| Responsable | Contrato propuesto |
| --- | --- |
| Next /admin | Navegación, formularios y agregación por proxy con Bearer. Reutiliza componentes Observer; no guarda secretos en el cliente. |
| Backend Verity | Usuarios de producto, políticas, catálogo Verity, resúmenes propios y auditoría de sus cambios. Firebase Admin solo en servidor. |
| Backend MBA | Medios, feeds, análisis/perfiles y auditoría de su dominio. Cada API vuelve a comprobar permiso. |
| Operación local | Publica estados saneados y acepta solo acciones enumeradas, si se habilitan. Sin endpoint genérico de ejecución. No expone el portal de cuentas de prueba. |
| Firebase | Autoridad de identidad y claims actuales. La auditoría registra cambios de rol; no se crea una segunda lista de administradores autorizante en PostgreSQL. |

### Reglas de cada petición y operación

- Denegar por defecto. Verificar token, revocación, cuenta y permiso específico en servidor, tanto por proxy como en acceso directo a cada backend.
- Reautenticación reciente para cambios de privilegio, bloqueos y políticas sensibles. Definir MFA antes de habilitar una delegación administrativa amplia; no presuponer que entrar con Google acredita MFA.
- Impedir autoelevación y la pérdida del último propietario. Serializar cambios de claims y operaciones críticas; Firebase y PostgreSQL no comparten una transacción atómica.
- Usar identificador de operación, intención y resultado durable, verificación posterior e idempotencia. Un cambio parcial se muestra como pendiente de reconciliar, no como éxito total.
- Registrar actor, objetivo, acción, motivo, antes/después permitido, fecha, resultado y correlación; no registrar claves ni texto privado completo.
- No permitir editar/borrar la auditoría desde el panel. No describirla como inviolable: requiere permisos de almacenamiento y retención propios.
- Paginación, límites por consulta y caché separada por identidad. Exportaciones acotadas y saneadas, con protección frente a fórmulas CSV.

Los controles administrativos no dan acceso general a conversaciones, búsquedas o favoritos privados de otras personas. Soporte y eliminación de cuentas requieren un caso de uso y una política de datos explícitos, fuera de la primera entrega.

## Paquetes de ejecución y validación

| Paquete | Resultado y puerta de salida |
| --- | --- |
| A. Base y especificación | Revisar/consolidar avances previos; crear rama. Acordar permisos, propietario, métricas y alcance. README, spec, plan, contratos y aceptación propios. |
| B. Lecturas y navegación | /admin, resumen y secciones; Observer reutilizado; consultas autorizadas, paginadas y estados desconocidos/parciales correctos. |
| C. Auditoría y acceso | Bitácora durable antes de exponer escrituras; listado/detalle usuarios, plan/permisos, bloqueo y revocación con pruebas negativas. |
| D. Fuentes y MBA | Catálogo efectivo, historial de ingesta y gestión de medios/feeds; operaciones existentes conectadas con límites y resultados. |
| E. Políticas y operación | Ajustes admitidos y versionados; presupuesto inalterable, estado de copias/capacidad y preview. Acciones locales solo mediante adaptador seguro. |
| F. Cierre y reintegración | Regresión, concurrencia, seguridad, móvil y UAT de David. Informe, SHA y deuda actualizados; reintegración revisada a v2/local-validation. |

### Pruebas que deben acreditar el cierre

- Invitado, FREE y PREMIUM denegados en UI, proxy y cada API admin. Administrador/propietario solo acceden a sus funciones; sin autoelevación.
- Token vencido, rol retirado, sesión revocada, cuenta bloqueada y Firebase caído: ningún permiso queda abierto por una caché anterior.
- Cambios de plan, permisos y cuotas se reflejan en la siguiente decisión de backend y dejan historial; no borran consumo ni amplían dinero disponible.
- Dos operadores simultáneos, doble clic, reintento y cambio de claims parcial no duplican acciones ni pierden el último propietario.
- Ingesta y métricas cuentan URLs únicas, toleran feeds caídos y conservan datos previos. Una lectura de panel no genera IA o ingesta.
- Base persistente y favoritos intactos; copias fuera del repositorio; datos de ensayo destructivo en bases desechables.
- Error de una fuente deja cobertura parcial explícita; secretos y datos privados no aparecen en respuestas, cachés, logs o exportaciones.
- Recorrido de David en escritorio y móvil; Chromium, Firefox y WebKit si disponibles, distinguiendo emulación de dispositivo real.
- CI/gates aplicables al SHA final, sin incidencias P0/P1. Las pruebas propuestas aquí todavía no se han ejecutado para la nueva feature.

## Rama y regreso al itinerario V2

### Rama recomendada

> feature/v2-admin-dashboard, nacida de v2/local-validation una vez consolidados y revisados los avances locales actuales. No partir de main ni del HEAD antiguo sin esos avances.

Los 108 archivos locales observados incluyen RSS, categorías, imágenes, persistencia y Firebase. Cambiar solo el nombre de rama no los convertiría en una base versionada y revisable. No deben mezclarse sin revisión con la futura implementación administrativa.

- 1. Validar este informe y delimitar la feature. El presente documento se conserva como propuesta, sin modificar el itinerario aprobado.
- 2. Revisar el trabajo previo, separar cualquier cambio ajeno y consolidar commits por bloques coherentes, con las comprobaciones pertinentes. No usar git add indiscriminado ni incluir credenciales/dumps.
- 3. Registrar el SHA base resultante y crear feature/v2-admin-dashboard. Publicar solo tras revisar contenido y dentro de la autorización que se acuerde.
- 4. Añadir expediente propio: README.md, spec.md, plan.md, acceptance.md, contratos y resultados. Mantener AGENTS raíz y añadir instrucciones específicas por directorio cuando aporten reglas nuevas.
- 5. Trabajar por paquetes A-F con revisión y pruebas. Si se usa worktree, ubicarlo bajo C:/Users/David/.codex/worktrees y aislar también puertos/bases; un worktree no los aísla por sí solo.
- 6. Al cerrar, revisar diff, ejecutar gates, integrar de forma revisable y retirar recursos de prueba propios. No borrar la rama antes de comprobar integración y conservación del trabajo.

### Cómo se retoma el plan

Registrar esta feature como trabajo transversal intermedio ADM, sin renumerar las fases 0-10. Tras su cierre se retoman los pendientes de fase 2: cobertura/frescura RSS, imágenes y defectos de datos. Después: fase 3 MBA; fase 4 uso por roles; fase 5 modelos/prompts; fase 6 RAG; fase 7 Observer; fase 8 seguridad/concurrencia/recuperación; fase 9 dispositivos; fase 10 candidata local.

Lo ya demostrado se referencia; no se repite por rutina. Los cambios administrativos sí obligan a repetir permisos, cuotas, caché y las pruebas afectadas. Tener un dashboard no cierra por sí solo las pruebas editoriales, el presupuesto, la seguridad integral o la aceptación final.

El despliegue sigue fuera del itinerario actual. Su plan se preparará después de aceptar la candidata local con datos reales.

## Decisiones para revisar y trazabilidad

| Decisión | Recomendación de este informe |
| --- | --- |
| Alcance inicial | Las nueve secciones propuestas, entregadas por paquetes. Lecturas completas primero y escrituras acotadas después. |
| Autoridad de acceso | Propietario y administración operativa; David como primer propietario solo tras definir y aprobar la extensión de D2. Sin cambios de rol en este informe. |
| Planes | Mantener FREE/PREMIUM y cuotas mensuales actuales como defaults. Edición posterior tipada, versionada y auditada; sin ENTERPRISE ni límites diarios nuevos implícitos. |
| IA y datos | Modelos/prompts consultables; publicación libre aplazada. Techo único de 4 EUR conservado y retención solo preview. |
| Operaciones críticas | Sin SQL/shell, edición de secretos, borrado masivo, restauración sobre activo ni eliminación de cuentas en la primera entrega. |
| Rama | feature/v2-admin-dashboard después de consolidar la base local. Este turno deja únicamente el informe para revisión. |

### Fuentes del proyecto consultadas

- AGENTS.md y docs/specs/v2-local-validation/{README,plan,acceptance,test-protocol,local-persistence,firebase-local-auth}.md.
- frontend/app/admin/ai-usage/page.tsx, components/ai-usage/ai-usage-management-page.tsx y lib/server/ai-usage-admin.ts.
- backend/src/infrastructure/http/{middleware/admin-auth.middleware.ts,routes/user.routes.ts,routes/ingest.routes.ts,controllers/ingest.controller.ts}; schema.prisma, constants.ts y quota.service.ts.
- media-bias-atlas/backend/src/infrastructure/http/routes.ts; tools/local/; scripts/firebase-admin-role.cjs.

### Fuentes oficiales de apoyo

Firebase: claims solo desde servidor privilegiado y uso de roles existentes. https://firebase.google.com/docs/auth/admin/custom-claims

OWASP Authorization Cheat Sheet: denegar por defecto y comprobar permisos en cada petición. https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html

OWASP Authentication Cheat Sheet: reautenticación y controles reforzados en acciones sensibles. https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html

Git Worktree: separación de árboles de trabajo y alcance de esa separación. https://git-scm.com/docs/git-worktree

Método y límites: auditoría de solo lectura y revisión de documentación. No se consultaron secretos ni datos personales de usuarios, no se ejecutaron tests de la nueva feature, no se modificaron servicios y no hubo llamadas a IA. La información de Git es local; no es una auditoría actualizada de ramas remotas de GitHub.
