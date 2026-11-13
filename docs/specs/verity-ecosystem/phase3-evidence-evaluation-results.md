# Resultado del ensayo de evidencia v1

Fecha: 2026-11-13. Estado: ejecución única interrumpida en el primer intento. No hay evaluación de calidad ni selección de modelo.

## Autorización y ejecución

El usuario autorizó expresamente «Autorizar hasta 0,20 USD» para el [plan de 64 casos y máximo 128 llamadas](phase3-evidence-evaluation-plan.md), sin reintentos, cambios del producto ni puntuación reservada. Se comprobó que no existía un ledger previo y que la huella coincidía con `01254e16f9bec38361ebbd71bc8a6db3f28e94a6bd9e69bd03c3d480b60c2fb8`. Se ejecutó una sola vez sobre `43bd105`, suministrando la clave privadamente al proceso y restaurando después su entorno. No se mostraron ni versionaron credenciales.

Comando autorizado:

```text
node tools/embedding-eval/evidence-run.cjs apply --approved-plan 01254e16f9bec38361ebbd71bc8a6db3f28e94a6bd9e69bd03c3d480b60c2fb8 --budget-usd 0.20
```

El ejecutor terminó con salida 1 y dejó el registro de la reserva fallida. No hubo reintentos ni reanudación. El permiso de esta ejecución queda cerrado: el presupuesto nominal no usado no autoriza repetirla, cambiar de modelo o llamar al proveedor para diagnosticar.

## Evidencia disponible

| Concepto | Resultado |
| --- | --- |
| Casos previstos | 64 de calibración. |
| Intentos con reserva | 1, primera propuesta del primer candidato. |
| Intentos completados | 0. |
| Verificaciones | 0. |
| Salida del caso | `unavailable / proposal_unavailable`. |
| Reserva conservadora | 1229 microdólares: **0,001229 USD**. |
| Facturación real y tokens | Desconocidos. |
| Informe final de calidad | No se genera: el conjunto está incompleto. |
| Conjunto reservado | Sin puntuar. |

El [resumen saneado](../../../tools/embedding-eval/results/evidence-calibration-v1.summary.json) conserva la huella SHA-256 de los bytes del ledger. El registro original queda intacto en `tmp/phase3/evidence-calibration-v1/ledger.json`, ignorado por Git. El log de ejecución está en `tmp/evidence-preparation/live-run.log`. No hay `result.json` y el bloqueo se retiró al finalizar.

La auditoría local reconstruyó corpus, revisión, ledger de embeddings, caso, petición y huella aprobada: coinciden. No se calculan métricas con un caso parcial. No hay evidencia para comparar modelos, medir abstención o afirmar que falla la calidad del modelo.

## Causa no determinada y corrección local

El transporte original ocultaba todos los errores bajo una categoría genérica y no guardaba estado HTTP, etapa del fallo, latencia o tokens cuando fallaba. Por ello no se puede distinguir red, autenticación, disponibilidad del modelo, rechazo del proveedor, formato o persistencia. Tampoco se puede confirmar que el proveedor recibiera o facturara la petición: la reserva se escribe antes del envío. No se ha repetido una petición para averiguarlo.

Se corrige localmente esa falta de diagnóstico: los intentos futuros podrán guardar estado HTTP si existe, latencia si se inició el envío y categorías seguras como error de red, HTTP, persistencia, formato, respuesta incompleta o tokens inesperados. Se conserva el mensaje público genérico y no se guardan cuerpos HTTP, claves ni mensajes internos sensibles. No se añade información retrospectiva inventada al ledger original.

La corrección tiene cuatro pruebas nuevas, incluidas respuestas HTTP 400/401/403/404/429/500 simuladas, errores de red, JSON inválido y fallo de persistencia. Las 19 pruebas del transporte y las 163 del harness completo pasan sin red. No se repiten las suites de aplicación porque no cambia el código de producto; las 826 pruebas y compilación del backend pertenecen a la preparación previa.

## Estado y siguiente paso

D3 sigue abierta. El chat, el modelo e índice activos y `main` no se modifican; sin reindexación, publicación o despliegue. El [plan histórico](../../../tools/embedding-eval/results/evidence-calibration-v1.plan.json) se conserva como evidencia de lo autorizado. La corrección de diagnóstico cambia la huella ejecutable: no permite reutilizar su aprobación.

Antes de un nuevo ensayo habrá que preparar una comprobación diagnóstica acotada, con plan, destino de registro y autorización propios. Primero se deberá identificar el tipo de fallo; solo después proponer otra evaluación de calidad. No se solicita ahora una repetición automática de los 64 casos.
