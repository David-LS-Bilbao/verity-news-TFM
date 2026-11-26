# Pruebas de uso del Hito 4 · 24 y 26 de noviembre de 2026

La ronda de interfaz de V2-04 está verificada en Chromium y David la aceptó el 24 de noviembre de 2026. El 26 de noviembre se cargó la compilación que incorpora la política de caché por versión y se repitió el recorrido afectado. [Matriz de aceptación](v2-acceptance-matrix.md) · [Roadmap](roadmap-v2.0.md).

## Entorno

- Rama `integration/verity-ecosystem`, base `cc79a0c` más cambios locales. Chromium 145, escritorio de 1.440 × 1.000 y vista móvil de 390 × 844. La prueba de móvil se hizo con un navegador de escritorio.
- Dos bases aisladas en memoria, tres cuentas temporales de Firebase de staging y 36 entradas sintéticas. Se cargaron dos ejemplos identificados de archivo con análisis 1.3.2 de Economía y Revuelta para comprobar la caché desde la interfaz.
- Generación e ingesta deshabilitadas. Cero llamadas de IA y reserva acumulada de 3,196341 € del máximo de 4 €, con 0,803659 € disponibles.

## Recorridos ejecutados

| Área | Evidencia |
| --- | --- |
| Invitado y noticias | Portada, tema, historial y retorno. Un clic abre el medio en otra pestaña con el destino simulado. Verity conserva el aviso. Enlace profundo con `analyze=true` y acciones privadas sin sesión comprobados. |
| Medios y móvil | Filtros, comparación de 6 y 2 análisis, fechas parciales, país vacío y retorno con filtros. Navegación con teclado en escritorio y vista móvil. Pasaron 13/14 en la primera ronda y se corrigió el fallo de foco del menú móvil. La repetición de foco y recuperación de MBA pasó 2/2. |
| Identidad y roles | Inicio real con FREE, PREMIUM y administrador en staging. Favorito persistente al recargar. Cambio FREE → invitado → PREMIUM en la misma pestaña sin arrastre de perfil ni favorito. Cinco endpoints de Observer con 403 para cada lector y 200 para administrador. |
| Análisis guardado | Invitado ve solo metadatos. FREE recibe el resultado estándar de caché y conserva el desbloqueo al recargar. PREMIUM ve citas, límites y riesgos después de recargar. El JSON guardado es idéntico después de las lecturas. |
| Muro de pago y cuota | El caso sintético de pago devuelve 422 y libera la reserva personal. En FREE, a 499/500 análisis, dos solicitudes simultáneas producen un 200 y un 429, con un solo consumo y aviso en español. Simular el mes anterior comprueba que el nuevo periodo vuelve a permitir el análisis. |
| Búsqueda y chat | La búsqueda por texto encuentra el artículo de archivo en la API real. FREE ve la indicación de acceso PREMIUM. Con el proveedor desactivado, PREMIUM recibe 503 y puede volver a preguntar, con su cuota liberada. Respuesta y abstención se comprobaron con dos respuestas simuladas. El botón «Enviar pregunta» tiene nombre accesible y el envío con Enter funciona. |
| Recuperación | Perfil 500 simulado y «Reintentar» recupera HTTP 200 de la API real. Catálogo MBA 503 simulado permite volver a Noticias y seguir leyendo. Al retirar el fallo, «Volver a intentar» recupera los medios. |
| AI Observer | Pasaron cinco comprobaciones en la repetición. Ambas fuentes reales responden. Con caída simulada de MBA, Verity sigue visible, el resumen identifica el alcance parcial y muestra «Dato no disponible» para tokens y coste cuando faltan mediciones. Las pruebas dirigidas cubren los ceros medidos. |

La primera ronda prolongada agotó el límite general de 300 peticiones en 15 minutos. Para la repetición se renovó la sesión desechable y se usaron grupos reducidos. El 429 general se registra por separado del 429 de cuota personal comprobado después con 499/500 análisis.

## Correcciones y verificación

- El menú móvil devuelve el foco a «Abrir menú» al cerrarse con Escape. Se verificó también el confinamiento del foco con Tab y Mayús+Tab.
- AI Observer indica la cobertura de agregados parciales y distingue ceros medidos de valores ausentes.
- El aviso de cuota mensual se muestra en español y el botón de envío del chat tiene nombre accesible.
- El lanzador local permite desactivar la IA y rechaza claves o presupuesto de RAG en esa modalidad.

Pasaron 21 pruebas dirigidas de portada y menú, 13 de detalle y recuperación de perfil, 58 de Observer y 24 del lanzador de UAT. TypeScript y la compilación del frontend terminaron correctamente.

La evidencia saneada está en `tmp/uat-use-20261124/`. Los informes principales son `guest-mba/resultados.json`, `guest-mba/regresion-foco-y-noticias.json`, `identities/result.json`, `identities/observer-recheck.json`, `analysis/analysis.json` y `analysis/analysis-recheck.json`. Las capturas y los registros se mantienen fuera de Git.

## Aceptación de la ronda local y pendientes de cierre

El 24 de noviembre de 2026 David confirmó en el chat del proyecto su aceptación de la ronda de uso descrita en este informe. El guion se conserva para repetir los recorridos afectados por cambios posteriores.

