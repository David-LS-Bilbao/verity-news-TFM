# ADR-003: sección lectora MBA dentro de Verity

Fecha: 2026-11-13. Estado: adoptada para el lote local de fase 4, tras autorización de continuar la integración lectora. Sin autorización de despliegue.

## Decisión D1

Vistas lectoras dentro del frontend Verity: `/medios` y `/medios/[id]`. El enlace Medios abre en la misma pestaña y permite volver a noticias. MBA conserva dominio, backend y base de datos. La aplicación MBA independiente y sus enlaces anteriores permanecen disponibles.

País, búsqueda, orden y dos medios de comparación se conservan en parámetros URL validados (`pais`, `q`, `orden`, `a`, `b`), también en detalle y retorno. Los perfiles admiten fallos parciales. La sección no ofrece controles administrativos ni análisis.

Se eligen vistas internas frente al enlace externo (no proporciona integración) o montaje del frontend completo por proxy (mezclaría rutas y controles operativos). Se asume mantener un adaptador de contratos y vistas lectoras, sin importar Prisma o reglas de análisis entre dominios.

## Lectura y despliegue

El adaptador servidor `/api/media-atlas/` admite únicamente GET a rutas públicas enumeradas. `MBA_API_BASE_URL` configura el destino e incluye `/api`; nunca procede del visitante. Sin cookies, tokens Firebase, claves administrativas o cabeceras entrantes reenviados. Se limitan tiempo, tamaño y redirecciones y se proyectan DTOs públicos.

Producción exige destino explícito; desarrollo admite `http://127.0.0.1:3002/api`. Un fallo MBA muestra indisponibilidad local y conserva el acceso a noticias. Abrir medios no dispara autoingesta de Verity o MBA; volver a noticias conserva la ingesta existente.

## Transparencia

Se conserva el mínimo de muestra MBA, insuficiencia e incertidumbre. Se informa que los análisis usan título, URL y fecha, no el cuerpo completo. La última comprobación de un feed no equivale a fecha o periodo del análisis. D4 aún no elige un umbral automático de antigüedad. D3 sigue aplazada según el [registro de deuda](../specs/verity-ecosystem/technical-debt.md).
