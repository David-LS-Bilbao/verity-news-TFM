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
- Antes de programar: ensayar el ejecutor completo en ambas bases nuevas con datos sintéticos; comprobar backup/restauración, propietario de la tarea, horario, alerta por fallo o ausencia de ejecución y registro de resultados. Definir la identidad del servicio y limitar permisos de base al destino adecuado.
- No se instaló cron, timer ni tarea en el VPS. No se ejecutó `apply` sobre datos existentes. La activación real y el cierre de TD-OPS-001 siguen pendientes de revisión operativa y autorización para ese destino.

La CI verde de seguridad y este ejecutor no acreditan por sí solos retención efectiva en producción.
