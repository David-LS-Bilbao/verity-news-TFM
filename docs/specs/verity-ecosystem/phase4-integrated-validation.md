# Validación conjunta de la lectura MBA

Fecha: 2026-11-13. Resultado: **correcta en entorno local aislado**. Aplicación Verity en `49b66a5`, con nuevas herramientas y pruebas de este lote. Autorización del usuario: «ok, valida» sobre la propuesta de probar backend MBA y base aislada.

## Recorrido real

Se validó navegador → frontend Next → proxy `/api/media-atlas/` → backend MBA Express → PostgreSQL. Ninguna respuesta de la API se sustituyó por fixtures de navegador. Los datos ficticios se insertaron directamente en una base nueva y después se leyeron por las rutas reales.

Solo se inició el servicio `mba-test-db` del compose separado, proyecto `verity-integration-tests`, con datos tmpfs y publicación loopback 55433. El guard comprobó base `media_bias_atlas_integration_test` y propietario `mba_integration` antes de migrar o escribir. Se aplicaron las cinco migraciones MBA; no se ejecutaron reset, seeds generales o migraciones de otras bases.

El fixture específico rechaza cualquier tabla pública de aplicación no vacía antes del primer INSERT. Crea dos países (España y Francia sin medios), dos medios, dos feeds, ocho noticias políticas y ocho análisis ya calculados ficticios. Diario Norte tiene seis análisis (cuatro CENTER y dos LEFT): perfil ANALYZED/CENTER. Revista Sur tiene dos análisis: INSUFFICIENT_DATA sin etiqueta dominante.

Dos precios sintéticos fijos completan el catálogo de arranque y evitan que la inicialización de observabilidad añada filas después del fixture. No son precios consultados ni uso de un modelo real. La igualdad de huellas también confirmó ausencia de cambios durante el arranque.

## Aislamiento y ausencia de efectos

El servidor de prueba importa el createServer real sin pasar por index/dotenv; exige la URL desechable, limpia credenciales heredadas y fuerza proveedor desactivado. Bloquea fetch/http/https salientes y expone contadores solo en el harness, nunca en la aplicación de producción. MBA escucha en 127.0.0.1:3142 y Next en 127.0.0.1:3144.

Se compararon snapshots de las **ocho tablas públicas de aplicación, con todas sus columnas**, tras el fixture, antes del navegador y después de los recorridos. Todas las huellas y recuentos coincidieron, incluidos artículos, análisis, feeds, precios, prompts y ejecuciones IA. No basta con contar filas: los hashes detectan también cambios de contenido, estados o timestamps.

Los contadores de intentos salientes fetch/http/https quedaron en cero. La tabla de ejecuciones IA y el registro de prompts permanecieron vacíos. Las visitas de lectura no enviaron escrituras API; los POST negativos explícitos del test devolvieron 405 en proxy o 401 en backend y tampoco modificaron datos. Sin llamadas a IA, RSS o Firebase reales ni consumo nuevo de proveedores.

## Resultados

| Comprobación | Resultado |
| --- | --- |
| Contratos reales de países, directorio y perfiles | 200, datos agregados exactos y DTOs públicos sin campos internos. |
| Comparación y búsqueda/orden/selección | Correctas, con contexto conservado al ir a detalle, volver y usar historial. |
| Móvil y entrada directa | Correctos a 390 px; país resuelto por ID, RSS y muestra insuficiente visibles; sin desbordamiento horizontal. |
| País vacío | Francia devuelve lista vacía y estado lector adecuado. |
| Recursos inexistentes | 404 para medio o país inexistente. |
| Escrituras y administración anónimas | Proxy 405, backend 401 y Observer 401. |
| Playwright integrado | **4 recorridos superados**, sin mocks API. |
| Harness completo | **190 pruebas superadas**, incluidas seis nuevas guardas de fixtures. |
| Tipos frontend y lint de nuevos archivos de navegador | Correctos. |
| Huellas antes/después | Iguales; cero modificaciones de datos durante arranque/lectura. |

Se utilizó la compilación frontend ya validada del lote anterior, sin cambios de código de producto en este lote. No se repitieron las 330 pruebas unitarias o el build de aplicación: sus resultados conservan el alcance anterior. Los tests nuevos, tipos y guardas sí se ejecutaron en este lote.

[Resumen versionado](../../../tests/harness/results/mba-reader-integration-v1.summary.json), con hashes de archivos y evidencias. Logs, capturas y snapshots completos quedan locales en `tmp/phase4-integrated/`, ignorados por Git. Capturas: `real-desktop.png` y `real-mobile.png`.

## Retirada y límites

El servidor MBA cerró de forma controlada, Playwright retiró Next y compose down eliminó el contenedor y la red de pruebas. Se confirmó que no quedan contenedores del proyecto ni listeners en 55433, 3142 o 3144. Los datos tmpfs se descartaron. Docker Desktop puede permanecer abierto como herramienta del usuario.

Esto acredita la integración lectora real con datos sintéticos locales, sin alterar datos de desarrollo o producción. No acredita inferencia IA, representatividad ideológica, datos reales de medios, carga, despliegue o autenticación administrativa Firebase real. D4/D5, CI y entrega mantienen sus pendientes. [TD-RAG-001/002](technical-debt.md) continúan abiertas: esta validación no cierra D3.

Siguiente paso: concretar D4 de muestra/frescura y los criterios de presentación, y consolidar los controles de CI y entrega. No hace falta reactivar proveedores para avanzar en esos puntos.
