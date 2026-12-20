# Verity News V2: validación integral en local

Estado: fases 0 y 1 cerradas; fase 2 en curso. Las categorías compartidas y la paginación con corpus estable están corregidas y verificadas en PostgreSQL/API/UI local; la lectura inmediata y persistencia local ya están verificadas; siguen pendientes cobertura ampliada de frescura/imágenes y las comprobaciones de cierre del informe. La continuidad mientras cambia el catálogo queda registrada para la validación de concurrencia. La rama de la campaña es `v2/local-validation`, creada desde `integration/verity-ecosystem` en `23a0f74565b59ffdf2d1f92b4f2fca001f9f6f39` el 9 de diciembre de 2026. La revisión visual anterior fue declarada conforme por David, pero se realizó con datos de prueba y no acredita la nueva campaña con RSS y modelos reales.

**18 de diciembre de 2026.** El dashboard se mantiene en `feature/v2-admin-dashboard`, separado de `v2/local-validation`. El [estado del proyecto](../../ESTADO_PROYECTO.md) conserva la comparación del 15 de diciembre con GitHub y recoge las validaciones disponibles hasta E. [F en curso](../v2-admin-dashboard/package-f-results.md). La integración de PostgreSQL pendiente en E ya pasó.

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
   [Revisión de Nacional](phase2-national-feed-review.csv): corrección posterior de sección y recuperación de miniaturas.
7. [Firebase y usuarios reales](firebase-local-auth.md): acceso con Google y administración personal comprobados, con pendientes de autenticación antes de ampliar UAT.
8. [AGENTS.md](../../../AGENTS.md): reglas generales y guía de esta rama para agentes.

Fuentes anteriores que conservan valor y límites propios: [especificación del ecosistema](../verity-ecosystem/spec.md), [matriz AC01-AC14](../verity-ecosystem/v2-acceptance-matrix.md), [metodología de análisis](../../architecture/METODOLOGIA_ANALISIS_IA.md), [presupuesto acumulado](../verity-ecosystem/hito5-global-ai-budget.md), [UAT del 9 de diciembre](../verity-ecosystem/hito5-candidate-uat-2026-12-09.md) y [deuda técnica](../verity-ecosystem/technical-debt.md).

## Forma de avanzar

- Comprobar estado de Git, SHA, destinos, propietarios de bases y límites de coste antes de cada lote.
- Ejecutar una fase pequeña y registrar entradas, comandos, resultados reales, incidencias y alcance de la evidencia.
- Corregir fallos reproducidos y repetir sus pruebas antes de avanzar. Nunca transformar un fallo externo de RSS en un resultado inventado.
- Las llamadas de IA se mantienen cerradas hasta diseñar un lote que quepa en el presupuesto acumulado, con perfiles y tarifas vigentes verificados.
- Documentar la revisión de David y cerrar la candidata local solo cuando los criterios de [acceptance.md](acceptance.md) se cumplan.

Los comandos de los runbooks existentes son referencias, no autorizaciones de ejecución. Las pruebas de base de datos usan destinos nuevos o expresamente aislados. No consultar el contenido de `.env` ni registrar claves, tokens, datos personales o artículos completos protegidos.


## Sesión persistente local

El perfil habitual pasa a [persistencia y mantenimiento local](local-persistence.md). Conserva noticias y cuentas al cerrar/reiniciar y añade copias verificadas, preview de retención y control de espacio. Arranque desde la raíz:

```powershell
node --env-file=backend/.env.local tools/local/local.cjs start
```

La aplicación y los accesos siguen en 3164/3166. Usa las bases dedicadas 55434/55435; los arneses de integración siguen siendo desechables en 55432/55433. No ejecutar seeds o resets de pruebas contra las bases persistentes.

## Sesión UAT desechable con noticias actuales (referencia anterior)

Para consultar y sincronizar RSS reales con IA desactivada, desde la raíz y con las dependencias y configuración privada de staging ya preparadas:

```powershell
node --env-file=backend/.env.local tools/uat/local.cjs start --offline-ai --live-rss
```

