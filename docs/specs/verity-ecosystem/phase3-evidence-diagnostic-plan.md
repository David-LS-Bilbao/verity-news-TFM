# Diagnóstico acotado de evidencia v1

Fecha: 2026-11-13. Estado histórico: diagnóstico autorizado y ejecutado una sola vez. [Resultado y límites](phase3-evidence-diagnostic-results.md). El permiso está cerrado; no repetir la orden apply. No se repite el ensayo de 64 casos ni se reutiliza su presupuesto.

## Comprobaciones ya realizadas

La escritura exclusiva y sustitución atómica del registro funcionan en una prueba local separada. El ledger original permanece intacto.

Se realizó una única consulta de lectura `GET /v1beta/models/gemini-2.5-flash-lite`, sin generación ni reintentos. Respondió HTTP 200, devolvió el nombre esperado y declaró `generateContent` entre los métodos admitidos. [Resumen saneado](../../../tools/embedding-eval/results/evidence-model-preflight-v1.summary.json). El [endpoint oficial de modelos](https://ai.google.dev/api/models) describe esta operación de consulta de metadatos.

Esto acredita conexión y acceso a la ficha en ese momento. No acredita permisos o cuota de generación, compatibilidad del cuerpo enviado, formato de respuesta, ni identifica retrospectivamente la causa del primer fallo. No se han generado tokens de respuesta del modelo mediante esta comprobación. No se consultaron otros modelos ni se almacenaron credenciales o cuerpos HTTP completos.

## Una sola propuesta diagnóstica

[Plan exacto](../../../tools/embedding-eval/results/evidence-diagnostic-v1.plan.json). Huella: `9a742f7cfda5a277bb7dd3633f9b0bfe05d4a77792ef3ce0cbdcc458d760f37c`.

Se prepara exactamente la primera propuesta de calibración del ensayo fallido, con idéntico cuerpo HTTP: requestHash `d3d308c19a7d226caffbd3c494c2c5d9a5d474e4a777a4cb898ee06e469d4be5`. Se mantienen modelo, instrucciones y textos ficticios, para que un cambio simultáneo no oculte el problema. La clave se añade privadamente en la cabecera al ejecutar; nunca forma parte del cuerpo, huellas o registro.

Límites propios: **una llamada de generación**, ninguna verificación, ningún reintento y ningún arranque de los 64 casos. Modelo `gemini-2.5-flash-lite`, hasta 8192 tokens de entrada reservados y 1024 de salida, thinking desactivado. Reserva **0,001229 USD**, techo propuesto **0,002 USD**. Se mantiene el [precio Standard consultado](https://ai.google.dev/gemini-api/docs/pricing#gemini-2.5-flash-lite) del plan anterior (0,10/0,40 USD por millón de tokens de entrada/salida). No se presupone nivel gratuito ni se confunde reserva con factura.

El transporte acepta límites menores explícitos y congelados. Registro nuevo `tmp/phase3/evidence-diagnostic-v1/`, creación exclusiva y reserva duradera antes de la llamada. Se comprueban límites antes y después de esperar; una segunda llamada o una verificación se rechazan antes de despachar. Tiempo máximo mediante señal de 10000 ms, incluida la espera de 2100 ms; cancelar no garantiza anular facturación.

## Información diagnóstica permitida

Se conservarán estado HTTP si existe, categoría de fallo segura, código de red de una lista cerrada, número de candidatos y partes, motivo de finalización reconocido y nombres conocidos de campos de las partes. Los campos desconocidos solo se cuentan. El registro de forma de respuesta tiene máximo 64 KiB de lectura y no conserva valores de texto, firmas, mensajes del proveedor o datos personales.

Esta información distingue, por ejemplo, una respuesta HTTP 200 con campos adicionales de un error HTTP, red o JSON. La propuesta pasa por el mismo adaptador estricto; observar un campo no significa aceptarlo automáticamente. Ningún resultado de este diagnóstico acredita calidad semántica ni selecciona modelo. Se seguirá informando facturación real desconocida.

## Ejecución posterior a presupuesto nuevo

Desde la raíz:

```text
node tools/embedding-eval/evidence-diagnostic.cjs plan
node tools/embedding-eval/evidence-diagnostic.cjs apply --approved-plan 9a742f7cfda5a277bb7dd3633f9b0bfe05d4a77792ef3ce0cbdcc458d760f37c --budget-usd 0.002
```

La segunda orden se ejecutó con aprobación explícita de este plan; el registro exclusivo y el permiso cerrado impiden repetirla. La consulta de metadatos ya realizada y la autorización de continuar preparación no se interpretan como un presupuesto para generación. No se vuelve a pedir autorización para las comprobaciones de lectura o pruebas locales.

La huella vincula petición, prompts, límites y código ejecutable. El plan histórico fallido sigue siendo evidencia independiente. El destino nuevo impide sobrescribirlo; no se borra o reanuda ninguno de los registros para repetir llamadas.

## Pruebas y estado

**179 pruebas del harness superadas**: incluye cinco nuevas sobre límites menores y once sobre el diagnóstico, reserva antes de envío, bloqueo de duplicados/verificación, solicitud inalterada y exclusión de contenido sensible. Todas utilizan respuestas simuladas, sin generación real. El backend no cambia: sus 826 pruebas y compilación corresponden a la preparación anterior, no se vuelven a ejecutar en este lote.

D3 permanece abierta, sin métricas reservadas, cambio del chat, modelo o índice de producto, servicios iniciados, publicación o despliegue. Tras el diagnóstico se decidirá la corrección necesaria; otro ensayo de calidad requerirá su propio plan. No se solicita ahora repetir los 64 casos.
