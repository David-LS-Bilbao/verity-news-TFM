# Persistencia y mantenimiento local de Verity V2

Este perfil conserva los datos entre cierres, reinicios y recreaciones de contenedores. Solo opera en Docker local, con Firebase de staging y la IA desactivada. No configura ni despliega el VPS y no cambia V1.

## Uso desde PowerShell de Windows

Desde la raíz del repositorio, con Docker Desktop en modo Linux:

```powershell
node tools/local/local.cjs plan
node --env-file=backend/.env.local tools/local/local.cjs start
```

La aplicación usa `http://127.0.0.1:3164/`; las cuentas y el estado del perfil están en `http://127.0.0.1:3166/`. La consola de arranque permanece abierta. Para consultar o cerrar desde otra consola:

```powershell
node tools/local/local.cjs status
node tools/local/local.cjs space-check
node tools/local/local.cjs retention-preview
node tools/local/local.cjs backup
node tools/local/local.cjs stop
```

`stop` conserva volúmenes, noticias, usuarios, favoritos y credenciales locales. El siguiente `start` reusa las mismas bases y cuentas. Las contraseñas de las cuentas de prueba no deben copiarse a documentación o logs. La [preparación de Firebase](firebase-local-auth.md) añade acceso Google y una cuenta administradora personal autorizada, separada de las tres cuentas sintéticas. Sus credenciales no se incorporan al portal de pruebas. El arranque usa la configuración privada de Firebase ya existente; no cambia el archivo de claves.

## Separación de datos

| Perfil | Proyecto Docker | Puertos PostgreSQL | Bases |
| --- | --- | --- | --- |
| Persistente local | `verity-v2-local` | 55434 / 55435 | `verity_news_v2_local` / `media_bias_atlas_v2_local` |
| Integración desechable | Proyectos de los arneses | 55432 / 55433 | Bases terminadas en `integration_test` |

Los volúmenes permanentes son `verity-v2-local-verity-data` y `verity-v2-local-mba-data`; tienen etiquetas de propiedad y se verifica su identidad al arrancar. No son tmpfs. Los guardas rechazan mezclar este perfil con flags o URLs de integración. No usar `prepare-databases`, seeds, resets, `down -v`, `volume prune` o `system prune --volumes` para administrar estos datos.

El estado privado vive en `C:\Users\David\AppData\Local\VerityNewsV2`, fuera de OneDrive/Git. `private.json` contiene un sobre cifrado con DPAPI CurrentUser; solo el usuario de Windows actual puede descifrarlo. Las carpetas restringen permisos a ese usuario y SYSTEM. Las claves de Firebase y los proveedores no se incluyen en las copias PostgreSQL. Este lanzador es de Windows; no asume que DPAPI pueda descifrarse desde un Node independiente en WSL u otro equipo.

## Capacidad

`policy.json` define un presupuesto **conjunto de 40 GiB** para el tamaño PostgreSQL de Verity y MBA, incluidos sus índices. Es un límite operativo de la aplicación, no una cuota física de Docker ni una reserva de disco. WAL, otros contenedores, imágenes, sistema y copias requieren espacio adicional.

- 70 % / 28 GiB: aviso de crecimiento.
- 85 % / 34 GiB: señal de retención pendiente y vista previa por antigüedad.
- 95 % / 38 GiB: bloqueo de nuevas ingestas RSS antes de agotar el presupuesto.
- Menos de 5 GiB libres en cualquiera de los almacenamientos medidos: bloqueo de ingesta.
- Una medición o política inválida también bloquea la ingesta.

Se miden ambas bases, sus sistemas de archivos Docker y los discos donde están el estado y las copias. El estado se cachea hasta 60 segundos; cambiar la política invalida la caché. El monitor se ejecuta cada minuto mientras el lanzador permanece abierto. El panel local muestra el estado, y `storage-status.json` conserva cifras y señales sin credenciales. Son señales locales; no se ha configurado envío de correo, SMS u otro aviso externo.

Un bloqueo de espacio no borra datos ni impide las lecturas normales. El ensayo real bajó temporalmente el presupuesto a un byte: el worker RSS falló de forma segura, GET siguió respondiendo 200 y las huellas de artículos no cambiaron. Después se restauraron 40 GiB y el estado normal.

## Retención preparada, sin borrado automático

La política está en **preview** para conservar todas las noticias actuales. La vista previa agrupa los artículos Verity anteriores a treinta días completos por fecha UTC, del más antiguo al más reciente, excluyendo cualquiera con al menos un favorito. Guarda corte, recuentos, digest e identificador de preview, sin publicar IDs o contenidos. No existe una operación de borrado en este módulo.