El arranque sigue exigiendo puertos, locks y recursos de pruebas libres; no lanzar una segunda sesión sobre otra activa. `--live-rss` exige `--offline-ai`. Sin la opción RSS se conserva el modo de pruebas sin ingesta. El modo RSS ejecuta una ronda inicial cuando la sesión está lista y después cada 30 minutos, mientras el proceso local siga abierto. Las bases son temporales; este modo incorpora publicaciones actuales tras recrearlas.

La aplicación está en `http://127.0.0.1:3164` y las cuentas temporales en `http://127.0.0.1:3166`. Al abrir la aplicación, seleccionar una categoría pública o recargar el navegador, se muestran primero las noticias guardadas y se comprueban los RSS en segundo plano. «Ver novedades» permite incorporar las nuevas noticias sin cambiar inesperadamente la lista que se está leyendo. Una categoría vacía se vuelve a consultar automáticamente al terminar la carga. «Actualizar noticias» conserva la lista visible mientras comprueba RSS y después vuelve al inicio con una lectura nueva de la base. La comprobación se comparte durante cinco minutos, sin descargar cada feed otra vez por cada visitante. El botón está disponible también para invitados; si un RSS falla se conservan los datos anteriores y la acción manual permite reintentar sin falso aviso de éxito. La cuenta administradora puede pedir una nueva ingesta con «Mi Perfil → Administración de fuentes → Sincronizar fuentes». FREE, PREMIUM e invitados no pueden ordenar la sincronización global administrativa; sí pueden solicitar la comprobación limitada de su categoría. Una petición manual que coincide con la ronda automática comparte su trabajo, sin duplicar la descarga.

La ingesta se ejecuta en un proceso separado, sin claves de Firebase, administración, Gemini, Google, Jina u OpenAI, contra la base UAT desechable y su sesión propietaria. Usa el adaptador RSS, el caso de uso y la recuperación segura de imágenes existentes. Conserva metadatos lectores y anula contenido/descripción RSS antes de persistir. Las API mantienen su política de red cerrada a RSS y proveedores; la capacidad RSS no activa IA, búsqueda semántica, análisis ni los jobs generales. El cierre cancela el proceso RSS y su temporizador.

Comprobación del 10 de diciembre: carga inicial de 493 noticias nuevas (117 → 610); sincronización real desde el perfil administrador con ocho nuevas adicionales (618 en total). Invitado móvil vio una noticia nacional del día. POST anónimo devolvió 401, FREE/PREMIUM 403 y administrador 200. Las cuentas y las bases existentes se conservaron al recargar la sesión. Las doce categorías procesadas incluyen las once del catálogo y la vista combinada de ciencia/tecnología; una categoría satisfactoria no implica que todos sus feeds respondan. Véanse las evidencias y límites en [el avance de fase 2](phase2-progress.md).


## Consolidación antes de la feature administrativa

David aprobó la propuesta y autorizó revisar y consolidar la base antes de crear la rama. El [informe de consolidación](base-consolidation-2026-12-10.md) registra agrupación, conservación, correcciones de cuerpo/paywall y copias concurrentes, recuperación de locks propios y pruebas ejecutadas. No cierra la fase 2 ni autoriza despliegue.


## Trabajo transversal ADM aprobado

La base revisada se consolidó en `6487805b41094e1ccaa07a94ffcb06eef9aff056`. Se abrió `feature/v2-admin-dashboard` con [expediente propio](../v2-admin-dashboard/README.md), tras aprobación de David. A cerrada; B implementa consultas/navegación con evidencia en [su informe](../v2-admin-dashboard/package-b-results.md). C implementado y probado según [su informe](../v2-admin-dashboard/package-c-results.md), con activación de propiedad completada mediante autorización separada y lectura de confirmación el 14 de diciembre de 2026. D implementado en local según [su informe](../v2-admin-dashboard/package-d-results.md). [E implementado en local](../v2-admin-dashboard/package-e-results.md). F en curso y aceptación final pendiente. Al completar/reintegrar la feature se retoman los pendientes de fase 2 y después fases 3-10, sin renumerar ni desplegar.
