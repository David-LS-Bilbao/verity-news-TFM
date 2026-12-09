# Cierre de fase 1 — entorno local integrado y aislado

Fecha: 9 de diciembre de 2026. Rama: `v2/local-validation`. Código y documentación de partida: `708258e` (el informe se registra en un commit posterior). Esta fase no ingiere RSS reales ni evalúa modelos; esas actividades corresponden a fases 2 y 5-7.

## Inventario y preflight

| Componente | Evidencia del 9 de diciembre |
| --- | --- |
| Herramientas | Node `v24.11.0`, npm `11.6.1`, Docker cliente/motor `29.9.3`. Docker usa el motor Linux local `npipe:////./pipe/dockerDesktopLinuxEngine`. |
| Configuración Firebase | Existe `backend/.env.local` y el fichero público de navegador requerido por el arnés. No se leyó ni imprimió ningún valor privado. Proyecto de staging fijado por el arnés: `verity-news-staging-768c7`. |
| Puertos | `55432`, `55433`, `3160`, `3162` y `3164` libres antes de la ejecución y sin listeners al terminar. |
| Recursos | Ningún contenedor con etiqueta del proyecto `verity-v2-ecosystem` antes de la ejecución ni al finalizar; marcador de propiedad retirado. |
| Políticas de arranque | El arnés fuerza `VERITY_AI_ENABLED=false`, `BIAS_AI_PROVIDER=disabled`, jobs y bootstrap desactivados, claves de Gemini/Jina vacías para los hijos. Tráfico de backend limitado a las rutas de autenticación necesarias. |

## Ejecución

Se revisó el plan inerte `node tools/ci/ecosystem.cjs plan` y después se ejecutó:

```text
node --env-file=backend/.env.local tools/ci/ecosystem.cjs run
```

Resultado: `status=passed`, `cleanup=completed`, `realFirebase=true`, `realApplicationServers=true`, `aiProvidersEnabled=false`, `deployed=false`. El arnés creó dos PostgreSQL desechables, aplicó sus migraciones guardadas, creó tres identidades efímeras propias en Firebase staging y levantó Verity API, MBA API y Next en loopback. Comprobó salud, permisos, datos propios, lectura MBA sin escrituras, las cuatro vistas agregadas de Observer, login/recarga/logout A→B→admin, revocación, cuenta deshabilitada y continuidad de noticias/Observer parcial tras detener MBA.

El registro saneado de red indica `130` solicitudes de autenticación en Verity y `22` en MBA, con `blockedRequests=0` en ambos. El check `zero_non_auth_provider_attempts` pasó. No se hicieron llamadas de IA de pago ni se consumió el saldo de 4 EUR. La limpieza eliminó únicamente recursos e identidades creados por esta ejecución; el marcador `tmp/verity-v2-ecosystem.owned` no existe y los puertos quedaron libres.

El diagnóstico del arnés marcó `unexpectedStderr=true` en los procesos Next y Verity, con arranque, health y checks correctos. El arnés no conserva el texto crudo de esas líneas para evitar filtrar valores. Se registra como observación no bloqueante; si reaparece en pruebas con fuentes reales, clasificarlo con telemetría saneada antes de atribuirle una causa.

## Alcance del cierre

**Fase 1 cerrada técnicamente.** Hay un entorno reproducible y aislado para la cadena integrada con IA y trabajos automáticos apagados. Esta prueba usa fixtures, por lo que no acredita cobertura del catálogo RSS, extracción de noticias reales, calidad editorial, RAG en corpus real, comparación de modelos, seguridad ante prompt injection ni aceptación de uso de la V2 final. Siguiente fase: ingesta acotada y diagnóstico feed por feed del catálogo real en bases V2 aisladas.
