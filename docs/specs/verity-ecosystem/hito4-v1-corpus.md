# Hito 4: copia histórica V1 para pruebas

Fecha: 15 de noviembre de 2026. Extracción autorizada por David del contenedor local V1 ya arrancado. Sin cambios de aplicación, importación UAT, despliegue o llamadas IA.

## Origen y método

Origen verificado: Docker Desktop local, contenedor `verity-news-postgres`, imagen `pgvector/pgvector:pg16`, volumen `verity-news_postgres_data`, base `verity_news`, PostgreSQL16.12. La extracción usa una transacción REPEATABLE READ READ ONLY con timeout30s; no ejecuta migraciones, seeds ni escrituras en V1. La autenticación local utiliza variables existentes dentro del contenedor, sin leer ni mostrar valores de claves en el chat.

Herramienta: `tools/v1-reuse/snapshot.cjs`, plan inerte por defecto; run explícito y sin sobrescritura de una copia existente. Exige contenedor/volumen exactos y destino ignorado por Git.

## Inventario observado

- 4646 noticias;1835 con texto de al menos800 caracteres;64 con análisis almacenado.
- 10 fuentes y8 categorías de catálogo;41 valores de fuente distintos en las noticias según el inventario previo.
- Fechas de publicación entre2017-12-19 y2026-03-24. Es material histórico, no noticias actuales de noviembre.
- Acceso registrado:4PUBLIC,1PAYWALLED/bloqueada y4641UNKNOWN. Estas etiquetas históricas no verifican disponibilidad actual en los medios.
- El esquema efectivo de esta base ya incluye tablas de observabilidad, aunque la copia de código V1 revisada no las describe todas. El futuro ensayo de migración debe usar el esquema efectivo y no asumir igualdad con los archivos antiguos.

## Copia terminada

Destino local privado, excluido de Git:
`tmp/v1-reuse/v1-news-snapshot-20261115-v1/`

Archivos: snapshot.json (datos), summary.json (procedencia/cantidades/checksum) y audit.json (comprobaciones offline). El snapshot pesa5835753 bytes y su SHA256 es:
`710d2f84f76a0e27c8580beaac803fe21caa3ae8968941b7977f8fb4b9ce2b7e`.

Se copiaron metadatos de4646 noticias,176 cuerpos de muestra,64 análisis históricos saneados,10 fuentes y8 categorías. La selección une hasta8 cuerpos largos recientes por categoría con los análisis existentes y las noticias etiquetadasPUBLIC, bajo techo180. Hay21 fuentes en la muestra,131 textos de800 caracteres o más y45 más cortos procedentes de los casos históricos analizados. No se eliminan esos casos cortos ni se presentan como cuerpos íntegros: son útiles para estudiar la calidad de entrada y las abstenciones.

Se excluyeron usuarios, favoritos, búsquedas, chats, mensajes, razonamiento interno y vectores legacy. Los análisis se guardan como historicalAnalysis y versión unknown-v1, separados de cualquier generación V2. No se copiaron valores de credenciales. Se excluyó el cuerpo de la noticia bloqueada; sus metadatos permanecen disponibles para comprobar restricciones. Los172 casosUNKNOWN se mantienen como acceso actual no verificado.

Esta selección no es un backup completo de V1, un corpus con etiquetas humanas ni una validación independiente de calidad. Tampoco acredita permisos actuales de reproducción o integridad de cada texto. No se ha cargado en el índice paralelo ni en la sesión manual V2.

## Claves y configuración

El backend/.env ya copiado por David está ignorado por Git y contiene los nombres GEMINI_API_KEY, JINA_API_KEY y una variable NewsAPI. No fue necesario duplicarlo, sobrescribirlo ni validar las claves con llamadas reales. En futuros ensayos se cargará únicamente la clave del proveedor necesario, con el guard de presupuesto; no se importarán DATABASE_URL, Redis, Firebase original, puertos o jobs desde ese archivo completo. Firebase sigue usando staging.

El nombre NewsAPI debe contrastarse con el adaptador antes de habilitarlo: en el material V1 aparecen NEWS_API_KEY y NEWSAPI_KEY. Nunca trasladar NEXT_PUBLIC_CRON_SECRET como un secreto operativo al navegador.

## Validación y estado

Seis pruebas offline nuevas superadas: plan inerte, identidad del contenedor, enlaces que contienen credenciales, saneado recursivo, procedencia histórica y rechazo de acceso bloqueado/inventario incompleto/base no read-only. Checksum verificado tras guardar. Auditoría local confirma cero cuerpos de acceso restringido en la muestra y cero identidades, conversaciones o vectores copiados.

UAT permanece lista en3164 con sus datos anteriores y cuentas de3166; no se reinició ni mezcló esta muestra con las noticias de la sesión. Presupuesto sin variación:1034080microEUR reservados,2965920 disponibles de4000000;589 intentos respondidos. No hay commits, publicación ni cambios en el VPS.

## Uso siguiente

1. Revisar offline duplicados, contenido de navegación, idioma, longitud y consistencia de los64 análisis antiguos. No asumir que son respuestas correctas.
2. Elegir casos de calibración y un conjunto independiente, con etiquetas humanas y sin reutilizar los reservados de Hito3.
3. Antes de llamar a proveedores, comprobar acceso actual y restricciones de cada URL seleccionada y congelar sus textos/hashes. Conservar política de abstención y presupuesto acumulado.
4. Preparar una importación selectiva y reversible a una base de pruebas o índice propio; no trasladar espacios vectoriales legacy ni datos personales.

Hito4 sigue abierto. Esta copia facilita sus pruebas; no cambia el alcance ni cierra aceptación factual o migración productiva.
