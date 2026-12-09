# V2-05 · Revisión local de la candidata, 9 de diciembre de 2026

Base de partida examinada: `ebb0e33`, rama `integration/verity-ecosystem`. Esta revisión se efectuó sobre el árbol local antes de registrar sus cambios. No existe un SHA ni una imagen final congelados para `v2.0.0-rc.N`. No se accedió al VPS, no se migraron datos, no se hizo ninguna llamada de IA de pago y no se cambió la reserva acumulada.

## Alcance y criterios

| Área | Evidencia comprobada | Estado para la candidata |
| --- | --- | --- |
| AC01 y AC12, análisis y RAG | Hito 3 cerró técnicamente con evaluación real y replay SQL sintético. El guard actual acredita compatibilidad estricta con el resultado archivado, no una nueva cualificación ni un replay del árbol actual. | Revisión factual y aceptación de producto pendientes; corte, backfill y retorno sobre el destino controlado antes de activar RAG allí. |
| AC02, AC05, AC07 y AC08, MBA | Lectura, muestra y DTO público y denegaciones de escritura constan en la [matriz](v2-acceptance-matrix.md). En el código actual, las rutas de escritura/análisis MBA exigen administrador y la lectura pública usa un adaptador GET acotado. | Repetir tareas de comprensión y permisos afectadas con el artefacto final; aceptación específica pendiente. |
| AC03, AC04, AC09, AC10, AC11 y AC14, Observer y privacidad | El panel verifica sesión y claim de administrador antes de consultar las dos fuentes. El adaptador de lectura MBA no reenvía cookies ni tokens del navegador. La cadena local previa cubre denegaciones, cambio de identidad y degradación parcial. | Inspección y pruebas previas no certifican la configuración, los logs ni la privacidad del artefacto y destino finales. Revisarlos antes de aceptar. |
| AC06, consumo | Verity y MBA comparten un guard local de gasto; se habían probado saldo ficticio entre contenedores y bloqueo previo al proveedor. | TD-OPS-002 sigue abierta para el traslado único del registro, conciliación y garantía efectiva del techo acumulado antes de habilitar IA compartida. |
| AC13, navegación | David aceptó la ronda de uso local de Hito 4; el aviso de análisis con prompt antiguo se verificó después. | Repetir recorridos afectados en la candidata final y obtener su aceptación propia. |
| Calidad editorial, prompt 1.3.2 | [Ensayo del 23 de noviembre](hito4-calibration-v132.md): 7/7 salidas, 6/7 conformes al protocolo y 1/7 conformes en revisión editorial provisional, con errores críticos en Robots y Peinado. | David aceptó provisionalmente estos hallazgos para continuar y aplazó nuevas calibraciones hasta reunir más noticias. No afirmar calidad factual general ni ocultar los límites en las notas de versión. |

La inspección de permisos en este paso fue estática y se apoyó en pruebas anteriores; no hubo un nuevo recorrido de Firebase ni navegador con el código local. La [matriz AC](v2-acceptance-matrix.md) conserva la evidencia y las tareas restantes por criterio.

## Seguridad de dependencias y artefactos locales

Una consulta nueva de `npm audit --omit=dev` encontró `websocket-driver` 0.7.5 crítico en ambos backends y `cross-spawn` 7.1.0 alto en Verity backend. Se fijaron `websocket-driver` 0.8.3 y `cross-spawn` 7.1.1 en los cuatro módulos, con cambios limitados en manifiestos y lockfiles; `websocket-extensions` avanzó transitivamente a 0.3.0 en los backends. [Aviso websocket-driver](https://github.com/advisories/GHSA-pgmr-8h6h-x8vv) · [aviso cross-spawn](https://github.com/advisories/GHSA-w3gc-668g-rf8f).

| Módulo | Antes: críticos / altos / moderados / bajos | Después: críticos / altos / moderados / bajos |
| --- | --- | --- |
| Verity backend | 1 / 1 / 9 / 2 | 0 / 0 / 9 / 2 |
| Verity frontend | 0 / 1 / 6 / 1 | 0 / 1 / 6 / 1 |
| MBA backend | 1 / 0 / 9 / 1 | 0 / 0 / 9 / 1 |
| MBA frontend | 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 |

El alto restante es `@grpc/grpc-js` transitivo del frontend Verity. El build local `standalone`, realizado con configuración pública ficticia, no contiene rutas de `@grpc`, Firestore o `.env`, ni referencias JavaScript literales a `@grpc/grpc-js` en los 1.370 archivos JS inspeccionados. Es evidencia de exclusión **de esa imagen local**, no del artefacto final ni de inocuidad universal del lock. TD-DEP-001 continúa abierta hasta repetir la inspección sobre la imagen final configurada, verificar autenticación y tomar una decisión explícita.

Las imágenes locales `verity-v2-candidate-review-api:local`, `verity-v2-candidate-review-mba:local` y `verity-v2-candidate-review-web:local` compilaron. Las dos API contienen las versiones corregidas y rechazan el arranque sin secretos. La web pasó `next build` y no incluye la ruta temporal `/test-error`. Estas imágenes no tienen configuración final ni digest publicado; no son una candidata desplegable.

## Pruebas y procedencia

- `npm ci --ignore-scripts --no-audit --no-fund` completado en los cuatro módulos; las compilaciones de ambos backends pasaron con URL de DB ficticia sin contacto con PostgreSQL.
- Unitarias: Verity backend 1.800/1.800, Verity frontend 477/477, MBA backend 295/295 y MBA frontend 28/28. Tipos y lint de ambas interfaces pasaron; lint Verity conserva 45 avisos previos y ningún error. El tipo de Verity requirió regenerar `.next/types` porque la caché ignorada aún refería `/test-error`.
- El arnés raíz pasó **687/687**. La atestación RAG dirigida pasó **7/7** con pruebas de rechazo de alteraciones en los paquetes revisados. Al cerrar esta revisión local aún no se había repetido la CI remota sobre el nuevo árbol; ese resultado se comprueba por SHA tras publicar.
- [Procedencia RAG](hito5-rag-provenance.md): 20/22 fuentes del manifiesto conservan sus bytes; las otras dos se restauran exactamente a los SHA históricos mediante la adición editorial y los parches de dependencias delimitados. Hash del plan actual: `59a137881589ea84a72fbb10e35582ba04f73ad00851ebd65ec8d4e36c774655`. El guard de replay histórico permanece cerrado.

## Decisión y siguiente puerta

**V2-05 sigue abierta: no etiquetar `v2.0.0-rc.N` todavía.** Antes de congelar la candidata se requieren CI sobre su SHA final, revisión del artefacto y de privacidad de su configuración real, aceptación específica, tareas RAG de corte para su activación, y controles operativos de retención y gasto aplicables. TD-OPS-001 sigue sin programación ni respaldo/retorno del destino real. El techo de IA es **4 € acumulados para todo el proyecto incluida V2.0**; el registro prudente reserva 3,196341 € y deja 0,803659 €, sin equivaler a factura. La IA de pago continúa desactivada para un destino nuevo.

El siguiente trabajo debe preparar los artefactos finales y comprobar CI, imagen, permisos y recorridos de uso sobre un SHA único. El despliegue y la sustitución de V1 quedan para una fase posterior decidida por David.
