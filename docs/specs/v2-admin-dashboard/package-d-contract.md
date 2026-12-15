# Paquete D · Fuentes y Media Bias Atlas

15 de diciembre de 2026 · Rama `feature/v2-admin-dashboard` · Base `add1f13`. Véanse los [resultados](package-d-results.md), los [permisos](permissions.md) y el [perfil persistente](../v2-local-validation/local-persistence.md).

## Uso en local

1. En [Noticias y RSS](http://127.0.0.1:3164/admin/sources), busca por nombre o URL y filtra por categoría. Nacional conserva la clave interna `espana`. El resumen distingue las direcciones activas de las referencias por categoría. Tener URL de imagen no garantiza que el medio la sirva.
2. En [Media Bias Atlas](http://127.0.0.1:3164/admin/mba), consulta el catálogo propio. En **Medios** se puede crear un medio de un país existente o corregir su ficha. En **Fuentes RSS** se añade el RSS al medio. No se puede reasignar una fuente a otro medio, pues alteraría la atribución de los análisis históricos.
3. **Añadir fuente** y **Editar fuente** permiten indicar una dirección pública, categoría y estado. Desmarcar **Fuente activa** pausa los despachos futuros. No cancela los iniciados ni retira noticias. Una referencia de Verity puede compartir URL con otra categoría.
4. Escribe un motivo de 10 a 500 caracteres sin secretos ni datos privados. Pulsa **Revisar cambios** y después **Confirmar y guardar cambios**. Para una fuente activa, **Sincronizar** requiere **Revisar sincronización** y **Confirmar sincronización**. La acción manual es individual. Los lotes permanecen bajo el programador de Verity.
5. En **Historial de ingesta** se muestran fecha de inicio y fin, duración, entradas y estado. **Auditoría** conserva el operador, destino, motivo y referencia. **Actualizar datos** vuelve a leer los resultados sin lanzar una ingesta. Los horarios de la interfaz corresponden a Madrid.
6. Si la pantalla informa de un conflicto, vuelve a consultar el catálogo antes de editar. Ante un resultado incierto, consulta primero la auditoría. Un reintento idéntico desde la misma propuesta conserva la clave. Tras recargar la página se pierde la memoria del intento. No fuerces otra sincronización si la anterior sigue pendiente.

## Buscar un RSS por nombre

La versión anterior de Verity llamaba a Gemini al escribir un nombre, comprobaba que la respuesta tuviera formato de URL y la añadía al navegador. Con IA desactivada esa llamada generaba un error 500 incluso para medios conocidos. El filtro original de MBA solo consultaba los medios registrados.

- **Inicio → Fuentes RSS**. Con sesión iniciada, escribe el nombre o dominio y pulsa **Buscar** o Intro. Se ofrecen direcciones por sección. Elige una para añadirla o reactivarla en este navegador. Una URL activa se indica como tal. Estas preferencias no cambian la ingesta común.
- **Administración → MBA → Medios o Fuentes RSS**. Al escribir se filtra la lista local. **Buscar RSS** o Intro consulta el directorio completo. Para un medio nuevo, usa **Crear medio**, verifica país, nombre y web, indica el motivo y confirma. Vuelve al resultado elegido y pulsa **Usar este RSS**. Revisa medio, categoría y URL antes de confirmar la fuente por separado. También se puede elegir un medio existente manualmente. Esta consulta está disponible igualmente en la administración de fuentes de Verity.
- **Explorador de medios**. Al iniciar sesión se puede buscar un RSS sin seleccionar país. Los resultados del directorio son independientes de los perfiles registrados. La visita de invitados conserva la consulta pública por país y el acceso a la ficha de cada medio.

El buscador por nombre usa POST /api/sources/discover con autenticación y catalogOnly=true. Comprueba el catálogo efectivo de Verity y un directorio estático de 185 referencias públicas, con solapamientos, recopiladas de las preferencias iniciales del lateral y de las listas editoriales de MBA de cinco países. No lee la base de MBA desde Verity. Busca sin distinguir tildes, espacios o mayúsculas, prioriza el nombre exacto, evita duplicados por URL y devuelve hasta 20 resultados. Las URL originales sustituidas y las pausadas no se recuperan desde las listas estáticas. En local, /discover-local usa las regiones conocidas cuando la IA está apagada.

No se contacta con el medio ni con Gemini al buscar por nombre desde estas pantallas. La presencia en el directorio no garantiza disponibilidad ni calidad de los artículos. Ante una búsqueda sin coincidencias se muestra un aviso y se puede introducir una dirección pública manualmente en administración. El alta, la sincronización y la revisión editorial son pasos independientes. No se envían nombres a buscadores externos. El descubrimiento asistido para medios sin coincidencias queda registrado como [TD-RSS-003](../verity-ecosystem/technical-debt.md#td-rss-003--descubrimiento-asistido-de-medios-fuera-de-catálogo) para la activación de la IA.

Para regenerar los datos públicos tras actualizar las listas, ejecutar desde la raíz **node tools/admin/build-rss-directory.cjs** y comprobar **node tools/admin/build-rss-directory.cjs --check**. El proceso no ejecuta semillas ni escribe en PostgreSQL.

## Contrato en vigor

Next expone GET y POST en `/api/internal/admin/feed-management/verity` y `/api/internal/admin/feed-management/mba`. Cada uno se dirige exclusivamente a `/api/admin/feed-management` del servidor elegido por configuración. Sin filtros de URL, redirecciones ni caché compartida. D2 en proxy y autoridad Firebase actual en el servidor destinatario. Origen de navegador contrastado con el host real. El proxy acepta hasta 16 KiB de entrada, reconstruye respuestas permitidas hasta 4 MiB y no reenvía secretos ni mensajes internos.

| Acción | Permiso | Campos además de action, id, expectedVersion y reason |
| --- | --- | --- |
| GET | Administración vigente | Sin cuerpo. |
| feed en Verity | sources.write | name, url, category enumerada, active. |
| outlet en MBA | mba.write | countryId, name, websiteUrl opcional como null. |
| feed en MBA | mba.write | outletId, url, category nullable, active. |
| sync | sources.sync | Solo el identificador de una fuente activa y su versión, sin URL aportada por el cliente. |

POST exige `Idempotency-Key` UUID. Alta con id y expectedVersion nulos. Modificación con ID y versión recibidos del servidor. El UID se obtiene de la identidad verificada. Un mismo actor y clave con otros datos produce 409. Dos ediciones concurrentes no se pisan. Una respuesta 200 puede contener FAILED o PARTIAL. Leer siempre el estado de la operación. PENDING devuelve 202. Sin reintento automático, reclasificación, generación de texto ni gasto IA.

GET devuelve un sobre `verity-admin/v1` con instante UTC, cobertura y datos de un solo dominio. Ambos devuelven feeds, history y audit. Verity incluye categories. MBA añade countries y outlets con tamaño de la cohorte D4 de artículos políticos analizados con etiqueta y sus fechas de publicación. Menos de cinco es insuficiente. No se atribuye actualidad editorial a la muestra ni se mezclan las métricas de los dos PostgreSQL.

Las antiguas escrituras de Verity bajo `/api/ingest/{trigger,news,all}` y su estado provisional, y las altas/sync de MBA bajo `/api/outlets`, `/api/outlets/:outletId/feeds` y `/api/feeds/:feedId/sync` devuelven 410 tras las guardas. Las cuatro operaciones IA MBA exigen capacidad específica y quedan bloqueadas en el perfil offline. El refresco lector por categoría conserva su vía independiente, sin conceder facultades de administración. La vista antigua GET de fuentes de B expone las referencias activas y no incluye historial.

## Persistencia y límites

- Verity combina la lista base inmutable de versión 0 con `rss_feed_overrides`. Las correcciones mantienen el ID original. La lectura no inicializa filas. Máximo 200 referencias y 16 por categoría. Cada ronda de la sesión local recorre las categorías en grupos de tres. Se inspeccionan como máximo 500 entradas por RSS, con filtro de categoría y fecha. El perfil local selecciona hasta 50 por categoría o sincronización individual. Válidas cuenta las elegibles antes de la selección. Nuevas y repetidas cuentan solo las aplicadas. Se conserva el ID por URL y se añaden pertenencias sin sobrescribir cuerpo, análisis, favoritos, imagen ya recuperada ni paywall.
- `rss_feed_operations` registra acciones y `rss_feed_attempts` intentos por fuente, versión, lote y operación cuando es manual. Restricciones de exclusión por referencia. Se muestran los 100 intentos recientes. Una descarga fallida conserva contadores desconocidos como null. El nombre y URL de las tarjetas proceden del catálogo actual.
- MBA mantiene países, medios, feeds y artículos en su propia base. El límite de lectura es de 250 países, 500 medios y 1.000 feeds. Se procesan hasta 100 entradas por sincronización, con inserción única por URL. Se conservan las clasificaciones y análisis anteriores. `mba_feed_operations` conserva la intención, resultado y contadores. Solo una operación en curso. Se muestran las 50 sincronizaciones recientes. Ambos paneles muestran hasta 50 operaciones administrativas y paginan los datos recibidos en grupos de 12.
- Ambos servidores aplican límites de escritura por operador y proceso, 10 por minuto de forma predeterminada. Se comprueba identidad y permiso antes de consultar un objetivo. La bitácora guarda las versiones anteriores y posteriores permitidas. Las modificaciones puramente transaccionales se confirman junto con su auditoría. Los despachos con red registran intención antes de salir. Un intento reclamado que queda pendiente tras una interrupción exige reconciliación supervisada. No borrar la fila ni asumir que el despacho no produjo efectos.
- El lector compartido valida HTTP(S), puertos estándar, credenciales, parámetros sensibles conocidos, DNS completo y cada redirección. Fija las direcciones verificadas al socket. Límite acumulado de 10 segundos, 3 redirecciones y 2 MiB sin compresión. Rechaza destinos internos, degradación HTTPS a HTTP y DTD. El servidor local conserva la política de red restrictiva. Verity usa el worker sin IA y MBA usa un proceso de descarga aislado sin claves ni acceso a las bases. El escritor local coordina las descargas con las copias y el control de espacio.
- No hay purga, transferencia entre catálogos, sincronización masiva manual, publicación de modelos, cargos nuevos ni despliegue. Los ensayos de calidad editorial, clasificación IA y seguridad ampliada pertenecen al itinerario posterior.
