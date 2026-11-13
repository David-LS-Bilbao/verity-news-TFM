# V2-02A: contratos del tramo local autorizado

Fecha: 2026-11-13. Base4f332af. David autoriza V2-02A–F y la validación técnica V2-03 consecutivas, con commits separados. Publicación, despliegue y aceptación de uso de V2-04 quedan fuera. No se reutilizan presupuestos IA cerrados.

## Identidad y datos

- Sin Authorization, lectura pública conserva solo su DTO público. Si se presenta una credencial, formato/token/cuenta/revocación se verifican antes de datos privados o sincronización de perfil. Identidad inválida401, rol insuficiente403, verificación no disponible503. La identidad administrativa D2 no se sustituye por un secreto cron.
- analysis/internal_reasoning y variantes internas nunca se publican como razonamiento bruto. Datos de análisis entregables respetan desbloqueo/plan de cada usuario en noticias y búsqueda; MBA publica solo DTO necesario, nunca rawJson o cuerpo de error del proveedor.
- Caché de datos personalizados incluye identidad y no sobrevive al cambio A→anónimo→B. Solo consultas públicas expresamente permitidas son persistibles; se retira persistencia legacy. Respuestas tardías no actualizan otra sesión ni sus preferencias.
- El refresco global usa Bearer del administrador y mantiene401/403 antes de efectos; navegar públicamente no intenta autoingesta.

## Integridad y fallos

- COMPLETED de dominio no se sobrescribe si falla completar observabilidad; un fallo de telemetría no vuelve a facturar el mismo análisis reutilizable. Cubrir también fallo al registrar el error.
- Un favorito confirmado antes del borrado debe conservarse. La limpieza coordina bloqueo/consulta/borrado transaccionales con las inserciones de favoritos; un filtro calculado antes no basta. La regresión concurrente se ejecuta solo en PostgreSQL desechable.
- El arranque local declara tareas y bootstrap; flags estrictos permiten desactivar jobs/pricing. El default legacy de despliegues existentes se conserva salvo decisión expresa; el harness fija los flags seguros y no importa index accidentalmente.
- Una fuente malformada de Observer se considera no disponible; otra sana se conserva parcial. Identidad denegada/no disponible no permite datos parciales administrativos.
- Lotes operativos siguen acotados y seleccionan pendientes antes del límite, o cursor equivalente; error de perfil ofrece recuperación visible.

## Consumo y decisiones pendientes

El backend contiene límites mensuales500/5000 análisis y20/200 chats FREE/PREMIUM; el texto de UI anuncia ilimitado. David confirma conservar500/5000 análisis mensuales y20/200 mensajes mensuales y corregir el texto, sin imponer un nuevo límite diario. No se modifican planes/importes comerciales.

Una cuota personal y un presupuesto monetario global son controles distintos. Reservar/actualizar consumo de forma persistente y atómica antes del proveedor; tratar fallo conocido, respuesta/coste desconocidos y reinicio sin doble cargo ni reiniciar otro periodo por accidente. La métrica personal se consulta por UID, no desde el taxímetro global del proceso.

David autoriza un techo acumulado de4EUR para las pruebas de este tramo. Se implementa un control específico de pruebas; no se reinicia por lote/proveedor/reintento. Las reservas previas a cada intento y costes desconocidos permanecen contabilizadas. Los controles permanentes del producto conservan los existentes; TD-OPS-002 no se declara resuelta como presupuesto productivo afinado. Las evaluaciones reales documentarán protocolo/estimación dentro de ese techo, sin reutilizar presupuestos históricos. Hasta validar precios/moneda y reserva, no se ejecutan llamadas de pago.

## Evidencia y coordinación

Regresión roja relevante → corrección → verde dirigido → tipos/revisión → commit por lote. Servicios y bases solo en destinos nuevos del harness. No declarar AC global cerrado por unitarias. Sondas previas se convierten en tests que exigen el comportamiento correcto, no que perpetúan el bug. Cambios de contratos se registran junto a su evidencia. La cadena final distinguirá DB real, Firebase real y proveedores IA ficticios o reales según autorización disponible.
