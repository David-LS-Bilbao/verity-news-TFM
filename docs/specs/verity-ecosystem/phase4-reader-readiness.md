# Fase 4: integración lectora MBA, lote local

Fecha: 2026-11-13. Rama: integration/verity-ecosystem. Implementación y validación local del catálogo, detalle, filtros y comparación. Sin despliegue, publicación ni certificación de la entrega global.

## Alcance y decisiones

La [deuda RAG](technical-debt.md) queda registrada en el commit separado `e4c21e8`: TD-RAG-001 y TD-RAG-002 siguen abiertas y bloquean certificar RAG para producción. D3 no se cierra y el prototipo de evidencia no se conecta al producto. Sin presupuesto ni peticiones nuevas de IA.

D1 adopta [ADR-003](../../adrs/ADR-003-mba-reader-navigation.md): vistas de lectura dentro de Verity, manteniendo backend y base MBA independientes. La navegación Medios abre `/medios` en la misma pestaña, con retorno a Noticias; `/medios/[id]` admite enlace directo. La aplicación MBA anterior y sus enlaces permanecen disponibles.

Se muestran países y medios, búsqueda por nombre, orden por nombre o análisis completados y comparación de dos perfiles. El contexto `pais/q/orden/a/b` se conserva en la URL y al abrir detalle, regresar y usar atrás/adelante. UUIDs en mayúsculas se normalizan. El detalle muestra perfil y fuentes RSS; fallos de catálogo, perfil o feeds se comunican sin ocultar las partes disponibles. Se diferencian carga, vacío, búsqueda sin resultados, muestra insuficiente, incertidumbre e indisponibilidad.

Se informa que el análisis actual usa título, URL y fecha, no el texto íntegro. El mínimo de muestra llega de MBA y no se redefine en el frontend. Las fechas RSS se presentan como comprobación del feed; no se inventan periodo o fecha del análisis ni vigencia automática. D4 conserva su decisión de antigüedad pendiente.

## Lectura aislada

[Proxy servidor](../../../frontend/lib/server/media-atlas-reader.ts) y [ruta](../../../frontend/app/api/media-atlas/[...segments]/route.ts): solo GET de países, medios por país, medio, perfil y feeds. Lista cerrada de rutas; consultas arbitrarias, administración y operaciones de escritura quedan fuera. No reenvía cookies, tokens, claves o cabeceras de visitantes. Respuestas limitadas a 1 MiB, timeout de 5 segundos, sin redirecciones ni caché, DTOs proyectados y errores genéricos. Se validan identificadores, estados, recuentos y enlaces HTTP(S).

La autoingesta global de Verity se omite al abrir o navegar dentro de `/medios`. Volver a noticias conserva el comportamiento previo de noticias. Las consultas de MBA no activan ingesta, análisis o sincronización. Se mantiene el aislamiento de acceso administrativo.

## Configuración

Configurar en el servidor del frontend Verity `MBA_API_BASE_URL`, por ejemplo `http://127.0.0.1:3002/api` si ambos servicios comparten máquina. Debe incluir el prefijo `/api` del backend MBA. El navegador consulta el proxy del mismo origen y no necesita CORS o credenciales administrativas.

En desarrollo existe fallback loopback 3002; en producción la ausencia o invalidez de configuración produce 503. La variable pública histórica NEXT_PUBLIC_MEDIA_BIAS_ATLAS_URL ya no determina el enlace lector de Verity; puede conservarse para referencias de la aplicación MBA independiente. No se modifican archivos privados de entorno.

## Validación realizada

Entorno: Windows, Node 24.11.0 y dependencias ya instaladas. Sin instalaciones, bases, migraciones, Firebase real o proveedores IA. Se arrancó y retiró únicamente el servidor Next de pruebas en loopback 3104.

| Comprobación | Resultado |
| --- | --- |
| Frontend `tsc --noEmit` | Correcto. |
| Frontend `npm.cmd run test:run -- --maxWorkers=2 --reporter=dot` | 330 pruebas superadas en 43 archivos. |
| Frontend `npm.cmd run build` | Correcto; rutas de lectura incluidas. |
| ESLint de los 16 archivos nuevos/modificados de frontend | Sin errores; cinco avisos previos de imágenes en sidebar. |
| `playwright test --config=playwright.media-atlas.config.ts` | 3 recorridos superados con datos ficticios, escritorio/móvil. |
| Revisión de capturas | Escritorio y móvil legibles; sin desbordamiento horizontal móvil. |

Los recorridos prueban filtros/selección en URL, entrada a detalle y retorno/atrás, comparación con fallo parcial, acceso directo con países no disponibles, muestra insuficiente, fecha RSS, enlaces seguros y cero escrituras API durante lectura. También prueban la ruta servidor real contra destino local inaccesible (503), POST rechazado (405), rutas desconocidas (404) y denegación anónima de Observer (401).

El primer recorrido móvil falló por un selector de prueba ambiguo entre el encabezado del medio y el de su perfil. Se precisó el nivel del encabezado y se distinguió la alerta del catálogo del anunciador global; los tres recorridos pasaron después, sin cambiar la aplicación por ese fallo.

Logs y capturas locales ignorados: `tmp/phase4/frontend-types.log`, `frontend-unit.log`, `frontend-build.log`, `frontend-lint.log`, `media-browser-final.log`, `media-atlas-desktop.png` y `media-atlas-mobile.png`. No se certifican coverage global, CI, E2E con datos reales o Firebase real mediante estas pruebas. El backend MBA no cambia: el proxy se comprueba con contratos observados y respuestas simuladas, sin servicio MBA/DB reales.

## Siguiente lote

Preparar validación conjunta con backend MBA y datos locales desechables, y revisar el recorrido con datos reales autorizados antes de publicar. Completar D4 de muestra/frescura y los pendientes D5/CI/entrega. TD-RAG-001/002 siguen obligatorias antes de dar RAG por listo. No se necesita reactivar llamadas a modelos para avanzar en estas tareas de integración.

## Seguimiento: validación conjunta completada

Se completa el lote siguiente con backend MBA y PostgreSQL reales desechables, cuatro recorridos sin mocks API, huellas de ocho tablas sin cambios y cero intentos de proveedores. [Informe vigente](phase4-integrated-validation.md). Se conserva el resto de pendientes y la deuda RAG.
