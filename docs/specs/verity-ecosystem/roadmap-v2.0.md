# Verity News 2.0: roadmap revisado tras la auditoría

**Revisión V2-05 (9 de diciembre):** [expediente de candidata](hito5-candidate-local-review-2026-12-09.md). Los parches de dependencias y el arnés de 687/687 pruebas se validaron en local. La CI del SHA que los contenga se verifica por separado; la aceptación propia, la privacidad/configuración final y los controles operativos conservan sus puertas. La versión V1 del VPS no se modifica.

**Conciliación local de ramas (7 de diciembre):** los documentos exclusivos de `main` y de la rama antigua MBA ya existen con contenido idéntico en integración; la corrección de salud de `release/v1.0.0` tiene un parche idéntico. Clawbot permanece fuera del alcance V2. No se fusiona ni publica ninguna rama por esta revisión. [Expediente y decisiones](branch-reconciliation-2026-12-07.md).

**Avance del 7 de diciembre — paquete local de staging.** `deploy/v2/compose.staging.yml` separa web/API/DB Verity de API/DB MBA, restringe los puertos publicados a loopback y exige imágenes inmutables y secretos externos. El arranque niega configuración insegura, deja IA y jobs apagados y reserva migraciones para un perfil explícito. Ambas API consultan DB en readiness; se eliminaron un endpoint temporal de errores Sentry y la página `/test-error`. Las comprobaciones con datos ficticios validan estructura y arranque acotado, no despliegue. Continúan pendientes inventario del VPS/proxy/n8n, dominio y TLS, configuración privada, migraciones y restauración en destino, recorrido visual desplegado y aceptación de candidata. [Evidencia y secuencia](../../../deploy/v2/README.md).

**Avance del 7 de diciembre — seguridad del paquete.** La imagen Verity frontend usa salida `standalone`; el artefacto local no contiene el paquete gRPC señalado por TD-DEP-001 y sirve las rutas iniciales. Una auditoría nueva encontró avisos recientes de DOMPurify y `websocket-driver`; se actualizaron y el lock de producción queda en 0 críticos/1 alto (gRPC). La salida autónoma local pasó login/logout real con Firebase staging y limpieza de la cuenta efímera. La [revisión del artefacto final y su SHA](hito5-release-readiness.md) continúa pendiente, al igual que operación, RAG y aceptación. No se etiqueta todavía `rc.N` ni se despliega V2.

**Avance del 1 de diciembre — V2-05/QA-03-entrega.** David aplazó nuevas mediciones de uso y facturación. Se construyeron localmente las cuatro imágenes de V2 con Node fijado; las interfaces respondieron a rutas iniciales dentro de contenedores aislados. El [expediente de paquete](../../../deploy/v2/README.md) delimita esta evidencia. El presupuesto acumulado sigue en 4 EUR, con 0,803659 EUR prudentes disponibles; no se hicieron llamadas de IA. La candidata continúa sin etiqueta: siguen pendientes seguridad residual, aceptación propia, operación y controles de despliegue. V1 y n8n no se tocaron.

