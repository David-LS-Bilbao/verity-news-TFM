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

Los perfiles anteriores son límites **internos por intento** fechados el 30 de noviembre. Requieren revisión si cambia cualquier modelo, tarifa, herramienta o forma de la petición. La ruta de producción falla cerrada si el código del guard o el registro no están disponibles. El `backend/Dockerfile` histórico no incluye `tools/`; las recetas nuevas de V2 sí los incluyen y se construyeron en local el 1 de diciembre, pero no se han desplegado. Por tanto, este cambio **no habilita IA pagada en el VPS**. Los dos servicios deben montar una sola autoridad persistente, sin copiar el saldo a dos directorios. El traslado desde la máquina local es una operación separada y probada.

## Revisión del límite externo — 2026-12-01

Google distingue los [presupuestos de aviso](https://docs.cloud.google.com/billing/docs/how-to/budgets), que no detienen el gasto, de los [spend caps nativos](https://docs.cloud.google.com/billing/docs/how-to/budgets-spend-caps), disponibles para Gemini API (`generativelanguage.googleapis.com`) en un proyecto y servicio concretos. [AI Studio también permite un tope mensual por proyecto](https://aistudio.google.com/docs/billing#project-spend-caps). Son controles adicionales útiles, pero **ninguno acredita por sí solo el máximo de 4 EUR de por vida**: se reinician cada mes, la aplicación puede retrasarse (AI Studio advierte de unos diez minutos), las peticiones en curso terminan y los excesos se facturan. El tope de nivel de cuenta es mucho mayor que el límite acordado. No se ha comprobado todavía el proyecto de facturación de las claves de este equipo ni se ha configurado un spend cap; no se ha hecho ninguna operación de facturación.

Para mantener la condición estricta, la IA de pago de V2 seguirá desactivada en el VPS. Antes de considerar su activación, comprobar el proyecto y plan de facturación que usan **todas** las claves, conciliar el gasto histórico real con las reservas, decidir un control externo apropiado y documentar explícitamente el riesgo residual de desfase y reinicio mensual. Si el usuario exige garantía absoluta de factura ≤4 EUR, estos topes del proveedor no la ofrecen; se requiere mantener las rutas de pago cerradas o emplear un mecanismo de consumo sin cargos adicionales demostrado. El saldo del guard es una reserva, no una confirmación de factura.

La [ficha de conciliación](hito5-ai-billing-reconciliation.md) identifica la evidencia disponible, el proyecto comunicado por David y los datos de cuenta aún necesarios. Incluye la configuración temporal de V2 sin peticiones pagadas.

## Evidencia requerida para cerrar TD-OPS-002

- Pruebas sin red del mismo registro para ambos módulos: concurrencia entre procesos, igualdad del límite, reinicio, fallo/timeout, retry y saldo insuficiente, con estado inicial equivalente al saldo histórico.
- Pruebas de cada ruta pagada que demuestren reserva **antes** del proveedor y bloqueo de perfil/coste desconocido. La inspección de la UI no sustituye este control.
- Ensayo del traslado único del registro y del montaje compartido en destino aislado, sin reinicializar ni duplicar saldo; recuperación ante corte incierto.
- Revisión de la cuenta del proveedor, conciliación de factura y decisión explícita ante los límites mensuales y su latencia. No presentar el guard ni el spend cap como garantía absoluta de factura ≤4 EUR. No activar IA productiva antes de esta distinción y de la aceptación de la experiencia al agotarse el saldo.

Una prueba adicional del arnés usa el registro real en un archivo temporal aislado: arrastra exactamente 3.196.341 microEUR, reserva 400.000 desde Verity y 400.000 desde MBA sobre la **misma** autoridad, reabre el registro tras un reinicio simulado y rechaza el siguiente despacho por 3.660 microEUR cuando solo quedan 3.659. El callback del proveedor no se ejecuta en el rechazo. No modifica el registro canónico ni hace llamadas de pago.

## Ensayo local de empaquetado y agotamiento

Las recetas separadas de `deploy/v2/` incorporan los dos archivos del guard en `/workspace/tools/`, que es exactamente la ruta que resuelven los backends compilados. Sus listas de contexto excluyen por defecto el resto del repositorio y los `.env`; el comando de inicio no ejecuta migraciones ni inicializa otro saldo. El `compose.budget-smoke.yml` exige una ruta explícita a un **registro ficticio**, monta el mismo directorio en ambos paquetes en modo solo lectura y no proporciona red ni claves. El 1 de diciembre, tras iniciar Docker Desktop, ambas imágenes se construyeron y los dos probes leyeron el mismo saldo ficticio de 803.659 microEUR. El build de MBA regeneró Prisma sin incluir los archivos generados localmente en el contexto.

Un ensayo adicional con montaje temporal de escritura y contenedores sin red reservó 200.000 microEUR desde Verity y 250.000 + 250.000 desde dos ejecuciones sucesivas de MBA. Un cuarto contenedor Verity se rechazó con `AI_BUDGET_UNAVAILABLE` y **cero callbacks** al quedar solo 103.659 microEUR. Las dos imágenes se probaron asimismo sin registro montado y rechazaron antes del callback. Todo fue sintético; no hubo claves, bases ni proveedor. El saldo canónico siguió en 3.196.341 microEUR reservados y 803.659 libres.

Las pruebas con procesos Node independientes, sin red ni credenciales, parten de 3.196.341 microEUR ficticios reservados: Verity reserva 200.000, MBA reserva 250.000, otro proceso MBA reserva 250.000 tras reinicio y un intento Verity de 200.000 se rechaza con solo 103.659 libres. El callback simulado no se invoca en el rechazo. Otro ensayo copia estado y marcador a un destino temporal, verifica ambos hashes, inutiliza el origen y comprueba que el destino conserva el saldo. Es una **simulación**: no se trasladó ni modificó el registro canónico de este equipo.

Verity devuelve `503` y `AI_BUDGET_UNAVAILABLE` con un mensaje comprensible y libera la cuota personal cuando el rechazo ocurre antes del proveedor. MBA devuelve el mismo código para análisis individual y detiene un lote al primer rechazo, comunicando cuánto trabajo terminó. Los detalles de proveedor y el cuerpo de análisis no se exponen en esas respuestas. El estado de noticia y la lectura de medios siguen disponibles.

### Corte futuro de la autoridad única

Antes de mover el registro real: detener todos los procesos y trabajos IA de origen y destino, comprobar que no queda reserva en curso ni bloqueo incierto, anotar saldo y hashes del archivo y su marcador `.initialized`, y transferir **ambos** como una unidad con acceso restringido. Verificar los hashes en destino, inutilizar el origen para toda escritura, y solo entonces montar un único directorio persistente compartido para los dos servicios. Si el destino falla, detenerlo antes de devolver **su último estado** al origen; nunca restaurar una copia anterior ni permitir dos escritores con saldos divergentes. El ensayo ficticio no autoriza ejecutar este corte sobre los datos reales.

Estado: **techo definido; rutas, rechazo, build de ambas imágenes y saldo compartido entre contenedores probados sin red ni proveedor**. El control externo se ha revisado documentalmente, pero sus topes mensuales y latencia no garantizan la factura acumulada de 4 EUR. Faltan el traslado controlado del registro real, la conciliación de factura y una decisión compatible con el límite estricto antes de habilitar IA de pago en V2. No se hizo ninguna nueva llamada de pago.
