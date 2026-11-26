# Hito 4: sesión manual local

**Sesión vigente desde el 24 de noviembre.** [Accesos de pruebas](http://127.0.0.1:3166/) · [Aplicación local](http://127.0.0.1:3164/). Cuentas renovadas, IA e ingestas desactivadas y dos ejemplos de archivo identificados para comprobar la caché. David aceptó la ronda de interfaz local el 24 de noviembre. [Pruebas de interfaz del 24 de noviembre](hito4-ui-validation.md).

Fecha de apertura:14 de noviembre de2026 (Europe/Madrid). Aplicación: http://127.0.0.1:3164/ . Accesos de pruebas: http://127.0.0.1:3166/ .

La página de accesos muestra tres cuentas temporales de Firebase staging (lector FREE, lector PREMIUM y administrador). Sus contraseñas se conservan en memoria y se muestran únicamente en esa página local, no en documentos o logs. Usar estas cuentas, sin introducir datos personales reales.

Entorno: proyecto Docker verity-v2-uat, dos PostgreSQL nuevos desechables en55432/55433 y APIs en3160/3162. Se mantienen los locks para impedir que CI u otro ensayo reutilice los puertos mientras dure la sesión. La aplicación sigue en ejecución hasta finalizarla.

Datos:36noticias ficticias;32con vectores ya obtenidos y64vectores reutilizados sin nuevas llamadas. Los análisis precargados están etiquetados como sintéticos; no se presentan como resultados reales de análisis. MBA conserva su catálogo y muestras sintéticas. La reutilización del corpus ya consumido es exclusivamente para desarrollo/uso manual, no una nueva validación independiente ni una modificación de los resultados de Hito3.

Búsqueda y chat de artículo: activos con los modelos RAG cualificados, el presupuesto canónico acumulado de4EUR y la atribución Observer por petición. El arranque no consume IA. Ingestas, jobs, nuevas generaciones de análisis, chat general y análisis IA de MBA permanecen desactivados en esta primera ronda. Solo se permiten externamente Firebase Auth y los dos endpoints RAG; el proveedor legacy y Jina quedan bloqueados. No es una configuración productiva.

Primer recorrido: abrir accesos, iniciar como lectorFREE, revisar noticias/detalle/favoritos y formular una pregunta de artículo; cerrar sesión y repetir con PREMIUM; finalmente usar administrador para Observer. Continuar con el guion de v2-acceptance-matrix.md y registrar esperado/real, rol y dispositivo. La aceptación humana no se deduce del arranque ni de health200.

Para consultar: node tools/uat/local.cjs status . Para finalizar y retirar únicamente sus recursos: botón de la página local o node tools/uat/local.cjs stop . Al cerrar se eliminan las tres identidades propias y los contenedores desechables; no se conservan cambios manuales de esa base en memoria.

main y el VPS no se modifican. Las herramientas locales nuevas quedan para revisión, sin commit en esta tanda.

## Corrección de navegación durante la prueba

El menú de escritorio se mostraba contraído y los accesos a MBA y Observer quedaban después de los temas y otras herramientas. Se abre ahora desplegado y coloca primero «Explorador de medios» (/medios) y, solo con permiso administrativo confirmado, «Administración IA» (/admin/ai-usage). Ambos enlaces conservan nombre accesible al contraer el menú; también aparecen al principio en móvil. Administración IA es AI Observer, no un panel general de gestión de usuarios o contenidos.

Diagnóstico real en la sesión del 14 de noviembre: cuentas efímeras propias de staging; lector rechazado con403 y administrador reconocido con200 tanto en /api/admin/session como en /api/internal/ai-usage/session. No se modificaron permisos ni cuentas existentes. No se inspeccionó la sesión del navegador del usuario.

Verificación de esta corrección:7/7 pruebas de Sidebar y TypeScript sin errores. La actualización del entorno requiere reiniciar esta sesión desechable; el usuario ha autorizado renovar las cuentas y descartar sus cambios de prueba. Tras el reinicio debe cerrar la sesión anterior y usar los accesos temporales nuevos de3166.

Actualización aplicada: sesión anterior retirada y nueva sesión lista en las mismas direcciones, con cuentas renovadas. Navegador Chromium real en modo automatizado:6 comprobaciones superadas (navegación de lector y administrador en escritorio, apertura de Medios con ambos roles, apertura de Observer como administrador y navegación móvil con cierre del menú). Identidad adicional de comprobación creada y eliminada con verificación de propiedad; también se retiró su perfil de la base desechable. Capturas de escritorio y móvil revisadas. Estas comprobaciones no sustituyen la aceptación humana.

Compilación de producción completada por el lanzador; TypeScript sin errores; lint de los dos archivos modificados sin errores, con5 advertencias preexistentes por imágenes HTML. Presupuesto canónico sin variación:601147 microEUR reservados y3398853 microEUR disponibles; ninguna llamada IA de estas comprobaciones. El VPS y main siguen intactos. Cambios locales sin commit.

## Modo invitado: implementación y comprobación local

El14 de noviembre David confirmó que FREE y PREMIUM no acceden a Observer. Esta comprobación humana cubre esa tarea concreta, no la aceptación de toda la candidata. Después aprobó separar invitado sin sesión de cuenta FREE autenticada.

Implementación local sobre cc79a0c, sin commit: portada y temas públicos sin redirección al login; aviso de invitado; botón «Continuar como invitado» en login; lectura MBA pública; detalle público limitado a título, descripción, fuente, fecha y enlace original. No se crea una identidad anónima de Firebase. Favoritos, ubicación personal, preferencias e IA requieren sesión. La búsqueda en la interfaz solicita registro en esta ronda. El DTO anónimo oculta cuerpo completo y análisis; las restricciones PAYWALLED/RESTRICTED se respetan también en la búsqueda semántica autenticada.

Correcciones de servidor: búsqueda semántica y descubrimiento IA de fuentes requieren autenticación; inspección/limpieza de caché exige administración. El cliente de descubrimiento adjunta token vigente en cada llamada, incluida la alternativa provincial. Favoritos optimistas ligados a UID/artículo y respuestas tardías descartadas tras logout/cambio de cuenta. No se modificaron modelos, espacio vectorial, algoritmo RAG, cuotas ni archivos congelados de cualificación.

Evidencia ejecutada sobre el diff local:

- Frontend completo:57 archivos,442 pruebas superadas. Backend afectado:6 archivos,95 pruebas superadas. Harness local dirigido (sin arrancar DB/proveedores):22 pruebas superadas.
- TypeScript frontend/backend sin errores; build de producción completado por el lanzador; lint de archivos frontend afectados sin errores (16 advertencias previas, tras retirar un import de test que quedó sin uso); diff --check limpio.
- Chromium real, escritorio1440x1000 y móvil390x844:10 comprobaciones del recorrido invitado. Portada y36 noticias públicas, detalle mediante ?analyze=true sin generación, fuente original, temas personales y búsqueda con invitación al registro, Medios/país/detalle y regreso desde login. Capturas revisadas.
-16 peticiones reales sin sesión rechazadas con401: favoritos/local/perfil/consumo, chats/análisis, búsqueda semántica, descubrimiento/cache y administración, incluido el agregador Next. Hashes de todas las tablas de ambas bases idénticos antes/después del recorrido invitado;0 autenticaciones,0 embeddings y0 generaciones en sus contadores de salida; presupuesto sin variación.
- Firebase real, dos identidades efímeras adicionales propias: A guarda favorito → logout/invitado sin favorito ni correoA → B sin favoritoA y lista propia vacía → logout/invitado.4 comprobaciones superadas en un mismo navegador; identidades y datos propios retirados al terminar. Estos accesos Firebase no son consumo de IA.

Sesión desechable actualizada y encendida en las mismas direcciones, con las tres cuentas de prueba renovadas en3166. Abrir3164 en ventana privada para probar el invitado. Ninguna llamada IA de esta implementación; reserva canónica601147 microEUR y remanente3398853 microEUR de4EUR. Los datos sintéticos y las limitaciones de la primera ronda siguen vigentes. No hay cambios en main/VPS ni publicación.

Siguiente tarea humana: validar el recorrido invitado, después favoritos/perfil propios con FREE y PREMIUM, comprensión del lector MBA y revisión factual de los casos IA según el guion y presupuesto ya acordados. Registrar esperado/real y repetir las correcciones antes de cerrar Hito4. La aceptación humana del modo invitado queda pendiente.

## Ajuste tras revisión humana: lectura directa del invitado

David detectó la fricción de dos clics (tarjeta → detalle público → medio). Se cambia el destino principal del invitado: título e imagen, y una acción explícita «Leer en el medio», abren la URL original segura en otra pestaña. Verity conserva su contexto y el banner con el texto solicitado. «Analizar con IA» lleva al inicio de sesión como acción separada. El aviso permanece en Verity; no se inyecta contenido en webs ajenas. Usuarios con sesión mantienen el detalle interno. URLs originales ausentes/inseguras conservan el destino interno y no ofrecen un enlace externo inseguro. /news/:id sigue sirviendo como enlace profundo público.

Verificación de este ajuste:32/32 pruebas dirigidas (tarjeta, portada, detalle FREE/PREMIUM y búsqueda), TypeScript frontend correcto; lint de cuatro archivos sin errores, con8 advertencias anteriores. Compilación de producción y arranque local correctos. Chromium real en escritorio/móvil:4/4 comprobaciones de clic único → pestaña con URL original, conservación de Verity/banner y acceso separado al login; capturas revisadas. Destino externo interceptado con una página sintética: las noticias de UAT usan dominios .invalid, no se afirma haber cargado noticias reales de terceros.0 peticiones a medios reales y0 llamadas IA; presupuesto acumulado intacto.

Sesión actualizada y cuentas temporales renovadas en3166. Cambios locales sin commit. Esta pasada no modifica prompts, proveedores ni backend y no reevalúa su calidad; las modificaciones ajenas que ya existían se conservaron. Siguiente comprobación humana: comodidad de lectura directa y distinción entre «Leer en el medio» y «Analizar con IA» antes de continuar el guion de Hito4.

## Seguimiento editorial real

David confirma que los cuatro recorridos funcionales de la ronda funcionan. La evaluación factual se abre aparte: [resultados reales y límites](hito4-real-sources-results.md). La sesión manual continúa con datos sintéticos; las12 generaciones editoriales reales se ejecutaron en clientes aislados y no se importaron como si fueran resultados del servidor manual. No se reinició ni se perdió esta sesión durante esa evaluación.


## Actualización: dos noticias reales en la sesión

La ronda posterior conserva las36 noticias sintéticas y añade dos de Guardian obtenidas de RSS real, con extracción Jina y análisis real standard/deep. Los detalles y las interrupciones del guion están en el [informe actualizado](hito4-real-sources-results.md); no se reetiquetan las noticias sintéticas como reales. Nuevos análisis generales y jobs siguen desactivados; la solicitud de estos dos resultados guardados usa caché. No se incorporaron a un índice real ni se certifica todavía búsqueda/chat de estas noticias.

Se corrigieron dos hallazgos de esta ronda: FREE recibía campos deep desde caché compartida y el agregador Observer rechazaba trazas saneadas con identificadoresnull. La primera corrección está verificada en las rutas del servidor con resultados reales y sin proveedores; la segunda conserva privacidad y suma53 pruebas de contrato/agregación. La sesión se recompila para cargarla y se renuevan las cuentas temporales de3166. Revisar los artículos con la cuenta FREE/PREMIUM nueva y Observer con administrador.

Comprobaciones offline de esta tanda: backend completo1621/1621, frontend completo452/452 antes del último ajuste Observer más53/53 dirigidas de éste; herramientas de fuentes/presupuesto82/82. TypeScript de backend/frontend correcto. No se declara nueva pasada E2E visual de estas dos noticias por esos resultados. Presupuesto acumulado reservado1034080microEUR, disponible2965920 de4EUR; estimaciones/reservas no son factura. Sin commit, publicación, cambios en main ni VPS.

Lecturas locales después de iniciar sesión:
- Standard meteorología: http://127.0.0.1:3164/news/9326173e-7ccd-4aef-b451-86b6f4e5b03b
- Deep, autoría de un relato y acusaciones IA: http://127.0.0.1:3164/news/bfef80dc-f6a4-4cc5-8cf2-e8fe12bd165e

Siguiente puerta humana: fidelidad del resumen, atribuciones, citas, límites y comprensión de las diferencias FREE/PREMIUM. Después: corpus público autorizado/congelado y validación independiente, cobertura de más medios y restricciones/errores, índice/RAG de noticias reales y deuda operativa antes de cerrar Hito4. El resumen estándar observado termina a mitad de frase en su límite de longitud: revisar su presentación en la siguiente afinación, sin regenerarlo ni atribuirle integridad no verificada.


Cierre de esta tanda: recompilación y restauración terminadas; la verificación final cache-v6 pasa. Verity/MBA disponibles en Observer y2/2 trazas reales visibles. Transferencia temporal eliminada; sesión activa en3164 y accesos nuevos en3166. El expediente acredita funcionalidad/API de estos dos casos y mantiene pendiente revisión humana y el resto del alcance factual/RAG de Hito4.
