# V2-05 · Conciliación de gasto de IA y ruta sin cargos nuevos

Fecha: 1 de diciembre de 2026. Alcance: Gemini API de Verity y MBA; techo **único y acumulado de 4,00 EUR**, incluidas las pruebas y V2.0. Este documento no autoriza nuevas peticiones, cambios de facturación ni traslado del registro.

## Evidencia comprobada

| Fuente | Dato | Naturaleza |
| --- | --- | --- |
| Registro canónico local, `node tools/test-budget/guard.cjs status` | 640 intentos `response_received`; 3.196.341 microEUR reservados; 803.659 microEUR disponibles | Cota interna conservadora, no cargo real |
| Usuario | Proyecto Gemini indicado: `verity-news-485812` | Identificador declarado; falta comprobar que **todas** las claves usadas pertenezcan a él |
| Carpeta Drive del proyecto | No contiene comprobante ni exportación de consumo de Gemini identificable por título | No acredita ausencia de cargos |
| Búsqueda dirigida de correo, 1 de noviembre a 2 de diciembre | Sin mensajes con el identificador de proyecto, «Gemini API» o «Google AI Studio» en las dos cuentas conectadas | No sustituye el informe de facturación |
| AI Studio, datos comunicados por David | `verity-news-485812`; plan **Prepay**; **0,21 EUR** de coste mostrado para el 4 de noviembre al 1 de diciembre de 2026 | Importe y plan observados en la interfaz; no verificados independientemente ni cerrados frente a latencia de facturación |
| AI Studio / Google Cloud Billing | Desglose diario/SKU, otros proyectos, cargos pendientes y estado de recarga automática: **pendientes** | Necesarios para cerrar la conciliación y revisar el riesgo de nuevos cargos |

El registro conserva reservas y hashes, pero no fecha, proyecto facturado, SKU ni coste confirmado por intento. Por ello no se puede restar su importe a una factura ni inferir el gasto real a partir de sus 640 estados correctos. Los **0,21 EUR observados** abarcan además nueve días anteriores al comienzo del registro (4–12 de noviembre); no son el gasto aislado de sus 640 intentos. Los ensayos anteriores documentaron consumo técnico y precios nominales; son estimaciones, no recibos. El acceso automatizado al navegador de la cuenta no estuvo disponible en esta sesión; no se inspeccionaron claves ni se abrió la facturación.

## Conciliación pendiente

1. En [AI Studio, Spend](https://aistudio.google.com/spend), seleccionar `verity-news-485812` y anotar el gasto mensual visible. Consultar [Billing](https://aistudio.google.com/billing) para identificar Free, Prepay o Postpay y el saldo/cargo real. Si la cuenta está vinculada a Cloud Billing, filtrar sus [informes](https://console.cloud.google.com/billing/reports) por proyecto, servicio Gemini API y fecha de uso del 13 de noviembre al 1 de diciembre de 2026; anotar moneda y zona horaria indicadas. No modificar límites ni medios de pago.
2. Comprobar en la lista de claves de AI Studio a qué proyecto pertenece **cada clave usada en los ensayos**; anotar solo identificadores de proyecto, nunca las claves. Si hay otros proyectos, obtener sus importes del mismo periodo.
3. Contrastar el total facturado con los informes de campañas, sin convertir la reserva en gasto. Registrar cargos pendientes de procesar, créditos, impuestos y la conversión de moneda de la factura por separado. Si falta un periodo, proyecto o plan, mantener el resultado como **no conciliado**.
4. Documentar importe observado, fecha de consulta, fuente y diferencia respecto al máximo de 4 EUR. Repetir tras la latencia de facturación antes de cualquier decisión de activación. Nunca devolver reservas por una factura menor.

## Ruta V2 compatible mientras falta la factura

La opción operativa inmediata es un **staging de V2 sin peticiones de IA pagada**: `VERITY_AI_ENABLED=false`, `BIAS_AI_PROVIDER=disabled`, sin claves Gemini/OpenAI en los contenedores y sin montar una copia del registro canónico. Verity usa `DisabledGeminiClient` y desactiva también el runtime semántico y Jina bajo esa bandera; MBA usa `DisabledArticleBiasAIProvider`. RSS, noticias y navegación de medios deben comprobarse en el ensayo de uso de esta configuración; análisis y chat nuevos se presentan como no disponibles, sin inventar resultados. Los análisis históricos solo pueden mostrarse con su procedencia y versión explícitas.

Una cuenta Gemini Free sin facturación podría ofrecer modelos sin cargo, pero [Google indica que el contenido del nivel gratuito puede usarse para mejorar sus productos](https://ai.google.dev/gemini-api/docs/pricing) y sus límites/servicios disponibles difieren del nivel de pago. No se usará con textos ni conversaciones de usuarios sin revisar privacidad, elegibilidad, claves y comportamiento de límites. Un modelo local en el VPS también evitaría cargos API, pero sus requisitos y calidad en 6 CPU/8 GB RAM no se han medido. Ninguna de esas opciones está activada ni validada para V2.

Los [spend caps de Google Cloud](https://docs.cloud.google.com/billing/docs/how-to/budgets-spend-caps) y [AI Studio](https://aistudio.google.com/docs/billing#project-spend-caps) son mensuales y pueden permitir exceso por latencia; no garantizan el máximo acumulado de por vida. Con la condición estricta vigente, **la IA de pago permanece cerrada en el VPS**. La siguiente puerta requiere factura conciliada y una decisión sobre si V2 se publica con IA temporalmente desactivada o se valida una alternativa sin cargos nuevos. El sitio V1 en producción no forma parte de este ensayo.

En el plan [Prepay de Google](https://aistudio.google.com/docs/billing#prepay), los créditos se descuentan por uso; la recarga automática es opcional y puede generar compras adicionales. Un pago por créditos y el coste consumido por API son magnitudes distintas. No se ha comprobado el saldo ni la configuración de recarga y no se hará ninguna compra o cambio de facturación en esta fase.
