# V2-05 · Compatibilidad de la evidencia RAG de Hito 3

Fecha: 30 de noviembre de 2026. Base publicada examinada: `67d55ba` de `integration/verity-ecosystem`. Esta auditoría es local, de solo lectura respecto a los resultados de Hito 3 y sin llamadas a proveedores. [Resultado original de Hito 3](hito3-closure.md) · [Resumen saneado de la cualificación](../../../tools/embedding-eval/results/qualification-v2.summary.json).

## Discrepancia y causa

El plan cualificado conserva el hash `b4679c23362eb5f1c8871a55d15921287ccdf45c2f461f3a9c2600fc15c21c83`. Al calcular el plan sobre la base actual, el hash es `a2979469df5ef15fd76880d01222cbf61ae39ffb5c292c602c8690d47d29ca07`. Los metadatos y los 22 nombres del manifiesto coinciden. **Veintiún archivos conservan sus bytes exactos**.

El único archivo distinto es `backend/src/domain/errors/domain.error.ts`. El cambio añade la clase `AnalysisInProgressError`, usada por la actualización concurrente del análisis editorial. Al retirar únicamente esa declaración exacta, el archivo resultante tiene la huella histórica `731525a3d3023996313d41b0c29dbf7ccc31f6bb69c6d393de45b7e56946702a` y coincide byte a byte con el original de Hito 3. La clase existente `ValidationError`, importada por `answer-from-evidence.usecase.ts`, conserva su implementación. El código del índice, gateway, adaptadores de evidencia, caso de respuesta y recetas cualificadas no cambió. El descriptor sigue siendo Gemini Embedding 001, 768 dimensiones, L2 y namespace `9d45054381772042006f1052ab96dc3f6175a4bb1875eaac2461b3192c10ee86`.

## Verificación reproducible

`node tools/ci/qualification-compatibility-v2.cjs check` compara el resumen saneado e inmutable de Hito 3 con todos los archivos actuales del manifiesto, comprueba que la única diferencia sea la clase anterior y verifica descriptor y namespace. Pasaron **4/4 pruebas dirigidas**, incluida la denegación ante cualquier cambio adicional del archivo de errores, de otra fuente cualificada o del resumen original. El test verifica asimismo que `qualification-replay-v2.approved(...)` **sigue rechazando** el plan antiguo en el árbol actual. El verificador no altera el guard ni abre el conjunto reservado. La ejecución conjunta con las regresiones sintéticas de cualificación completó **39/39 pruebas**, sin llamadas externas.

**Conclusión:** la variación del hash procede exclusivamente de una adición ajena al comportamiento RAG cualificado. La evaluación de Hito 3 conserva su valor como evidencia histórica compatible para el código RAG que no cambió. No hace falta repetir llamadas pagadas solo para explicar esta diferencia. El hash actual no se presenta como un plan que haya superado una nueva cualificación, ni esta auditoría equivale a un replay SQL sobre la rama actual o a aprobación de producción.

## Puertas siguientes de la candidata

Antes de fijar `v2.0.0-rc.N`, repetir esta comprobación si cambian fuentes del manifiesto, registrar la decisión de compatibilidad en la revisión de la candidata y completar los gates de integración, cobertura, CI, permisos, costes y deuda aplicables. Si se exige replay SQL en el árbol actual, preparar una ruta aislada que conserve esta comprobación estricta y use solo vectores guardados, sin reabrir la autorización de generación. Si cambia el comportamiento RAG o su descriptor, habrá que diseñar una cualificación nueva con corpus y presupuesto autorizados por separado.

## Estado de CI de la base publicada

La ejecución [45877986424](https://github.com/David-LS-Bilbao/verity-news-TFM/actions/runs/45877986424) del commit base 67d55ba falló en tres jobs: arnés, smoke de navegador e integración de base Verity. Las causas comprobadas son: dependencias del frontend ausentes en el job del arnés; un endpoint Docker simulado específico de Windows; cuatro pruebas de calibración que requieren un archivo privado ignorado por Git; un nombre antiguo del botón de invitado; y dos expectativas de búsqueda semántica anónima contrarias a la autorización actual. Se ajustaron localmente la instalación del job, las pruebas y el contrato de búsqueda. Las cuatro pruebas de calibración histórica se ejecutan con el archivo local y figuran como omitidas cuando ese archivo no está disponible en CI; la evidencia histórica publicada no se modifica.

Los ensayos dirigidos de esos cuatro módulos del arnés pasaron 59/59 en Windows con el archivo histórico presente. El arnés completo registró 657 pruebas superadas y una fallida porque ya existía el bloqueo local de integración de Verity, creado el 26 de noviembre. Se conservó ese bloqueo para no interferir con otra sesión. **La CI remota de las correcciones sigue pendiente de una nueva ejecución**; el commit 67d55ba no se considera verde.