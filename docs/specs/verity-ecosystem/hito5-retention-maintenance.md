# V2-05 · Preparación del mantenimiento de observabilidad

Fecha: 30 de noviembre de 2026. Alcance: ejecuciones IA y payloads de depuración de Verity y MBA. No incluye noticias, usuarios, favoritos, perfiles, copias ni logs de infraestructura. Los plazos por defecto siguen siendo 180/30 días y cada backend conserva su política propia de ADR-005.

## Ejecutor preparado

`tools/ops/retention-maintenance.cjs` tiene tres modos. Sin argumentos (`plan`) no abre una base. `preview` invoca únicamente el método de recuento del módulo indicado y devuelve referencia UTC, corte, política, recuentos e identificador de vista previa. `apply` vuelve a consultar el recuento con la **misma referencia**, exige que coincida su identificador y solo entonces invoca la aplicación existente. Las salidas no contienen la URL de conexión ni registros individuales. Un error devuelve código no cero y un mensaje genérico; el sistema que lo programe deberá alertar por ese código y registrar el resultado saneado.

La conexión se obtiene **solo** de `RETENTION_DATABASE_URL`, sin cargar `.env` ni usar los defaults de Prisma. El operador debe indicar módulo, etiqueta de destino, host y puerto exactos, y nombre de base coincidente con la URL. Para `apply` se requieren además `RETENTION_ALLOW_APPLY=1`, identificador de vista previa, referencia fija, identificador de aprobación, identificador de backup y operador. Estos identificadores son constancias operativas: el programa no verifica que una autorización o una copia existan realmente. Se exige revisarlas fuera del programa antes de una purga real.

Ejemplo de **plan**, seguro sin configuración:

```text
node tools/ops/retention-maintenance.cjs plan
```

La sintaxis de una vista previa, una vez configurada la URL en el entorno privado, es:

```text
node tools/ops/retention-maintenance.cjs preview verity --target staging-verity --endpoint HOST:PUERTO --database BASE --reference 2026-11-30T12:00:00.000Z
```

Para MBA se usa `mba` en lugar de `verity`, con su propia base y política. No copiar la URL a la línea de comandos ni a este documento. El resultado de preview debe revisarse y conservarse junto con la aprobación y la referencia de un backup restaurable antes de preparar cualquier aplicación. El hash cubre identidad de destino, política, referencia y **recuentos**, no los ID de las filas; por tanto, es una barrera contra errores de configuración y cambios de recuento, pero no una instantánea transaccional de los mismos registros.

## Evidencia y puertas

- Las pruebas unitarias del ejecutor cubren plan inerte, URL y destino explícitos, rechazo de opciones erróneas, bloqueo de aplicación, lectura sin escritura, rechazo de vista previa alterada, desconexión y una aplicación simulada. No conectan con una base.
- Las pruebas de integración de ambos servicios recorren ahora el parser, la vista previa y la aplicación del ejecutor sobre PostgreSQL desechable con datos sintéticos; inyectan la conexión de prueba. Verifican que la vista previa no cambia filas, y después el límite exacto, borrado e idempotencia. La creación autónoma de conexión y el proceso CLI completo quedan para el ensayo operativo.
- La etapa nueva del arnés construye cada backend y ejecuta `retention-disposable.cjs` **solo** sobre el contenedor y URL fijos del proyecto temporal que acaba de crear. Inserta cuatro ejecuciones sintéticas, crea un archivo PostgreSQL con `pg_dump`, invoca el proceso CLI real, verifica que los intentos sin activación o con una vista previa obsoleta salen con error sin escribir, aplica la limpieza, restaura la tabla con `pg_restore` y compara las cuatro filas originales. Borra las filas de prueba y el arnés elimina el contenedor. El archivo de backup vive únicamente dentro de ese contenedor temporal. La evidencia de ejecución se registra con la CI del commit correspondiente.
- `retention-monitor.cjs preview ...` permite registrar una vista previa programada en un archivo de estado privado indicado por `RETENTION_STATUS_FILE`; emite una señal JSON de alerta y código no cero si falla. `retention-monitor.cjs check` exige `RETENTION_MAX_AGE_HOURS` (1–168) y emite alertas por estado ausente, fallo o última ejecución correcta vencida. Los tests comprueban esas señales, incluida la invocación del proceso de monitor sin base. El archivo no contiene URL ni datos de ejecuciones.
- Antes de programar en un destino persistente: verificar un backup completo restaurable, propietario de la tarea, horario, destino del archivo de estado, supervisor que ejecute `check`, canal de notificación real y ensayo de recepción. Definir la identidad del servicio y limitar permisos de base al destino adecuado. El monitor actual solo emite la señal para ese supervisor; no envía correos ni notificaciones por sí mismo.
- No se instaló cron, timer ni tarea en el VPS. No se ejecutó `apply` sobre datos existentes. La activación real y el cierre de TD-OPS-001 siguen pendientes de revisión operativa y autorización para ese destino.

## Resultado del ensayo — 30 de noviembre de 2026

La [CI de `daf891b`](https://github.com/David-LS-Bilbao/verity-news-TFM/actions/runs/46485973250) pasó 11/11 trabajos. En **cada** integración de base, el registro confirma las siete etapas: fixture, copia, preview, señales de fallo, aplicación, restauración y monitor. El arnés creó y retiró los contenedores temporales; ninguna fila real intervino. Las 26 pruebas dirigidas de arnés/operación pasaron localmente. No se repitió el ensayo PostgreSQL en el equipo Windows porque Docker Desktop no estaba disponible; la evidencia de base proviene de GitHub Actions.

Esto cierra la **validación técnica en datos desechables de O1**. La monitorización entrega una señal JSON y código de fallo, pero necesita un supervisor y un canal de notificación reales. La copia ensayada es de la tabla de ejecuciones en el contenedor efímero; no demuestra una restauración del destino futuro. La programación, permisos operativos, backup/retorno del destino y activación de una purga real siguen pendientes. Por ello TD-OPS-001 no se cierra ni se acredita retención efectiva en producción.
