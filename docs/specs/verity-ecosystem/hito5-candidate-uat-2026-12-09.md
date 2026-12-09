# V2-05 · Pruebas de uso locales de la candidata, 9 de diciembre de 2026

Código de partida: `6a8694dfef4e027d99dfed09f21ab4560e224766`, rama `integration/verity-ecosystem`, con [CI 11/11 correcta](https://github.com/David-LS-Bilbao/verity-news-TFM/actions/runs/48271117356). La primera ronda no modificó código; la corrección posterior de V2-UAT-01 y su repetición se documentan al final. Las sesiones UAT utilizaron Firebase `verity-news-staging-768c7`, PostgreSQL desechable en memoria y noticias/medios ficticios. La generación, ingestas y trabajos automáticos estuvieron desactivados. No hubo despliegue, migración de V1 ni gasto de IA.

## Preparación segura

Se encontró una sesión UAT del 26 de noviembre que indicaba `ready` aunque su proceso ya no existía y los puertos de aplicación estaban libres. Se verificó el marcador de propiedad, el proyecto staging y la identidad de las tres cuentas temporales; se eliminaron esas tres cuentas propias. Se retiraron únicamente los dos contenedores PostgreSQL con etiqueta `verity-v2-uat` y sus dos marcadores de sesión. El resto de `tmp/` quedó intacto. Un primer intento de la cadena se detuvo en `locks`, sin crear recursos: persistía un directorio de lock MBA vacío de aquella fecha. Tras verificar que era un directorio normal, vacío y huérfano, se retiró y se repitió la ejecución.

## Cadena real aislada

`node --env-file=backend/.env.local tools/ci/ecosystem.cjs run` terminó `passed`, con limpieza `completed`. Usó tres cuentas efímeras nuevas de Firebase, dos bases nuevas, las dos API y Next reales y Chromium. Comprobó denegaciones anónimas y de lectores, perfil y favoritos por cuenta, proyección privada del análisis, sesión/admin y las cuatro vistas agregadas de Observer, lectura MBA sin escrituras, login/recarga/logout A→B→admin, revocación y cuenta deshabilitada, y continuidad de noticias y Observer parcial al detener MBA. La base MBA permaneció igual. Verity registró 114 solicitudes de autenticación y MBA 22; **cero salidas bloqueadas y cero intentos de proveedores ajenos a autenticación** en esta cadena. Las tres cuentas y recursos propios se eliminaron al finalizar. Este resultado acredita integración técnica, no aceptación humana ni calidad RAG/editorial.

## Sesión de interfaz para revisión

`node --env-file=backend/.env.local tools/uat/local.cjs start --offline-ai` abrió una sesión nueva con aplicación en `http://127.0.0.1:3164/` y accesos temporales en `http://127.0.0.1:3166/`. El lanzador informó cero llamadas pagadas al arrancar. Se marcó un único análisis ficticio guardado con `promptVersion: 1.3.1-uat` en la base desechable, para comprobar el aviso frente a la versión activa 1.3.2. No es una nueva evaluación editorial ni altera los resultados archivados.

En Chromium, el recorrido enfocado pasó **13/13**: portada invitada y fuente original en otra pestaña, aviso de inicio de sesión en detalle, catálogo MBA por país, login FREE, aviso «Análisis anterior» y acción «Actualizar análisis», logout, login PREMIUM sin datos de FREE en perfil ni almacenamiento local, logout, login administrador, página Observer y logout. La prueba móvil a 390 × 844 pasó **2/2**: abrir/cerrar menú con Escape y retorno de foco, y lectura del catálogo MBA.

### Actualización con IA desactivada

Al pulsar «Actualizar análisis» como FREE, la interfaz mostró «No se pudo actualizar el análisis. Inténtalo de nuevo.» y conservó «Análisis anterior». El JSON guardado del artículo ficticio fue idéntico antes y después. Los contadores del backend Verity mostraron **0 peticiones de embeddings y 0 de generación**, y MBA también 0. Una aserción adicional que exigía cero *intentos* de salida falló: el guard de red de Verity registró **1 intento bloqueado**. El flujo de código llama al extractor de metadatos cuando falta imagen antes de llegar al cliente de IA; el destino exacto no se guardó en la evidencia saneada, por lo que esa atribución es una inferencia de código. La solicitud no salió del proceso y no consumió presupuesto. Se abrió **V2-UAT-01**, prioridad P2, para impedir trabajo de extracción/metadata innecesario cuando la generación de análisis está deshabilitada. El comportamiento de error y conservación de datos sí pasó.

## Estado y puertas

La primera ronda automatizada concluyó sin fallos de permisos, aislamiento o navegación observados. David comunicó después que había finalizado su análisis visual, sin detallar hallazgos ni expresar todavía una aceptación explícita de la candidata. El lanzador confirmó `uat-stopped` con `cleanup: completed`. **La aceptación humana de la candidata sigue pendiente de registrar.** Antes de etiquetar `rc.N` siguen pendientes la revisión final de artefacto/configuración y las puertas de RAG, retención y gasto recogidas en [V2-05](hito5-release-readiness.md).

## Cierre técnico local de V2-UAT-01

El caso de uso de análisis conserva la lectura del resultado guardado con IA desactivada, pero ahora devuelve `AI_DISABLED` (503) **antes de extraer contenido, consultar metadatos o llamar al modelo**. La política de arranque `VERITY_AI_ENABLED` se inyecta desde el contenedor de dependencias. La regresión dirigida comprueba la lectura del análisis previo, el rechazo de la actualización y de un análisis nuevo, la conservación del análisis y cero invocaciones a Jina, al extractor de metadatos y a Gemini. Pasaron **11/11 pruebas dirigidas**, TypeScript y **1.802/1.802 pruebas** de la suite backend.

Se abrió una segunda sesión UAT `--offline-ai` con cuentas y bases nuevas, se marcó de nuevo el mismo artículo ficticio como `1.3.1-uat` y se repitió el flujo en Chromium. Pasaron **4/4**: login FREE, aviso de versión anterior, error de actualización con JSON guardado idéntico y **0 intentos de salida bloqueados, 0 embeddings y 0 generaciones**. El lanzador terminó con `cleanup: completed`; la segunda sesión está cerrada. V2-UAT-01 queda **corregida y validada técnicamente en local**. La CI del commit que incorpora esta corrección se verifica por separado; esta prueba no representa aceptación humana ni autoriza IA de pago.
