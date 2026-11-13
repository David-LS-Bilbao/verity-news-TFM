# Ensayo actual de evidencia con presupuesto compartido

Los nuevos ejecutores no reutilizan permisos ni resultados históricos. `plan` es local y no llama al proveedor; cada plan incorpora hashes de código, solicitud y política de presupuesto. No cambia el chat, índice ni modelo de la aplicación.

1. Revisar `node tools/embedding-eval/evidence-diagnostic-v2.cjs plan` e inicializar una vez el presupuesto acumulado según `tools/test-budget/README.md`.
2. Ejecutar el diagnóstico únicamente con el hash actual revisado:

```powershell
node tools/embedding-eval/evidence-diagnostic-v2.cjs apply --approved-plan HASH_ACTUAL --budget-usd 0.002 --total-budget-eur 4.00
```

Máximo una propuesta Gemini 2.5 Flash-Lite, sin verificación ni reintentos. El límite por ejecución sigue siendo 0,002 USD, con reserva máxima 1229 microsUSD (1537 microsEUR). No se llama a herramientas, grounding o caché. La clave solo se toma del entorno del proceso al aplicar.

El resultado conserva exclusivamente contadores escalares conocidos y motivos de rechazo. Inspecciona el uso antes de validar el contrato exterior, sin registrar texto generado ni campos arbitrarios. No relaja el rechazo actual de thinking inesperado o contadores fuera de los límites. TD-RAG001 permanece pendiente hasta disponer del diagnóstico real y revisar su evidencia.

3. Solo si el diagnóstico actual queda aceptado, revisar el plan de calibración:

```powershell
node tools/embedding-eval/evidence-calibration-v2.cjs plan
node tools/embedding-eval/evidence-calibration-v2.cjs apply --approved-plan HASH_ACTUAL --budget-usd 0.20 --total-budget-eur 4.00
```

Son 64 casos exclusivamente de calibración: máximo 128 peticiones, 0,20 USD por ejecución y 196736 microsEUR reservados como máximo. La selección continúa en `null`; superar estos umbrales solo permite revisión posterior, no activa un modelo ni migra el índice. No puntúa preguntas reservadas de validación.

Ambos ensayos comparten el mismo máximo acumulado de 4 EUR entre procesos y planes. Persisten una reserva antes de cada llamada, además del ledger USD del protocolo original. No hay reintentos ni recuperación automática. Cada directorio `tmp/phase3/evidence-v2-eur4/{tipo}-{hash}` se crea exclusivamente una vez: una ejecución parcial exige revisión, no borrado para repetir. Cualquier cambio de código altera los hashes y requiere revisar el nuevo plan. Resultados anteriores y corpus reservados permanecen intactos.

Comprobación local sin red:

```powershell
node --test tests/harness/test-budget.test.cjs tests/harness/evidence-budget-v2.test.cjs
```
