# Plan de validación local de Verity News V2

Revisión documental del 20 de diciembre de 2026, con el paquete F del dashboard en curso. Base: `23a0f74565b59ffdf2d1f92b4f2fca001f9f6f39`. Este plan materializa el PDF revisado por David; las fases de despliegue del roadmap anterior quedan fuera de esta campaña. Estado: fase 0 cerrada tras la aprobación de David, fase 1 cerrada técnicamente con cadena integrada aislada y fase 2 en curso. La fase 1 usó fixtures; la [fase 2](phase2-progress.md) ya dispone de RSS y bases reales aisladas, pero mantiene pendientes de cierre. Véanse [cierre de fase 0](phase0-closeout.md) y [cierre de fase 1](phase1-closeout.md).

## Reglas transversales

- Fuentes: recorrer todos los feeds RSS configurados. La unidad de cobertura es cada feed, con su medio, fecha, resultado y causa si falla. Los medios inaccesibles no se simulan como disponibles.
- Datos: noticias reales nuevas en bases V2 aisladas; perfil persistente local de [bases/copias/retención](local-persistence.md), separado de integración desechable; Firebase staging para identidades de prueba propias y la cuenta personal indicada explícitamente por David; ningún seed, migración o purga en V1 o producción.
- Coste: máximo único de 4,00 EUR acumulados para todo el proyecto, incluida V2. Consultar el registro canónico de `tools/test-budget` para las reservas y el remanente vigente; las cifras históricas del arranque del plan no son un segundo saldo ni factura conciliada. No crear un segundo saldo ni usar llamadas de pago sin preflight de tarifa, perfil, reserva, tamaño y parada.
- Calidad: hechos, citas y alcance de las fuentes requieren evaluación humana. Una salida técnicamente válida no es una salida editorialmente aceptable.
- Seguridad: RSS, noticias, metadatos y URLs son entradas no confiables. La defensa de prompt injection, los permisos de servidor y la privacidad se prueban por separado.
- Cada cambio registra SHA, entorno, datos, comando, resultado, incidencia y repetición afectada. Ninguna evidencia de otro SHA o de un mock sustituye la prueba real requerida.

## Comprobación prioritaria de autenticación

[Firebase local](firebase-local-auth.md) recoge la comprobación del acceso con Google, la cuenta administrativa personal y las denegaciones por rol. La [activación de propiedad](../v2-admin-dashboard/package-c-results.md) fue posterior. Antes de ampliar las pruebas de las fases 3 y 4 quedan la recepción y uso de correos de verificación y recuperación, la revisión de abuso y las comprobaciones de autenticación en dispositivos. Se conserva la numeración y el alcance local. Las automatizaciones de roles siguen creando y retirando exclusivamente identidades efímeras propias; no revocan ni eliminan la cuenta de David.

## Trabajo transversal ADM

La propuesta de [dashboard administrativo](../v2-admin-dashboard/README.md) está aprobada. Rama `feature/v2-admin-dashboard` desde la base local consolidada `6487805b41094e1ccaa07a94ffcb06eef9aff056`. A completada y B implementado técnicamente según [su evidencia](../v2-admin-dashboard/package-b-results.md); C implementado y probado según [su informe](../v2-admin-dashboard/package-c-results.md), con activación de propiedad separada. D implementado en local según [su informe](../v2-admin-dashboard/package-d-results.md). [E implementado en local](../v2-admin-dashboard/package-e-results.md). [F en curso](../v2-admin-dashboard/package-f-results.md) y aceptación final pendiente. Al cierre revisado se reintegra y retoma fase 2; las fases originales no se renumeran ni se cierran por esta preparación.

## Fases y puertas