**Seguimiento más reciente — 2026-11-30.** V2-04 conserva su cierre de uso local. V2-05 acredita compatibilidad de la evidencia RAG, [correcciones probadas de Effect y Zod](hito5-dependency-remediation.md) y un [ensayo de retención en bases desechables](hito5-retention-maintenance.md) con copia/restauración y señales de alerta. La [CI de `daf891b`](https://github.com/David-LS-Bilbao/verity-news-TFM/actions/runs/46485973250) pasó 11/11 trabajos. La [revisión de puertas](hito5-release-readiness.md) mantiene sin SHA congelado la candidata por operación productiva, seguridad residual y aceptación; el ensayo no activa purgas ni gasto de IA.

**O2, decisión posterior del mismo día:** [4 EUR acumulados de por vida del proyecto](hito5-global-ai-budget.md), incluidos los 3,196341 EUR reservados hasta ahora. No habrá presupuesto independiente de producción ni reinicio periódico. Restan 0,803659 EUR. Las rutas Gemini de Verity y MBA usan el guard común; las imágenes de prueba y su saldo compartido se validaron localmente el 1 de diciembre. La revisión de los topes de Google encontró que se reinician cada mes y pueden admitir excesos por latencia: faltan el traslado único real, la conciliación y una decisión compatible con el límite estricto. No se han autorizado nuevas llamadas por fijar este techo.

**Calibración del 23 de noviembre.** El ensayo produjo 7/7 análisis y 6/7 conformes con el protocolo. La revisión editorial provisional obtuvo 1/7 conformes, con críticos en Robots y Peinado. Economía profundo termina en 867/2.200 tokens. Las nuevas calibraciones se aplazan hasta disponer de un historial más amplio de noticias en la base de datos. La validación editorial reservada sigue cerrada. Reserva acumulada 3,196341 € de 4 €, con 0,803659 € disponibles. [Informe 1.3.2](hito4-calibration-v132.md).


**Revisión4 — Hito 3 técnico cerrado (2026-11-13):** evaluación independiente V2 superada, replay SQL y cadena Firebase correctos; QA-02 acreditado en su alcance crítico. [Informe de cierre](hito3-closure.md). Corresponde Hito4 de revisión factual y uso con David. No hay aceptación humana ni habilitación productiva. Las referencias de revisión3 se conservan como antecedentes.

**Seguimiento de Hito 4 del 16 de noviembre:** recorridos parciales confirmados por David; aceptación integral pendiente. La calibración completa del prompt 1.2.4 obtiene 7/7 respuestas técnicas y 5/7 conformes provisionalmente según revisión del asistente. Ya no atribuye el dato del capitán a Montero, pero las citas brutas alteradas mantienen cerrada la validación. Después se corrigieron dos huecos del parser sin nuevas llamadas; esa corrección no se presenta como receta completa evaluada realmente. [Informe 1.2.4](hito4-calibration-attribution-v124.md). Reserva acumulada: 2,158945 EUR de 4 EUR; disponible 1,841055 EUR, sin equivaler a factura o presupuesto productivo.

Revisión3, 2026-11-13. Ejecución local autorizada de 02A–F y de V2-03 técnico, con commits separados y pruebas. Base de esta ejecución:4f332af; auditoría histórica de código65f1df4. Rama integration/verity-ecosystem; main sigue en f081f4c. La autorización no incluye publicación, despliegue ni aceptación humana.

Los nueve hitos conservan sus IDs. El [informe de ejecución local](v2-local-validation.md) es la referencia de cambios y resultados de esta revisión; las secciones de auditoría conservan los antecedentes. Las16 incidencias tienen correcciones implementadas; el cierre integrado y de calidad se acredita por separado. AUD010 pasa a P2 como endurecimiento defensivo: el servicio real ya capturaba errores DB ordinarios de telemetría. Distribución actual11P1/5P2 frente al histórico12/4. Las cuatro deudas TD-RAG/OPS no se cierran por estos ajustes.

## 1. Objetivo y situación real

Entregar Verity News 2.0 con noticias, MBA integrado para lectores y AI Observer privado, aceptado en local, ensayado y finalmente desplegado en https://verity.davlos.es. V1 ya está publicada allí según David y continuará durante la preparación. El VPS IONOS comunicado tiene Ubuntu 24.04, 6 CPU, 8 GB RAM, 240 GB y n8n; no se ha inspeccionado el servidor ni identificado el commit/esquema/imágenes de V1. main no equivale automáticamente a lo desplegado.

| Área | Evidencia disponible vigente | Bloqueo/pendiente actual |
| --- | --- | --- |
| Diagnóstico | V2-01 cerrado y16 correcciones posteriores implementadas. | Cierre de producto sujeto a gates/aceptación, no al diagnóstico. |
| Calidad (evidencia de cierre Hito 3, anterior a los cambios de Hito 4) |1538 pruebas backend,467 harness,145 integración Verity con replay actual y67 checkpoints Firebase; tipos/build correctos. QA-02 crítico100% documentado. MBA/frontend conservan evidencia anterior sin cambios de código. | Aceptación humana, revisión de candidata y45 advertencias frontend visibles. |
| Verity | DTO, identidad, cuotas/favoritos y RAG local con namespace/modelo explícitos, evidencia y retorno probado. | Revisión factual/UAT y controles/corte productivos. |
| Cliente/sesión | Caché/persistencia por identidad, perfil/entitlements tardíos, UI de cuotas y cambio real A→salida→B correctos. | Aceptación humana escritorio/móvil/teclado y revisión de candidata. |
| MBA | DTO público, frontera de telemetría, lotes pendientes y lectura real5/5 con snapshots idénticos. | Calidad/operación de IA según alcance, revisión de deuda residual y UAT. |
| Observer | Cuatro APIs y panel con administrador real; parcial real al detenerMBA; denegación de roles/revocación verificadas. | Configuración/privacidad y operación de la candidata final. |
| IA/RAG/operación | D3 local001/768/L2; calibración16/16+16/16 y validación31/32+32/32; replay64vectores/96consultas. Reserva histórica al cierre de Hito 3:0,601147EUR de4EUR; el acumulado vigente figura al inicio. | Aceptación/corte de RAG; OPS productivos y TD-DEP-001/002 permanecen con sus puertas. |
| Entrega | Plan/workflow preparados; todo este lote local y sin desplegar. | CI remoto, recetas/imágenes, inventarioV1/VPS, backup/retorno y aceptación. |

Fuentes: [auditoría](v2-audit.md), [backlog](v2-backlog.md), [matriz AC](v2-acceptance-matrix.md), [deuda](technical-debt.md), [especificación](spec.md) y [CALIDAD](../../CALIDAD.md). Los límites y fechas de las evidencias se conservan en los informes originales.

## 2. Qué cambia respecto al roadmap anterior

1. El antiguo V2-02 agrupaba demasiados riesgos. Ahora se divide en contratos y cinco lotes de corrección con una asignación única para las16 incidencias.
2. Autenticación ordinaria y DTO se corrigen conjuntamente antes de probar exposición/estado de cliente. El fallo no se limita a ocultar botones o a un único endpoint.
3. La integridad de análisis/favoritos y el control del arranque local se adelantan: no arrancar la cadena estándar con limpiezas automáticas sin control. QA-03 se separa en parte local y parte de entrega.
4. Cuotas, periodo, reserva/actualización atómica y métricas de usuario se tratan como un mismo contrato. No arreglar solo el nombre de un contador dejando el reset diario o la concurrencia incorrectos.
5. RAG deja de ser un trabajo paralelo indefinido: tiene decisiones y puertas explícitas en la ruta de cierre local. No hay candidata con AC01/AC12 incumplidos salvo cambio de alcance expresamente aceptado y reflejado antes en spec/UI.
6. Las pruebas acompañan a cada lote. V2-03 consolida la cadena, no estrena las regresiones al terminar toda la implementación. El feedback de CI remoto puede adelantarse si se autoriza su publicación; no se despliega por ello.
7. Los P2 requieren cierre o decisión explícita de aplazamiento; el plan no los descarta automáticamente. Se mantiene aceptación de David después de los bloqueos de seguridad, datos y funciones esenciales.

## 3. Hitos principales y puertas de salida

| ID conservado | Estado / alcance revisado | Puerta para avanzar |
| --- | --- | --- |
| V2-01 Auditoría | Cerrado como diagnóstico. Base del backlog/matriz. | Entregables disponibles; no da por cerrados los AC del producto. |
| V2-02 Correcciones | 02A–F y consolidación técnica local completadas; controles productivos mantienen puertas propias. | Once P1 corregidos con evidencia; P2 cerrados o aceptados como deuda con mitigación; RAG/OPS resueltos según capacidades entregadas. |
| V2-03 Integración local | Cerrado técnicamente: cadena67, calidad crítica, cualificación IA real V2 y replay SQL correctos. | Cadena completa navegador→Next→Verity/MBA→DB/Observer con identidad real de prueba, fallos y privacidad; QA01/02 y QA03-local satisfechos. |
| V2-04 Pruebas de uso | Cerrado en alcance local: ronda aceptada por David el 24 de noviembre y recorrido de versionado repetido sobre la compilación conjunta el 26. | Interfaz, roles y caché comprobados. Hallazgos editoriales aplazados registrados; no equivalen a aprobación de IA productiva ni de la candidata. |
| V2-05 Candidata | Iniciada con auditoría de compatibilidad RAG, decisión sobre replay y CI preliminar verde en be43968; alcance completo conservado, SHA sin congelar. | AC aplicables con evidencia, sin P0/P1 abiertos, decisiones de deuda explícitas y notas de versión. La compatibilidad histórica está acotada; el replay SQL actual, si se exige, necesita una ruta aislada y nueva evidencia. Identificar v2.0.0-rc.N. |
| V2-06 CI y revisión de entrega | Preparación/feedback puede empezar antes; cierre sobre resultado final. | Revisión completa y CI remoto verde sobre el SHA final. Si el merge cambia el SHA, repetir CI y comprobaciones afectadas antes de estable. |
| V2-07 Ensayo de entrega | Solo tras puertas locales, con destino/configuración concretos. | Paquete verificado, staging separado si capacidad lo permite, migraciones y restauración ensayadas, identidad/datos preservados y convivencia con V1/n8n. |
| V2-08 Sustitución controlada | Corte revisado en verity.davlos.es. | Artefactos productivos verificados, backup/política de escrituras, salud y recorridos esenciales correctos; retorno ejecutable. |
| V2-09 Estabilización | Ventana de observación acordada, no una duración inventada. | Servicio estable, alertas/backups comprobados, deuda residual y manual operativo entregados; retirar V1 solo cuando sea seguro. |

La ruta de avance sigue siendo local → aceptación → candidata → entrega → producción. Una revisión de código o una imagen arrancada no sustituye las puertas de uso, datos o funcionamiento real.

## 4. Desglose de V2-02 y asignación completa de incidencias

AUDnnn abrevia V2-AUD-nnn. Los lotes02A–F ya tienen implementación local. Esta tabla conserva su alcance y pruebas exigidas; los estados por incidencia y el cierre de integración están en el informe de ejecución.

| Subhito | Incidencias / tareas | Trabajo y prueba de cierre | Dependencias |
| --- | --- | --- | --- |
| V2-02A Contratos y estrategia de prueba | Sin cerrar incidencias por documentación. QA-02 y decisiones de sección6. | Fijar campos públicos/privados, identidad/estado/persistencia, contador/periodo y concurrencia, éxito de dominio ante fallo de telemetría y protección de favoritos. Convertir los contraejemplos auditados en casos de regresión especificados. | Revisión del roadmap. Preparar contratos antes del código; cambios funcionales de producto se acuerdan con David. |
| V2-02B Identidad y exposición servidor | AUD001/005/011. | Unificar DTO/enmascarado y comprobación de sesión/cuenta. Probar anónimo/lector/administrador/autorizado, cuenta revocada/deshabilitada y cero diagnóstico privado en ambas APIs públicas. | Contratos 02A; respetar D2 y entitlements existentes. |
| V2-02C Estado cliente y acción administrativa | AUD002/003/004/009. | Claves por identidad, purga/cancelación, persistencia permitida y perfil resistente a respuestas tardías; Bearer en refresco. Probar A→anónimo→B, cierre abrupto, localStorage y operación401/403/éxito admin. | 02A; acordar DTO/sesión con 02B antes de cerrar el flujo. No comparte archivos con otra tarea sin propietario. |
| V2-02D Integridad y arranque local | AUD010/012 y QA-03-local. | Conservar COMPLETED si falla telemetría, evitar proveedor duplicado y proteger favoritos durante limpieza concurrente. Hacer explícita/desactivable la ejecución local de jobs y efectos de bootstrap. Probar concurrencia/cascada en DB desechable y fallos completeRun/failRun. | 02A y recursos aislados. Puede desarrollarse junto a 02B/C con propiedad exclusiva; debe cerrarse antes del arranque estándar de integración y no espera a consumo. |
| V2-02E Consumo coherente | AUD006/007/008/015 y contrato de TD-OPS-002. | Contador/periodo canónicos, cuota antes del proveedor, operaciones atómicas/reservas y métrica propia por usuario. Probar fronteras, cambio de periodo, dos peticiones simultáneas, fallo y reinicio; datos persistentes coherentes. | Decisión de contrato 02A; identidad 02B; coordinar ledger/presupuesto O2, evitando dos soluciones incompatibles. |
| V2-02F Resiliencia y uso | AUD013/014/016; advertencias relevantes. | Validar fuente por contrato, parcial correcto, lotes acotados que progresan y perfil con error/reintento. Probar fuente200 malformada,501+ artículos, fallos500/red y recuperación. | 02A; mantener política de denegación y límites definidos. Puede adelantarse en archivos independientes. |

No hay incidencias omitidas:02B=3,02C=4,02D=2,02E=4,02F=3; total16. La clasificación vigente es once P1 y cinco P2; el histórico de auditoría era12/4 antes de precisar AUD010. AUD015 se adelanta al lote de consumo por compartir su contrato, aunque su prioridad sea P2.

Orden recomendado de arranque:02A →02B; después 02C y 02D con coordinación;02E tras su contrato, y 02F en cuanto no comparta archivos/recursos. El orden expresa dependencias y riesgo, no seis cambios masivos ni obligación de esperar a todas las tareas para ejecutar una prueba. Cada incidencia mantiene su propio commit/revisión/evidencia cuando resulte coherente.

## 5. Recorridos críticos de RAG y operación

| Recorrido | Deuda | Preparación y puerta explícita |
| --- | --- | --- |
| R1 Compatibilidad/evidencia | TD-RAG-001. | En 02A identificar rutas activas y diagnóstico faltante; preparar protocolo sin red. Antes de nueva llamada, presupuesto y alcance propios. Resolver contadores/formatos sin relajar límites y validar evidencia/abstención con resultados versionados. |
| R2 Recuperación/índice | TD-RAG-002. | Definir junto a R1 espacio/modelo y criterios; elegir con evaluación válida, probar índice paralelo/backfill reanudable, compatibilidad y retorno en datos aislados. No mezclar embeddings o puntuar reservado indebidamente. Cerrar AC01/AC12 antes de candidata. |
| O1 Retención operativa | TD-OPS-001. | Diseñar mantenimiento/identidad/preview y probarlo en datos desechables antes de certificar cumplimiento. Preparar programación/alertas antes de V2-07. La activación de una purga sobre datos reales sigue siendo una operación revisada aparte. |
| O2 Presupuesto global IA | TD-OPS-002. | Fijar importe/periodo con David y diseñar junto a 02E reservas persistentes/atómicas, tratamiento de coste desconocido, fallos y reinicios. Cerrar antes de habilitar IA compartida de pago. Los rate limits no acreditan límite de factura. |

R1/R2 comienzan por diagnóstico/diseño temprano, no quedan para después de UAT. Su evaluación real y migración se ejecutan solo con las puertas pertinentes satisfechas. La calidad real no se cierra con dobles. Se pueden seguir corrigiendo datos/UX mientras se resuelve una dependencia externa; ninguna se olvida al congelar candidata.

Si David decide una v2.0 de alcance reducido, habrá que describir qué función deja de entregarse, cómo se desactiva/presenta y qué AC cambian; obtener aceptación antes de la candidata. Esta revisión no aprueba retirar RAG, dejar búsqueda/chat afectados o posponer consumo/retención sin una mitigación verificable.

## 6. Decisiones que se deben concretar antes de sus cambios

| Decisión / contrato | Preparación propuesta | Regla de avance |
| --- | --- | --- |
| DTO y acceso a análisis | Lista de campos públicos, privados e internos; mismo comportamiento en noticias/búsqueda y API directa/proxy MBA. | Restaurar la separación exigida por spec; cualquier cambio de derecho/desbloqueo se presenta antes de implementar. |
| Sesión y persistencia | Cuenta actual/revocación, respuestas tardías y allowlist de caché persistible. | Asegurar aislamiento por UID y denegar ante fallo de identidad; no crear una identidad alternativa a Firebase. |
| Cuotas de análisis/chat | Tabla de plan, contador canónico y periodo según contrato vigente; aclarar divergencia mensual/diaria detectada. | Corregir conjuntamente paso controlador, reset y persistencia; no inventar una cuota comercial nueva. |
| Reserva y coste | Mecanismo persistente que coordine cuota personal y presupuesto global sin contabilizar dos veces; fallo/reintento/reinicio definidos. | Importe/periodo aprobados antes de habilitar gasto compartido. Los ensayos actuales conservan sus techos menores y comparten además el máximo acumulado de4EUR aprobado; las autorizaciones históricas siguen cerradas. |
| Éxito y limpieza | Fallo de telemetría separado de resultado de dominio; favoritos protegidos hasta el borrado efectivo. | Prueba de DB concurrente y reintento, no solo mocks secuenciales. |
| RAG y capacidades incluidas | Determinar rutas activas, evidencia y alcance pretendido. | Alcance final explícito; no declarar cerradas AC01/AC12 sin resolver sus condiciones. |

David decide alcance, reglas de producto y presupuesto; el asistente prepara contratos técnicos, alternativas y evidencias. No es necesario interrumpir cada ajuste reversible de implementación una vez aprobado su alcance. David aprobó mantener los límites mensuales existentes (500/5000 análisis;20/200 chats), corregir el texto de la interfaz y reservar hasta4EUR acumulados para esta campaña de pruebas. No se añade cuota diaria ni presupuesto productivo nuevo.

## 7. Pruebas, aceptación local y CI

Por incidencia: reproducir primero el defecto con una regresión relevante, corregir, revisar y repetir. Mantener unitarias, tipos, lint y cobertura proporcionalmente; las zonas críticas100/80/0 y los umbrales existentes no se rebajan. Probar ambos lados de cada permiso y las fronteras de coste, no solo el éxito.

En 02B/C: aislamiento A→anónimo→B en navegador y almacenamiento, respuestas tardías y sesiones revocadas. En 02D/E: DB desechable para concurrencia, cascadas y reservas. En 02F: contratos rotos y disponibilidad parcial. Las simulaciones permiten aislar causas, pero no certifican Firebase/IA/DB reales.

| Tarea QA existente | Ubicación revisada |
| --- | --- |
| QA-01 Cadena completa | Integraciones parciales por lote; consolidación V2-03 con navegador, ambas APIs/DB, Firebase staging y Observer. Todos los flujos incluidos y roles de prueba. |
| QA-02 Zona crítica | Casos de regresión desde 02A y con cada corrección; cierre antes de V2-03/candidata. Fortalecer asserts que actualmente aceptan el comportamiento incorrecto. |
| QA-03-local | Preparar en 02D antes del arranque estándar: destinos, jobs, timezone y bootstrap explícitos. No arrancar contra bases de desarrollo/producción por comodidad. |
| QA-03-entrega | Recetas Node/Prisma, migraciones separadas, salud/DB, puertos y secretos de imágenes antes de V2-07; no duplica la parte local. |
| QA-04 Pruebas de David | Guion temprano, ejecución formal V2-04 después de P1/gates locales: primera ronda y repetición de correcciones; anotar dispositivos, tareas y resultados. |
| QA-05 Dependencias/CI | Revisar avisos/dependencias durante correcciones y compatibilidad antes de candidata. Preparar CI pronto; ejecutarlo remotamente al autorizar publicación y cerrar sobre SHA final. |

La consolidación local exige cerrar los11P1 vigentes (12 históricos antes de reclasificar AUD010), las dependencias RAG/OPS aplicables y la cobertura de comportamiento crítica. Los P2 se corrigen o se aceptan expresamente con responsable/mitigación/condición de revisión; si impiden una tarea UAT o un AC incluido, no pueden aplazarse para aprobarlo.

No hay aceptación global por sumar tests. David acepta tareas del [guion local](v2-acceptance-matrix.md) y alcance final; una incidencia nueva puede reabrir lote o hito. Toda corrección posterior a candidata repite los checks afectados y CI sobre su nuevo SHA.

## 8. Entrega, datos de V1 y convivencia con n8n

Se mantiene la estrategia anterior, posterior al cierre local: inventario de V1/VPS en modo lectura, recetas revisables, ensayo separado y cambio controlado. Falta dominio de staging, acceso autorizado, proxy/TLS, capacidad libre y versión/esquema real de V1. Esos datos no impiden la revisión/corrección local.

Conservar usuarios/UID del Firebase productivo, perfiles, favoritos, cuotas, suscripciones y datos válidos. El proyecto de staging768c7 no sustituye al Firebase de producción. No convertir suscripciones en administración ni elevar roles de usuarios masivamente. Migraciones Verity/MBA separadas; ensayo con copia autorizada/saneada o fixtures representativos, nunca reset/seeds de test en producción.

Identificar imágenes/SHA/configuración finales. Si integrar con main genera otro SHA, repetir CI y comprobaciones afectadas. NEXT_PUBLIC queda incorporado al compilar: el frontend de producción puede requerir otro artefacto que staging; comprobar su configuración e identidad antes del corte, sin heredar la aceptación de la imagen anterior automáticamente.

Probar backup/restauración y compatibilidad de datos con retorno. Definir ventana de cambio, tratamiento de escrituras, pérdida/tiempo de recuperación aceptables y señales de rollback. Volver a la imagen anterior no garantiza recuperar datos; una restauración puede perder escrituras posteriores. Mantener V1 recuperable durante la ventana acordada y volver a comprobar los flujos si hay retorno.

Medir CPU/RAM/disco y carga de n8n antes de alojarV1/candidata a la vez; 8 GB nominales no prueban capacidad. Usar proyectos/redes/volúmenes propios, DB privadas y proxyHTTPS con rutas explícitas. Preservar contenedores, certificados y configuración de n8n; construir imágenes fuera del VPS o secuencialmente si compiten por recursos. [Plan técnico](staging-deployment-plan.md).

## 9. Estado de salida y próximo paso

Objetivo final: alcance acordado y AC aplicables cerrados sobre el SHA/artefactos finales, aceptación local y desplegada, datos/identidad preservados, CI remoto correcto, ensayo de entrega/retorno y estabilización completados. Las deudas residuales se documentan y aceptan; no se oculta una función incluida rota.

Ahora: V2-03 cerrado técnicamente según el [expediente de cierre](hito3-closure.md) y V2-04 cerrado en su alcance local tras la aceptación de interfaz del 24 de noviembre y la repetición integrada del 26. AC01/AC12 conservan aceptación de producto/corte posterior y AC01 mantiene revisión factual aplazada; QA-02 crítico acreditado. Corresponde preparar V2-05 sin presentar la verificación de navegador como aprobación de la candidata. QA-05 reduce a cero los críticos reportados; TD-DEP-001/002 conservan dos avisos altos condicionados pendientes de revisión. TD-OPS-002 permanece como puerta antes de IA productiva compartida; el guard de 4 EUR es exclusivamente de pruebas. La publicación de la rama de integración se comprueba por separado y no implica fusión ni despliegue.

## Seguimiento Hito4: fuentes reales y metodología (2026-11-14)

David confirma los recorridos funcionales y solicita evaluar RSS/contenido/modelos reales según METODOLOGIA_ANALISIS_IA.md. [Primer resultado editorial](hito4-real-sources-results.md): sondas reales,12 generaciones y comparación pareada exploratoria; contratos/citas/magnitudes y estimación de costes corregidos. No equivale a validación independiente ni a cadena completa. Últimos ajustes1.2.1/1.1.1 conservan prueba offline y validación real pendiente al cambiar los cuerpos. Actualización posterior: Jina gratuito comunicado por David y extracción/ingesta acotada con standard/deep reales completadas; verificación de permisos/cache y contrato Observer corregidos. Esto no certifica todos los RSS ni el índice real. Antes de certificar candidata: corpus congelado, validación independiente, RAG sobre noticias reales, caché por versión y revisión del modelo antes de su cambio de alias anunciado. V1/VPS siguen sin sustitución.


## Seguimiento tras la calibración del 16 de noviembre

Corregir la atribución de identidades/roles no explícitos y la generación de citas, conservar las entradas/referencias/rúbrica y reevaluar la receta. No abrir la validación independiente con el resultado actual. El ensayo anterior dirigido de 2/2 no sustituye el resultado completo de 5/7; tampoco se combinan aprobados de recetas distintas para declarar éxito.

Después corresponde validar el conjunto reservado con receta congelada, actualizar de forma controlada la sesión local y completar la cadena UI→API→DB/Observer y la aceptación humana afectada. La última repetición utilizó cliente/parser reales sobre textos congelados; no importó sus siete resultados a UAT ni acreditó automáticamente todo el sistema desde la interfaz. Los 48/48 tests específicos y la última suite completa de backend de 1.664/1.664 tienen alcances distintos.

La secuencia posterior se mantiene: cierre de Hito 4 → candidata y revisión del trabajo local → CI final → ensayo de entrega/retorno → sustitución controlada de V1 → estabilización. Las secciones anteriores conservan antecedentes fechados; esta actualización y su informe enlazado fijan el estado actual, sin cerrar los bloqueos de operación o entrega.


### Actualización de la puerta siguiente — receta 1.2.4

La corrección y el nuevo lote están realizados según el informe vigente. Resolver la generación de citas con evidencia estructurada/verificable, conservar la puerta de calibración y cualificar la receta final, incluido el parser corregido después del ensayo. La validación independiente sigue cerrada. No se abren nuevos ensayos de pago por el mero remanente del subtecho anterior. Después se mantienen UAT integral y los hitos de candidata, CI, entrega y sustitución controlada.


### Seguimiento de la selección estructurada — 2026-11-21

La implementación offline del mecanismo ya está completada. La reserva estimada de un lote de siete peticiones es 0,342067 EUR; no se ha consumido. Restan 1,841055 EUR de la campaña. El cierre editorial exige calibración completa de la receta final y revisión humana: no se sustituye por cobertura, compatibilidad legacy o selección vacía. Tras esa puerta se mantienen validación reservada, actualización controlada de UAT y pruebas de uso integrales antes de candidata/CI/entrega.


### Calibración real 1.3.0 terminada — 2026-11-21

La preparación offline anterior se ha ejecutado sin cambiar parámetros durante el lote. El protocolo/literalidad mejora, pero no cierra la calidad editorial. La ficha JSON y el informe registran valores efectivos, hashes, scores antes/después del backend, longitudes, tokens y tres selecciones incompletas. Se conservan UAT integral, aceptación y los hitos posteriores de candidata/CI/entrega. No se inicia la validación reservada ni se modifica V1/VPS.

### Calibración real 1.3.2 registrada — 2026-11-23

El ensayo produjo 7/7 análisis y 6/7 conformes con el protocolo. La revisión editorial provisional obtuvo 1/7 conformes, con críticos en Robots y Peinado. Se retoma el guion funcional local con noticias, persistencia, caché, roles, MBA y Observer. La preparación de una candidata sigue condicionada a la aceptación local y al tratamiento explícito de los pendientes aplicables. Las nuevas calibraciones se aplazan hasta disponer de un historial más amplio de noticias en la base de datos. La validación editorial reservada sigue cerrada. [Informe 1.3.2](hito4-calibration-v132.md).
