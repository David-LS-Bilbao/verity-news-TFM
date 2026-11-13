# Protocolo V3: salida facturable conjunta

El diagnóstico V2 del 13-11-2026 observó prompt=449, candidates=36, thoughts=2 y total=487 con thinkingBudget=0. Su rechazo y sus archivos permanecen intactos. La V3 cambia explícitamente la política de contabilidad; no reclasifica el resultado anterior ni presupone calidad de la respuesta.

## Justificación

La guía oficial de generateContent indica que el presupuesto de razonamiento puede desbordarse o quedar por debajo de lo pedido. La ficha oficial de Flash-Lite reconoce adherencia inconsistente. Por tanto, thinkingBudget=0 es una solicitud de comportamiento, no la garantía usada para reservar coste. La guía define maxOutputTokens como máximo conjunto de razonamiento y respuesta, aplicado por la infraestructura. La API define totalTokenCount como suma de prompt, prompts de herramientas, razonamiento y candidatos. El precio de salida incluye razonamiento.

Fuentes primarias consultadas el 13-11-2026:

- https://ai.google.dev/gemini-api/docs/generate-content/thinking#token-limits (límite conjunto y apartado Thinking budgets).
- https://storage.googleapis.com/deepmind-media/Model-Cards/Gemini-2-5-Flash-Lite-Model-Card.pdf (página 5, Known Limitations).
- https://ai.google.dev/api/generate-content (UsageMetadata).
- https://ai.google.dev/gemini-api/docs/pricing#gemini-2.5-flash-lite (Standard).

## Contrato

Prompt, candidatos y total son enteros seguros no negativos obligatorios. Thoughts puede faltar y entonces equivale a cero; presente debe ser entero seguro no negativo, nunca null. Herramientas y caché deben faltar o ser exactamente cero. Se exige prompt<=8192, candidates+thoughts<=1024, total=prompt+candidates+thoughts y total<=9216. No hay tolerancia aritmética ni excepciones basadas en los dos tokens observados. La presencia de thoughts positivos registra thinking_budget_zero_drift sin descartarlos del coste. El resto de validaciones de JSON, STOP, partes, evidencia literal, reserva previa, límite por ejecución y no reintentos continúa.

Reserva máxima inalterada: ceil(8192*0,10 +1024*0,40)=1229 microsUSD, convertidos conservadoramente a 1537 microsEUR. El presupuesto acumulado canónico de 4 EUR conserva la reserva V2 anterior y no se reinicializa. No se devuelve automáticamente saldo por observaciones de uso menores o fallos.

## Ejecución revisada

```powershell
node tools/embedding-eval/evidence-diagnostic-v3.cjs plan
node tools/embedding-eval/evidence-diagnostic-v3.cjs apply --approved-plan HASH_ACTUAL --budget-usd 0.002 --total-budget-eur 4.00
```

Una propuesta nueva, sin verificación ni reintentos. Un diagnóstico V2 o un diagnóstico rechazado no habilita V3. Solo si el diagnóstico V3 actual supera todos los contratos:

```powershell
node tools/embedding-eval/evidence-calibration-v3.cjs plan
node tools/embedding-eval/evidence-calibration-v3.cjs apply --approved-plan HASH_ACTUAL --budget-usd 0.20 --total-budget-eur 4.00
```

Máximo 64 casos de calibración/128 llamadas, sin puntuar el conjunto reservado ni activar modelo/índice. Los resultados nuevos se escriben exclusivamente una vez en tmp/phase3/evidence-v3-eur4/{tipo}-{hash}. Los hashes incorporan archivos V3, archivos reutilizados y política. Revisar de nuevo el plan si cambia el código. Un resultado contablemente válido no acredita eficacia: la calidad depende de la calibración y revisión posteriores. TD-RAG001 no se cierra únicamente por tests simulados.