Activar la eliminación de noticias actuales requiere una instrucción específica y una revisión del preview y de la copia verificada. No se borran favoritos ni se infiere una purga de noticias MBA. Las políticas Observer de 180 días de ejecuciones y 30 de payloads son independientes; este módulo no ejecuta su purga.

No se debe esperar a llenar el disco para limpiar. Borrar filas tampoco garantiza que se reduzca inmediatamente el archivo PostgreSQL: el mantenimiento normal permite reutilizar espacio; una compactación completa exige recursos y bloqueos adicionales. Véase [mantenimiento de PostgreSQL](https://www.postgresql.org/docs/16/routine-vacuuming.html). No se automatiza `VACUUM FULL` ni se elimina un volumen por superar un umbral.

## Copias y verificación

Destino: `D:\VerityNewsV2-Local\backups`, fuera de OneDrive y con ACL privada. Cada copia empareja Verity y MBA: dos archivos PG custom binarios, SHA-256, tamaños y huellas de todas las tablas públicas. Las copias iniciales de migración están fijadas y no entran en la rotación.

La política conserva **siete copias diarias y cuatro semanales**. El mantenimiento comprueba las copias vencidas al arrancar antes de abrir las API, y después revisa cada minuto mientras la aplicación esté abierta. Con el PC apagado no se ejecutan tareas; al siguiente arranque se recupera el mantenimiento pendiente. No se ha instalado un servicio externo ni una tarea remota.

La copia toma un breve modo de mantenimiento local para evitar cambios durante el snapshot. Las peticiones de aplicación reciben 503 temporalmente; después se reabre la lectura. El proceso de verificación restaura en contenedores y volúmenes de disco separados, sin puertos publicados, y los elimina solo tras comprobar su propiedad. Solo se marca `verified` tras comparar todas las tablas restauradas. Una transferencia correcta por sí sola no acredita una copia recuperable.

Antes de copiar se reserva margen para el archivo y para restaurarlo: tamaño estimado de ambas bases × 1,25 más 5 GiB libres en destino de copias y disco local de estado. En este equipo se comprobó que el VHD de Docker está en C:, la misma unidad del estado; si se cambia la ubicación del disco de Docker debe revisarse esta medición. Ese margen puede bloquear una copia aunque el presupuesto de 40 GiB no se haya alcanzado; el presupuesto no garantiza capacidad física. La rotación solo elimina archivos conocidos de copias verificadas excedentes y conserva siempre las fijadas y la última verificada. Nunca borra bases de aplicación.

Estas copias están en otra unidad del mismo PC: aún falta un destino externo para protegerse de pérdida del equipo. Las huellas actuales están probadas sobre el corpus local; su coste con decenas de GB requiere el ensayo de volumen antes de certificar esa escala.

## Migración y recuperación

La migración del 10 de diciembre de 2026 creó una copia de emergencia y otra final con las escrituras del origen congeladas, restauró en bases nuevas vacías y comparó todas las tablas. Reinició los PostgreSQL persistentes y repitió la comparación antes de detener las bases temporales. Se conservaron 810 artículos Verity, ocho artículos MBA, las 17/9 tablas, usuarios, favoritos y las tres identidades de staging. Los RSS posteriores pueden incrementar esos recuentos.

`tools/local/migrate.cjs` muestra un plan por defecto; `run` exige un origen UAT propio y destino sin contenedores ni volúmenes anteriores. No se usa para sobrescribir estas bases ya migradas. El helper `backup.restoreEmpty` también rechaza un destino con tablas. Ante corrupción, la recuperación debe restaurar primero en un destino vacío y verificado, con una conmutación revisada; no existe un comando que sobreescriba a ciegas la base activa.

Las evidencias privadas están en el directorio de estado: `migration.json`, `backup-last.json`, `backup-weekly-last.json`, `retention-preview.json`, `storage-status.json` y `space-fault-test.json`. Los dumps y credenciales nunca se añaden a Git. La fase local y TD-OPS-001/TD-RSS-002 mantienen sus criterios pendientes; esta configuración no certifica el despliegue ni cierra la operación del VPS.


## Revisión antes de la rama administrativa (10 de diciembre de 2026)

La copia y su verificación/rotación comparten ahora un bloqueo exclusivo de operación, independiente del mantenimiento breve del snapshot. Una segunda copia o verificación se rechaza mientras la anterior está activa; las lecturas vuelven a abrirse tras el dump. Un lock abandonado falla de forma segura: comprobar proceso y propiedad antes de retirarlo, sin borrar archivos desconocidos. La regresión usa dos operaciones concurrentes con archivos temporales aislados y comprueba también fallos y nonce ajeno.

El destino D: actual tiene ACL privada preparada y verificada previamente. Un destino alternativo necesita preparación y comprobación explícitas de ACL NTFS: mode 0700 por sí solo no garantiza esa protección en Windows. El dashboard inicial no admite rutas arbitrarias de copia.


## Consultas del dashboard administrativo (paquete B)

El monitor de mantenimiento ya existente emite además `admin-budget-status.json`: solo techo, reservas prudentes, remanente, fecha y estado, obtenidos mediante inspección del ledger canónico sin reservar ni modificarlo. No copia los intentos ni crea otro registro de gasto. Next recibe la marca privada de perfil persistente y lee únicamente cinco snapshots fijos de capacidad/política/backup/preview/presupuesto tras autorizar al administrador; no lee credenciales ni ejecuta operaciones. La consulta de `/admin` no inicia mantenimiento. Estados ausentes o antiguos se declaran como tales. Véase [el contrato B](../v2-admin-dashboard/package-b-contract.md).


## Ampliación de esquema para C — 14 de diciembre de 2026

Aplicada exclusivamente `20261214120000_admin_access_audit` después de comprobar migraciones previas/checksums y crear copia manual fijada, restaurada y verificada. Se compararon las 16 tablas de datos anteriores de Verity (excluida metadata Prisma) y las nueve de MBA: huellas/conteos idénticos. Tres tablas aditivas: admin_user_access, admin_operations y admin_authority_state; solo esta última nace con la fila global. No se restablecieron usuarios/corpus/favoritos ni se tocó Firebase durante la migración. El ledger canónico mantuvo el mismo hash. Evidencia privada saneada `admin-c-schema-upgrade.json`; [resultados C](../v2-admin-dashboard/package-c-results.md).

El reinicio del PC había reactivado dos contenedores UAT antiguos en 55432/55433; tras verificar sus etiquetas de propietario se detuvieron, conservando sus datos. Los tests usaron bases nuevas del harness y cleanup propio. El perfil habitual sigue en 55434/55435.

## Ampliación de esquema para D — 15 de diciembre de 2026

A las 00:23 de Madrid se verificó la actualización del perfil persistente V2. Con la sesión detenida se comprobaron destino, migraciones y huellas anteriores, y se fijó una copia manual de ambas bases. La restauración de comprobación se hizo en volúmenes separados. Se aplicó la migración 20261214180000_admin_feeds de cada módulo solo a su propia base.

| Base | Tablas de datos anteriores | Artículos conservados | Tablas añadidas vacías |
| --- | ---: | ---: | --- |
| Verity, 55434 | 19 | 2.691 | rss_feed_attempts, rss_feed_operations, rss_feed_overrides |
| MBA, 55435 | 8 | 8 | mba_feed_operations |

Las huellas previas y posteriores coincidieron por tabla, excluida la tabla de migraciones de Prisma. La evidencia privada se conserva en admin-d-schema-upgrade.json. La [ingesta posterior](../v2-admin-dashboard/package-d-results.md) dejó 2.937 artículos de Verity al corte. La copia previa no contiene esas 246 noticias nuevas ni la auditoría posterior. Mantener el procedimiento habitual de copias y verificación. Si una ingesta queda pendiente tras una interrupción, comprobar su estado y efectos antes de repetirla.

## Operaciones del panel local · 15 de diciembre de 2026

En `/admin/system` se puede solicitar una copia manual y consultar el estado hasta su verificación. Se conserva fuera de la rotación diaria. La vista previa calcula candidatos y no borra noticias. Esperar al resultado de la tarea antes de apagar el gestor. Si queda en revisión, comprobar la última copia y sus comprobaciones antes de intervenir. Nunca volver a lanzar una operación incierta de forma automática.

El registro de políticas y mantenimiento se conserva en `%LOCALAPPDATA%/VerityNewsV2/admin-operations-v1`, fuera de ambas bases. Las copias PostgreSQL no incluyen ese registro. Custodiarlo por separado con el gestor detenido. Ante corrupción, intención incompleta o bloqueo persistente, preservar el directorio y revisar en local. No eliminarlo para inicializar valores. Véase [operación y pruebas de E](../v2-admin-dashboard/package-e-results.md).
