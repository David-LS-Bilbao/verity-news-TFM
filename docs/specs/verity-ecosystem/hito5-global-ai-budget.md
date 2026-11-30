# V2-05 · Contrato del límite global de IA

Fecha: 30 de noviembre de 2026. Decisión de David: **4,00 EUR acumulados para todo el proyecto, incluida V2.0**. No hay reinicio mensual, por despliegue, por módulo ni por cambio de equipo. Esta decisión no autoriza nuevas llamadas durante la implementación ni activa IA en el VPS.

## Saldo que debe conservarse

El registro canónico `verity-v2-tests-2026-11-13-eur4` ya contiene 640 reservas `response_received` y 3.196.341 microEUR reservados. Restan 803.659 microEUR del techo de 4.000.000. Es un **saldo de reservas conservadoras**, no una factura conciliada. El identificador histórico contiene `tests` porque así se creó; la ampliación de alcance acordada no autoriza crear otro registro o reinicializarlo.

El mecanismo existente en `tools/test-budget/guard.cjs` serializa reservas entre procesos, registra antes del despacho, no devuelve reservas fallidas o inciertas y falla si falta/cambia el archivo o su marcador. El estado está fuera del repositorio. Antes de usar V2 en otro equipo o contenedor, el único registro y su marcador deberán trasladarse mediante un corte controlado, comprobando hash, saldo, propiedad, acceso compartido y ausencia de nuevas reservas en el origen. Nunca se crean dos saldos de 4 EUR. Hasta completar el corte, todos los proveedores de pago del nuevo destino permanecen desactivados.

## Contrato de una petición

1. Identificar módulo, operación, proveedor, modelo y versión de tarifas. Validar límites máximos de entrada, salida, herramientas y reintentos **antes** de reservar. Un perfil desconocido, precio desconocido, uso no acotado o coste adicional incierto bloquea el despacho.
2. Calcular en microEUR enteros una **cota conservadora** por intento y reservarla atómicamente en el registro único. Si no queda saldo, responder con indisponibilidad de IA sin llamar al proveedor. Cada reintento requiere una nueva reserva; un health check también es una llamada.
3. Persistir el estado `dispatched` antes de enviar. El fallo, timeout, cierre del proceso o uso no informado conservan la reserva íntegra. Nunca ajustar a la baja automáticamente. Registrar uso/coste observado por separado de la autoridad del presupuesto.
4. Verificar los contadores de uso al recibirlos. Si el proveedor supera el perfil, detener intentos siguientes y abrir incidente de contabilidad; no deducir que la factura queda cubierta por la reserva. El guard interno limita **reservas de nuestras rutas**, pero un proveedor puede variar tarifas, aplicar cargos externos o facturar de otra forma. Antes de presentar 4 EUR como techo de factura, verificar una limitación efectiva en la cuenta/proveedor.

## Inventario de rutas

| Ruta | Situación previa | Acción de O2 |
| --- | --- | --- |
| RAG nuevo de Verity | Ya usa el registro canónico con cuatro perfiles fijos, solo en ensayo local autorizado. | Mantener misma autoridad; revisar adaptación a la V2 desplegada sin abrir el guard histórico a otro destino. |
| Análisis, chat, reparación JSON, descubrimiento y health check de Gemini en Verity | SDK con llamadas directas y reintentos; algunas peticiones carecían de límite explícito de salida. | La inyección de producción pasa `generateContent` por el guard común. Cada intento acota el cuerpo a 100.000 bytes y la salida a 8.192 tokens. Reserva 0,20 EUR sin grounding o 0,25 EUR con Google Search. El embedding legacy y otros métodos del SDK quedan bloqueados sin perfil aprobado. |
| Análisis MBA con Gemini | Hasta tres intentos del SDK, sin presupuesto global. | Cada intento de `gemini-2.5-flash` pasa por el guard común; prompt máximo 80.000 bytes, salida máxima 2.000 tokens y reserva de 0,25 EUR. Un rechazo del presupuesto no se reintenta ni se contabiliza como llamada a IA. |
| MBA OpenAI compatible | URL y modelo configurables; tarifa desconocida. | La fábrica de producción lo devuelve desactivado; pendiente de perfil verificable y ruta presupuestada. |

La [tarifa oficial de Gemini](https://ai.google.dev/gemini-api/docs/pricing/) consultada para el diseño muestra que generación, embeddings y grounding tienen conceptos distintos. No se convierte una tarifa actual en garantía permanente de factura.

Los perfiles anteriores son límites **internos por intento** fechados el 30 de noviembre. Requieren revisión si cambia cualquier modelo, tarifa, herramienta o forma de la petición. La ruta de producción falla cerrada si el código del guard o el registro no están disponibles. El `Dockerfile` actual de Verity usa `backend/` como contexto y no incluye `tools/`; MBA tampoco tiene aún un paquete de despliegue que incluya el guard. Por tanto, este cambio **no habilita IA pagada en contenedores**. La preparación de V2 debe empaquetar el mismo guard para ambos servicios y montar una sola autoridad persistente, sin copiar el saldo en dos contenedores. El traslado desde la máquina local es una operación separada y probada.

Los [presupuestos de facturación de Google Cloud](https://docs.cloud.google.com/billing/docs/how-to/budgets) suelen ser alertas y no cortan automáticamente el consumo. Antes de activar IA con la condición estricta de 4 EUR totales, hace falta verificar un corte efectivo del proveedor o mantener el servicio de pago desactivado. El saldo del guard es una reserva, no una confirmación de gasto facturado.

## Evidencia requerida para cerrar TD-OPS-002

- Pruebas sin red del mismo registro para ambos módulos: concurrencia entre procesos, igualdad del límite, reinicio, fallo/timeout, retry y saldo insuficiente, con estado inicial equivalente al saldo histórico.
- Pruebas de cada ruta pagada que demuestren reserva **antes** del proveedor y bloqueo de perfil/coste desconocido. La inspección de la UI no sustituye este control.
- Ensayo del traslado único del registro y del montaje compartido en destino aislado, sin reinicializar ni duplicar saldo; recuperación ante corte incierto.
- Revisión de la cuenta del proveedor para un techo de factura real o declaración visible de que 4 EUR son un límite interno conservador y no un corte externo de facturación. No activar IA productiva antes de esta distinción y de la aceptación de la experiencia al agotarse el saldo.

Una prueba adicional del arnés usa el registro real en un archivo temporal aislado: arrastra exactamente 3.196.341 microEUR, reserva 400.000 desde Verity y 400.000 desde MBA sobre la **misma** autoridad, reabre el registro tras un reinicio simulado y rechaza el siguiente despacho por 3.660 microEUR cuando solo quedan 3.659. El callback del proveedor no se ejecuta en el rechazo. No modifica el registro canónico ni hace llamadas de pago.

Estado: **techo y contrato definidos; rutas Gemini de Verity/MBA cubiertas en código y pruebas sin red; proveedores de precio desconocido bloqueados**. Siguen pendientes el empaquetado compartido, el traslado controlado, la conciliación de factura y la garantía externa del techo antes de habilitar IA de pago en V2. No se hizo ninguna nueva llamada de pago.
