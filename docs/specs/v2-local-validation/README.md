# Verity News V2: validación integral en local

Estado: fases 0 y 1 cerradas; fase 2 en curso, con ingesta directa y matriz de feeds verificadas pero cierre pendiente por categorías compartidas y frescura. Rama de trabajo: `v2/local-validation`, creada desde `integration/verity-ecosystem` en `23a0f74565b59ffdf2d1f92b4f2fca001f9f6f39` el 9 de diciembre de 2026. La revisión visual anterior fue declarada conforme por David, pero se realizó con datos de prueba y no acredita la nueva campaña con RSS y modelos reales.

## Objetivo

Verificar en local que Verity News, Media Bias Atlas (MBA) y AI Observer funcionan integrados con el catálogo RSS completo, noticias y medios reales, seguridad efectiva y una experiencia especialmente cuidada en móviles. La aceptación corresponde al código y a los datos evaluados en esta campaña; no se hereda de pruebas sintéticas o de otro SHA.

Este expediente no incluye staging remoto, acceso al VPS, sustitución de V1, migraciones productivas, etiquetas de entrega ni despliegue. La V1 existente y `main` permanecen fuera del trabajo de esta rama.

## Documentos de trabajo

1. [plan.md](plan.md): fases 0-10, orden, puertas y evidencias.
2. [acceptance.md](acceptance.md): criterios de cierre, roles, fuentes, IA y dispositivos.
3. [test-protocol.md](test-protocol.md): diseño de pruebas reales, seguridad, coste y registro de resultados.
4. [Cierre de fase 0](phase0-closeout.md): aprobación del plan, rama y revisión documental.
5. [Cierre de fase 1](phase1-closeout.md): entorno integrado y aislado.
6. [Avance de fase 2](phase2-progress.md) y [matriz feed por feed](phase2-feed-matrix.csv): RSS reales, bases aisladas, extracción y pendientes.
7. [AGENTS.md](../../../AGENTS.md): reglas generales y guía de esta rama para agentes.

Fuentes anteriores que conservan valor y límites propios: [especificación del ecosistema](../verity-ecosystem/spec.md), [matriz AC01-AC14](../verity-ecosystem/v2-acceptance-matrix.md), [metodología de análisis](../../architecture/METODOLOGIA_ANALISIS_IA.md), [presupuesto acumulado](../verity-ecosystem/hito5-global-ai-budget.md), [UAT del 9 de diciembre](../verity-ecosystem/hito5-candidate-uat-2026-12-09.md) y [deuda técnica](../verity-ecosystem/technical-debt.md).

## Forma de avanzar

- Comprobar estado de Git, SHA, destinos, propietarios de bases y límites de coste antes de cada lote.
- Ejecutar una fase pequeña y registrar entradas, comandos, resultados reales, incidencias y alcance de la evidencia.
- Corregir fallos reproducidos y repetir sus pruebas antes de avanzar. Nunca transformar un fallo externo de RSS en un resultado inventado.
- Las llamadas de IA se mantienen cerradas hasta diseñar un lote que quepa en el presupuesto acumulado, con perfiles y tarifas vigentes verificados.
- Documentar la revisión de David y cerrar la candidata local solo cuando los criterios de [acceptance.md](acceptance.md) se cumplan.

Los comandos de los runbooks existentes son referencias, no autorizaciones de ejecución. Las pruebas de base de datos usan destinos nuevos o expresamente aislados. No consultar el contenido de `.env` ni registrar claves, tokens, datos personales o artículos completos protegidos.
