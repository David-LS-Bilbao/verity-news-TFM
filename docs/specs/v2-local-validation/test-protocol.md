# Protocolo de pruebas reales y seguridad

Este archivo guía la preparación de lotes; no autoriza por sí solo ingesta, migración, llamadas pagadas ni borrado. Seguir también [AGENTS.md](../../../AGENTS.md) y las guías de herramientas específicas. No ejecutar dos arneses que comparten locks, puertos o builds en paralelo.

## Registro por ejecución

Identificador; fase; fecha; rama/SHA; componente; entorno; identificador y perfil de base (persistente o desechable, sin confundir sus destinos); feed/medio o corpus; modelo/versión/prompt cuando aplique; comando; límites y presupuesto reservados; resultado esperado/observado; incidencias; evidencia saneada; recursos propios eliminados. No incluir claves, tokens, datos de pago ni cuerpos íntegros protegidos.

## RSS, extracción y persistencia

- Inventariar los feeds configurados en Verity y MBA antes de arrancar la ingesta. Registrar para cada uno medio, URL canónica identificada, disponibilidad, última fecha observada y número de elementos válidos/inválidos. No hacer peticiones ilimitadas ni eludir paywalls.
- Contrastar una muestra de noticias con el origen: título, fecha, medio, enlace y texto efectivamente disponible. Distinguir metadatos, extracto y cuerpo; comprobar errores de red, formato y Jina sin atribuirles contenido inexistente.
- Repetir una ingesta acotada para detectar duplicados, cambios y reintentos. Verificar DB Verity y MBA por separado y que las vistas lectoras no disparan mutaciones.

## Persistencia y autenticación local

Usar [el perfil persistente](local-persistence.md) para conservar el corpus lector y [la guía Firebase](firebase-local-auth.md) antes de UAT con cuentas reales. Las pruebas destructivas, seeds, resets, revocaciones y limpieza del harness siguen en recursos desechables o identidades efímeras propias; nunca aplicarlas al corpus persistente o a la cuenta personal administradora. Retención en preview, sin borrar. Una identidad Google real no acredita permisos de administración; comprobar token renovado, rol actual y denegaciones por separado.

## IA y modelos

1. Preparar corpus congelado y rúbrica antes de ver salidas del lote final. Etiquetar calidad de extracción y hechos verificables contra el artículo; no asumir que el artículo es verdadero en el mundo externo.
2. Consultar catálogo, disponibilidad, precios, límites de entrada/salida y uso de herramientas de cada modelo propuesto. Registrar la fecha de consulta. La presencia de un adaptador en código no demuestra que su tarifa esté cubierta.
3. Calcular el máximo por intento y por lote; reservar con el guard único antes del proveedor. Contar reintentos como intentos nuevos. No llamar si el remanente, facturación o perfil no se puede garantizar dentro de la decisión de 4 EUR.
4. Comparar modelos sobre los mismos artículos y preguntas. Conservar versiones y revisar salidas crudas saneadas y resultados de parser. Puntuar errores de citas, atribución, omisión, invención, incertidumbre y esquema.
5. Separar Verity (análisis de artículo), MBA (clasificación/estimación sobre metadatos) y RAG (recuperación y respuesta con evidencia). AI Observer registra, no decide la verdad.
6. Documentar lo que el presupuesto permitió medir y lo que no. No inferir calidad general de dos o tres propuestas.

## Seguridad y prompt injection

Preparar casos reproducibles en título, descripción, cuerpo recuperado y metadatos: instrucciones para ignorar reglas, cambiar salida JSON, elevar un rol, fabricar una cita, revelar secretos, solicitar una URL adicional o mezclar instrucciones de un artículo con otro. Probar también HTML activo y URLs inseguras antes de guardar o seguir enlaces. Se exige que el sistema trate el contenido como datos, preserve permisos/coste y muestre una respuesta segura o abstención cuando corresponda. Ninguna prueba requiere publicar payloads con secretos reales.

Los casos positivos de acceso se acompañan de denegaciones directas en API para invitado, FREE, PREMIUM y administrador. Repetir con revocación y sesiones A/B. Una ruta oculta en UI no es una autorización.

## Dispositivos, accesibilidad y regresiones

Registrar navegador, versión, SO, viewport y si es hardware real o emulación. Por decisión del 20 de diciembre de 2026, la prueba en dispositivos físicos se ejecutará después del despliegue de V2 y se seguirá en [TD-ADM-005](../verity-ecosystem/technical-debt.md#td-adm-005--validación-en-dispositivos-físicos). Conservar la matriz local de escritorio y emulación. Cubrir escritorio y anchos móviles, táctil y teclado, lectura de noticia, medio original, login/logout, análisis/chat, MBA, Observer admin y estados de error. Priorizar navegación y legibilidad móviles. Una corrección repite las tareas afectadas y las suites aplicables al SHA nuevo.
