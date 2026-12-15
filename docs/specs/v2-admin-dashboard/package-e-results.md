# Paquete E · Políticas y operación local

15 de diciembre de 2026 · `feature/v2-admin-dashboard` · base `4e36bac` · implementación `6c34ce6` y mejora de seguimiento `55aa176`.

## Uso del panel

| Página | Qué permite | Quién confirma |
| --- | --- | --- |
| [Planes y límites](http://127.0.0.1:3164/admin/plans) | Consultar las cuotas y ajustar las cuatro cifras mensuales en una sola versión. | Propietario con autenticación reciente. |
| [Configuración](http://127.0.0.1:3164/admin/configuration) | Pausar nuevas solicitudes de IA o retirar la pausa administrativa. | Propietario con autenticación reciente. |
| [Sistema y datos](http://127.0.0.1:3164/admin/system) | Ver espacio y copias, recalcular candidatos a retención y solicitar una copia verificada. | Vista previa reservada al propietario con autenticación reciente. Copia para propietario o capacidad explícita `operations.backup.request`. |
| [Seguridad y auditoría](http://127.0.0.1:3164/admin/security) | Consultar las últimas 50 operaciones locales, sus fechas, referencias, actores, motivos y resultados. | Lectura administrativa. |

La cuenta debe seguir habilitada y autorizada en Firebase. Para cambiar cuotas, pausa o recalcular la vista previa se exigen los últimos cinco minutos desde la autenticación. Si han pasado, volver a entrar con Google antes de iniciar la edición. Revisar la propuesta, indicar un motivo sin datos sensibles y confirmar una vez. Cancelar descarta la propuesta.

| Plan | Análisis mensuales | Mensajes mensuales |
| --- | ---: | ---: |
| FREE | 1–500 | 1–20 |
| PREMIUM | 1–5.000 | 1–200 |

Los máximos coinciden con la política original. FREE no puede superar a PREMIUM. La versión 0 sigue en los máximos. La nueva política se aplica en la siguiente comprobación de cuota del perfil persistente. Se conservan permisos individuales, consumo y reservas. No se incorpora límite diario ni un plan adicional.

El límite acumulado de 4 € sigue bajo el control presupuestario existente. Verity y MBA comprueban la pausa antes de abrir el presupuesto y justo antes de enviar en el perfil local persistente. Retirar la pausa deja vigentes los bloqueos del entorno. No cancela trabajos en curso ni libera reservas. Los ensayos de línea de comandos independientes conservan sus propios controles. La IA sigue desactivada. El [descubrimiento asistido fuera de catálogo](../verity-ecosystem/technical-debt.md) se revisará al autorizar la IA.

## Contrato y recuperación

El proxy de Next usa `/api/internal/admin/operational-policy` y el backend `/api/admin/operational-policy`. GET devuelve política, valores iniciales, versión, fecha de cambio e historial. POST solo admite `limits`, `pause`, `preview` o `backup`. Requiere JSON, `expectedVersion`, motivo de 10 a 500 caracteres y `Idempotency-Key` UUID. Se comprueban identidad, autorización, estado de coordinación y rangos en servidor. La interfaz nunca envía comandos, rutas de disco ni credenciales de proveedores.

- La misma clave por actor con el mismo contenido recupera el registro. Una clave reutilizada con otra propuesta o una versión obsoleta produce 409. Las políticas guardan primero la intención, después se activan junto al resultado y se releen antes de responder.
- Para mantenimiento, el 202 solo registra la solicitud. El gestor local comprueba la cola cada minuto. El navegador consulta el estado y permite volver a consultarlo sin repetir el POST. Si falla temporalmente una lectura, admite hasta tres nuevos intentos de lectura. Una denegación de acceso interrumpe el seguimiento.
- La tarea pasa de `PENDING` a `RUNNING`. La copia queda `COMPLETED` tras comprobar los dos volcados mediante restauración aislada y terminar la rotación. Otra copia en curso puede producir `BUSY`. Si cambia la sesión, las solicitudes pendientes caducan y las que estaban en ejecución requieren revisión. Una contención breve al guardar el resultado solo reintenta adquirir el bloqueo del registro.
- Una tarea incierta queda en `REVIEW` y bloquea nuevo mantenimiento. Preservar el registro y comprobar el manifiesto y la última verificación antes de intervenir. Una intención incompleta bloquea nuevas escrituras. No hay recuperación automática de decisiones inciertas.
- Se admite una copia manual cada diez minutos y un recálculo de retención cada minuto como máximo. Las manuales se conservan fuera de la rotación diaria. Revisar su ocupación. Vista previa a 30 días con favoritos protegidos, sin borrado. El umbral conjunto es lógico, 40 GiB, con margen de 5 GiB y avisos al 70 %, 85 % y 95 % según el [procedimiento local](../v2-local-validation/local-persistence.md).
- Política y auditoría residen en el directorio privado `admin-operations-v1` del perfil, fuera de Git y de los volcados PostgreSQL. El archivo usa exclusión de escritura, sustitución y suma de comprobación para detectar corrupción accidental. No protege frente a un administrador del equipo que reescriba el archivo. A las 2.000 operaciones se bloquean nuevas escrituras hasta una revisión supervisada. No eliminar ni reinicializar el registro.

## Evidencia y límites

- 845 pruebas de infraestructura y 2.156 del backend aprobadas. Se comprobaron límites, aplicación efectiva, autorización, repetición, concurrencia, corrupción y bloqueo de los dos clientes de IA con dobles. Las modificaciones globales de cuotas y pausa solo se ejercitaron con datos aislados.
- 730 pruebas de interfaz aprobadas en 73 archivos, incluidas las 27 específicas de panel, controles y proxy. Comprobaciones de tipos de frontend y backend, ESLint de los archivos de interfaz modificados y compilación del perfil local correctas. Total de las tres baterías sin sumar repeticiones ni subconjuntos, 3.731 pruebas.
- Chromium a 1440 × 1000 y 390 × 844 emulado con cuenta temporal de Firebase de staging limitada a copias. Planes y configuración de solo lectura, revisión y cancelación sin escritura. Una única solicitud real de copia desde el panel, aceptada con 202 a las 10:14:42 y completada a las 10:16:09, hora de Madrid. Restauración verificada de Verity y MBA en volúmenes separados. Se liberó la exclusión y el registro de gasto conservó la misma huella. Sin llamadas a IA ni cambios en la cuenta propietaria.
- La primera prueba no detectó el aviso final dentro de su plazo, aunque el gestor sí completó la copia. Tras reforzar la recuperación, se confirmó el estado guardado al volver a entrar tras el reinicio. En una segunda comprobación, con el envío interceptado, se simuló una respuesta 503 entre lecturas en curso y se comprobó la recuperación hasta mostrar «Completada» con la referencia real. No se repitió la copia. Cuentas temporales retiradas.
- La ejecución adicional de `node tools/ci/integration.cjs run verity` se detuvo en la preparación. El puerto 55432 pertenece al entorno UAT existente. Se respetaron sus contenedores y datos. Sigue pendiente repetir esta integración cuando el puerto esté libre. La copia restaurada no sustituye esa batería.

El [paquete F](plan.md) mantiene la regresión transversal, la revisión de permisos y dispositivos, la validación real de TOTP pendiente y la aceptación del propietario antes de plantear la reintegración local. No se ha publicado ni desplegado esta entrega.