Entrar por [Accesos de pruebas](http://127.0.0.1:3166/) y cerrar sesión al cambiar de cuenta.

1. En vista móvil del navegador, abrir el menú con el teclado y cerrarlo con Escape. Como invitado, abrir una noticia y volver a Verity.
2. Abrir el [ejemplo archivado de Economía](http://127.0.0.1:3164/news/f1400000-0000-4000-8000-000000000001) con FREE y PREMIUM. Solicitar el análisis guardado con cada cuenta y comparar las secciones.
3. Comparar Diario Norte y Revista Sur en [Explorador de medios](http://127.0.0.1:3164/medios?pais=ES). Abrir una ficha y comprobar el retorno.
4. Abrir Administración IA con la cuenta administradora y comprobar que ese acceso queda reservado al rol.

El resultado de las comprobaciones de caché posteriores está en la sección siguiente. La ronda conserva pendientes la calidad editorial y la prueba de RAG con generación sobre noticias reales. Las nuevas calibraciones se retoman con un historial más amplio de noticias. [Registro de deuda](technical-debt.md) · [Calibración 1.3.2](hito4-calibration-v132.md).

## Versionado de los análisis guardados

El adaptador de Gemini y el backend comparten el identificador activo `1.3.2`. Cuando cambie la receta principal del análisis, se actualizará ese identificador en la misma revisión. Los resultados nuevos guardan la versión con su análisis y fecha en el formato JSON existente. Los registros ya guardados conservan su fecha y sus datos de origen.

- Si el resultado visible corresponde a la versión activa, se presenta sin aviso. Si pertenece a otra versión, aparece «Análisis anterior». Si su versión se desconoce, aparece «Versión no registrada».
- El recálculo por cambio de versión requiere «Actualizar análisis». Las peticiones compatibles reutilizan el resultado con cero llamadas al proveedor. Se mantienen los controles de acceso, cuota personal y restricciones del medio. Una actualización de análisis se limita a ese flujo.
- Estándar y profundo se conservan por separado cuando coexisten. El resultado anterior se mantiene si falla la generación o el formato. El bloqueo por artículo en PostgreSQL evita que dos solicitudes simultáneas admitan dos generaciones.

Con PostgreSQL desechable se comprobaron la reutilización histórica sin proveedor, una sola generación simulada entre dos instancias del repositorio, la persistencia independiente de estándar y profundo, la liberación del bloqueo tras fallar y la conservación de los dos resultados cuando se actualiza la noticia por ingesta. El contenedor se retiró al terminar. La API y los componentes de interfaz cubren los tres estados, el botón explícito, la cuota, la proyección por rol y el estado de error. Gasto de IA de la verificación 0 €.

Validación sobre la rama de integración y su base cc79a0c. Vitest completó 1.794 pruebas de backend y 477 de frontend con margen de 20 segundos por prueba. TypeScript pasó en ambos módulos. El harness local con directorio temporal aislado completó 654 pruebas.

## Cierre de la carga integrada · 26 de noviembre de 2026

La sesión del 24 de noviembre se encontró detenida tras la hibernación del equipo. Sus dos contenedores PostgreSQL estaban parados y guardaban los datos en `tmpfs`, por lo que no había base que recuperar. Se retiraron las tres identidades efímeras propias de Firebase staging, los contenedores y los locks de esa sesión tras verificar propiedad y destino. Se arrancó una sesión local nueva en `http://127.0.0.1:3164/`, con accesos temporales en `http://127.0.0.1:3166/`, IA e ingestas desactivadas. El VPS y V1 no se tocaron.

La cualificación RAG anterior depende de un hash de fuentes que ha cambiado con el trabajo de Hito 4. El lanzador usa ahora el sembrado sintético mínimo de la cadena de integración cuando arranca en modo `--offline-ai`; no reproduce vectores cualificados ni declara búsqueda semántica verificada en esta nueva sesión. Se añadieron los dos análisis archivados ya revisados y dos copias locales marcadas como prueba para simular versión activa `1.3.2` y anterior `1.3.1-uat`. El registro archivado original conserva la versión sin documentar. Ningún caso se presenta como una nueva evaluación editorial.

En Chromium pasaron **8/8 comprobaciones integradas**:

1. Invitado sin análisis ni estado de versión.
2. Versión actual sin aviso.
3. Versión no registrada con aviso.
4. Versión anterior reutilizada y señalada.
5. Actualización explícita `refresh: true` en modo profundo: el proveedor deshabilitado devolvió 503 y se conservó el análisis guardado.
6. FREE sin secciones profundas.
7. Acceso directo con botón de desbloqueo del resultado guardado.
8. Cero peticiones pagadas, reserva intacta y tres registros de prueba sin mutaciones inesperadas.

La evidencia saneada está en `tmp/uat/version-ui-20261126.result.json`. El lanzador pasó además **4/4 pruebas dirigidas**.

La actualización exitosa está cubierta por las pruebas de componente de `frontend/tests/app/news-detail-premium.spec.tsx` y la persistencia y concurrencia por el ensayo en PostgreSQL aislado de `tmp/analysis-prompt-version/result.json`. No se generó un análisis nuevo con un modelo real en esta sesión offline. La reserva acumulada de la campaña sigue en 3,196341 € de 4 €; gasto de esta repetición 0 €. El cierre técnico local de V2-04 se refiere a la interfaz y al versionado cargado; la revisión editorial y las nuevas calibraciones siguen aplazadas por decisión de David hasta contar con más historial de noticias. La candidata V2-05 requiere su propia revisión del alcance, deuda y artefactos.

Antes de consolidar el lote local el 26 de noviembre se repitieron las suites completas: backend **1.794/1.794**, frontend **477/477** y MBA backend **287/287**; TypeScript pasó en los cuatro módulos. La compilación de Next.js utilizada en la sesión local terminó correctamente. Se verificaron 179 enlaces relativos en 22 documentos modificados de la especificación, sin destinos ausentes. Las pruebas de integración DB, cobertura y CI remoto se reservaron para los gates de la candidata, no se infieren de estas suites.