| ID | Trabajo | Puerta de salida | Evidencia mínima |
| --- | --- | --- | --- |
| 0 | Abrir la rama V2 y crear este expediente y las instrucciones de agentes. | Base identificada, estado limpio al iniciar, alcance local y enlaces correctos. | Rama, SHA, diff y revisión documental. |
| 1 | Preparar APIs/UI Verity y MBA, Observer, PostgreSQL/pgvector y Firebase staging en local. Aislar bases, puertos, credenciales y procesos; IA y jobs apagados al arrancar. | Arranque y salud reproducibles sin contacto con V1/VPS ni gasto de IA. | Preflight, inventario saneado, prueba de cadena y limpieza. |
| 2 | Ingerir catálogo RSS completo y noticias actuales. Verificar parser, fecha, URL, duplicados, actualización, extracción, paywall y enlace original. | Cada feed intentado y clasificado; datos válidos persistidos; defectos propios corregidos. | Matriz feed/medio, contadores, muestras saneadas, idempotencia. |
| 3 | Verificar MBA con feeds reales: clasificación política, perfiles, muestra/fechas, filtros, detalle, comparación, estados vacíos y administración autorizada. | Lectura sin escritura/IA; perfiles transparentes sobre el material usado; operaciones admin restringidas. | API, UI, snapshots DB, revisión humana de explicaciones. |
| 4 | Recorrer Verity como invitado, FREE, PREMIUM y admin con noticias reales: portada, búsqueda, fuente, favoritos, cuotas, análisis, historial, versión de prompt y chat. | Privacidad y caché por identidad; flujos útiles; fallos visibles y datos previos preservados. | Guion por rol, UI/API/DB, casos A→logout→B. |
| 5 | Comparar modelos y calibrar prompts con un corpus real congelado. Evaluar factualidad, atribución, citas, incertidumbre, JSON, coste y latencia; Verity y MBA se miden por separado. | Rúbrica y umbral fijados antes del lote final, revisión humana y coste dentro del techo. Si el remanente no permite varios modelos con suficiencia, esta puerta queda abierta. | Corpus/versiones, tabla por modelo, reservas, resultados y errores. |
| 6 | Indexar noticias reales en espacio RAG aislado; comprobar actualización, recuperación, citas, abstención y chat. | Respuestas sustentadas y negativas que se abstienen; sin mezcla de modelos/dimensiones ni coste no autorizado. | Manifiesto de índice, consultas positivas/negativas, métricas y revisión factual. |
| 7 | Probar Observer con eventos reales Verity/MBA, permisos, métricas, procedencia, costes estimados, datos parciales y caída de fuente. | Panel privado y correcto, sin inventar ceros ni exponer contenido sensible. | Trazas saneadas, conciliación por fuente, denegaciones. |
| 8 | Probar prompt injection, URL/HTML, permisos, revocación, cuotas, concurrencia, presupuesto agotado, fallos parciales y backup/retorno en bases de prueba. | Cero bypass/filtración en casos ejecutados; P0/P1 corregidos; recuperación demostrada dentro del alcance local. | Catálogo de ataques, regresiones, informe de recuperación. |
| 9 | Repetir tareas críticas en escritorio y móvil emulado. Las pruebas físicas se aplazan a [TD-ADM-005](../verity-ecosystem/technical-debt.md#td-adm-005--validación-en-dispositivos-físicos) tras el despliegue de V2. En local, revisar accesibilidad, foco, menú, tiempos, estados vacíos/lentos y enlaces externos. | Uso móvil cómodo y tareas esenciales completas; revisión humana de David sobre la candidata corregida. | Matriz navegador/dispositivo, capturas e incidencias cerradas. |
| 10 | Ejecutar pruebas completas y CI aplicable sobre SHA final; revisar artefacto local, dependencias, AC01-AC14 y deuda residual. | Sin P0/P1, funciones incluidas verificadas, límites explícitos y aceptación de candidata local. | Informe final, matriz, SHA, comandos/resultados, decisión de David. |

Las fases 5-7 pueden preparar corpus y comprobaciones sin red mientras sigue cerrada la IA de pago. Una incidencia puede reabrir cualquier fase y obliga a repetir las pruebas afectadas. No se etiqueta una release ni se despliega desde este plan.

## Paquetes de trabajo y decisiones

Cada fase se concreta antes de ejecutar sus operaciones: archivos, dueño, datos/destino, casos positivos y negativos, límites, criterio de parada y evidencia esperada. Se detiene una llamada pagada si el perfil o tarifa del modelo es desconocido, el coste máximo no cabe, falla el guard o la cuenta no permite verificar el techo acordado. El remanente no se interpreta como permiso de consumirlo.

El historial de la receta 1.3.2 (7/7 salidas técnicas, 6/7 conformes al protocolo y 1/7 conformes en revisión editorial provisional) es antecedente, no aceptación. La muestra final de noticias reales debe revisarse por hechos inventados, atribuciones y citas alteradas. Los resultados RAG de Hito 3 también eran de otro corpus y conservan solo su alcance histórico.
