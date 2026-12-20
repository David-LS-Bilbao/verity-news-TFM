# Criterios de aceptación ADM

Fecha: 10 de diciembre de 2026. La tabla principal conserva los objetivos de la feature completa. El alcance histórico de B se registra debajo y en [su informe](package-b-results.md); el avance posterior de C se registra en su propia sección y [evidencia](package-c-results.md). Las evidencias posteriores de [D](package-d-results.md) y [E](package-e-results.md) constan al final de esta matriz. Véase el [cierre local de F](package-f-final.md) para ADM16–ADM18 y los límites pendientes. Base consolidada `6487805b41094e1ccaa07a94ffcb06eef9aff056`; lote B desde `03a5a8d`, identificado finalmente por el commit que incorpora su evidencia.

| ID | Paquete | Criterio y prueba mínima |
| --- | --- | --- |
| ADM01 | B | Invitado/FREE/PREMIUM denegados en UI/proxy/API directa:401/403 y cero consultas sensibles antes de autorizar. |
| ADM02 | B/C | Rol desde token firmado+registro actual, sin caché permisiva. Probar vencido/revocado, bloqueado, rol retirado, Firebase caído y claims de tipo incorrecto. |
| ADM03 | B | `/admin` con nueve secciones/enlaces Observer/retorno lector; menú ausente para lectores y enlaces profundos protegidos. |
| ADM04 | B/D/E | Métricas con fuente/periodo/fecha/cobertura; desconocido=null, cero conocido. Parcial/antiguo visibles, sin históricos inventados; caída MBA no oculta Verity. |
| ADM05 | B | Abrir/filtrar/paginar/recargar no genera RSS/IA/índice/correos/perfiles/mantenimiento; comprobar red y snapshots DB desechable. |
| ADM06 | B/C | Usuarios paginados/orden estable, identidad/perfil nullable separados; sin chats/búsquedas/favoritos ajenos y sin filtrar objetivo a actores denegados. |
| ADM07 | C | Plan/concesión temporal afecta permiso efectivo/caducidad, conserva consumo/gasto. Incluye propietario sobre sí mismo con admin/owner estrictos; rechazar otro owner, claims malformados y campos administrativos. Defaults 500/5.000 análisis y 20/200 mensajes mensuales; cuota sola no habilita chat. |
| ADM08 | C | Bloquear/reactivar/revocar separados, auditados y sin borrado. Operador no afecta admin/owner ni se eleva; probar API directa y target manipulado. |
| ADM09 | C | Delegación/retirada solo owner verificado, con reautenticación/MFA según política; token antiguo tras alta no habilita, retirada deniega siguiente petición. |
| ADM10 | C | Dos mutaciones simultáneas no eliminan última propiedad. Coordinador abarca vías permitidas y falla cerrado si falta exclusión; sin contar solo en cliente o asumir atomicidad Firebase/DB. |
| ADM11 | D | Catálogo editable conecta worker real; preserva IDs/categorías/cuerpos/paywall/análisis/favoritos. SSRF y redirecciones inseguras denegadas. |
| ADM12 | D | Ingesta feed/lote y MBA con límites/exclusión/idempotencia; conteo único e intento/éxito/fallo durable. Placeholder no es historial. Lecturas no escriben. |
| ADM13 | E | Ajustes enumerados/tipados/versionados/vigentes; conflicto 409 y readback. Sin ENTERPRISE/diarios implícitos, claves libres o editor de secretos. |
| ADM14 | C/E | Intención auditada antes de mutar y resultado/motivo durables. Doble clic/reintento no duplica; misma clave/payload distinto 409. Parcial reconciliable sin rollback inventado. |
| ADM15 | E | Ledger canónico de 4 EUR inalterable/reservas preservadas/IA offline bloqueada. Retención en preview sin borrar; 40 GiB lógico/margen de 5 GiB etiquetados. Copias exclusivas hasta terminar restore/rotación. |
| ADM16 | B/F | Móvil/foco/teclado/táctil/errores/filtros/tablas usables; Chromium/Firefox y WebKit si disponible; registrar dimensiones y emulación. Hardware real aplazado según [TD-ADM-005](../verity-ecosystem/technical-debt.md#td-adm-005--validación-en-dispositivos-físicos). |
| ADM17 | F | Sin secretos ni contenidos privados en respuesta/log/caché/exportación; A→logout→B y CSV saneado. Sin SQL/shell/socket Docker/purge/restauración sobre activo/eliminación de usuarios. |
| ADM18 | F | Gates al SHA final, sin P0/P1, revisión David y evidencia completa. Reintegración revisada/regreso fase 2; sin despliegue. |

## Evidencia

Por ID: estado, SHA exacto y dirty/clean, entorno/destinos, datos, comando, esperado/observado, artefacto saneado, incidencia y repetición. Passed refiere ejecución; contrato/mock/screenshot no prueba implementación completa.

Unitarias con dobles. Integración en bases nuevas desechables y propiedad verificada. Firebase cloud solo staging e identidades efímeras propias. Nunca bloquear/revocar cuenta personal para simular baja. Preservar corpus habitual; ensayos destructivos aislados.

Sin instrumentación, estado honesto, no inventar telemetría ni activar Analytics. Si no se verifican última autoridad, MFA requerido o adaptador, mantener mutación cerrada y paquete no completo.

## Estado observado tras B

Evidencia detallada, comandos, entorno y limitaciones en [package-b-results.md](package-b-results.md). Estado referido al lote B desde `03a5a8d` y a su commit de resultado; no sustituye los gates al SHA final de F.

| ID | Estado de B | Pendiente |
| --- | --- | --- |
| ADM01 | Verificado: invitado/FREE/PREMIUM denegados en UI y proxy, lectores denegados en ambos servidores; autorización antes de DB/directorio/archivos probada. | Repetir como regresión al ampliar escrituras. |
| ADM02 | D2 reutilizado y probado con dobles; staging real confirma los tres roles actuales. | Owner/capacidades y matriz cloud de cambios de autoridad pertenecen a C/F. No se retira el rol de David para probarlo. |
| ADM03 | Verificado: nueve secciones, Observer y retorno lector, navegación privada oculta al denegar. | Aceptación visual de David y regresión F. |
| ADM04 | Verificado en B: fuentes/fechas/desconocidos, degradación MBA y stale con dobles; lecturas reales en ambos dominios. | Historial de ingesta/operación e instrumentación D/E. |
| ADM05 | Verificado: huellas de DB desechable intactas y cero mutaciones administrativas en navegador; ledger canónico intacto. | Repetir al incorporar acciones. |
| ADM06 | Verificado en B: páginas Firebase acotadas, cursor/detalle y perfiles nullable, sin upsert ni contenido privado. | Búsqueda/reconciliación acotada y gestión en C. Orden de paginación SDK, no promesa de snapshot global inmutable. |
| ADM07-ADM15 | No cerrados. B solo muestra políticas/sistema/presupuesto. | Auditoría, permisos y acciones C-E con sus pruebas. |
| ADM16 | Básico B verificado en Chromium escritorio y móvil emulado, sin overflow en cinco vistas y con salto al contenido por teclado. | Firefox/WebKit no instalados; dispositivos físicos, matriz completa y revisión humana en F. |
| ADM17-ADM18 | No cerrados. B incluye DTO saneado y pruebas de caché por identidad. | Privacidad/exportaciones, gates finales, aceptación y reintegración en F. |

## Estado observado tras C — 14 de diciembre

Evidencia en [package-c-results.md](package-c-results.md), base `f9ba3d3` y commit del lote. La tabla B conserva sus resultados históricos.

| ID | Resultado C | Puerta restante |
| --- | --- | --- |
| ADM02/ADM06 | D2 actual, política común, consulta paginada y exacta por UID, 404 sin crear perfil. | Repetir regresión al ampliar operaciones. |
| ADM07 | Overlay con inicio/caducidad efectivo en auth, proyecciones y reserva/informe mensual; base/consumo preservados. Prueba real de concesión con cuenta propia efímera. | UAT editorial/roles ampliada de F y candidata final. |
| ADM08 | Bloqueo/reactivación y revocación separados, auditados; verificados en Firebase real con cuentas nuevas propias, retiradas después. | Revisión humana del flujo sobre cuentas controladas. |
| ADM09 | Owner/capacidades/frescura/TOTP implementados y cubiertos con dobles. Sin prueba TOTP se devuelve MFA_REQUIRED. | Primer propietario personal activado con autorización explícita y readback el 14 de diciembre; TOTP cloud permanece bloqueante para delegación amplia (TD-ADM-001). |
| ADM10 | Propiedad inmutable en web, CLI genérica retirada, mutex más barrera durable; concurrencia/pérdida de sesión verificadas en PostgreSQL desechable. | Transferencia/retirada de propiedad fuera de la UI inicial; primer bootstrap exige procedimiento explícito. |
| ADM14 | Intención antes de I/O, idempotencia/versiones/readback, estados inciertos y referencias auditables. Cuatro operaciones reales completadas. | Recuperación privilegiada controlada de resultados inciertos TD-ADM-002; E amplía auditoría a operación. |
| ADM16/ADM17 | Chromium escritorio/móvil emulado, detalle/auditoría/teclado y memoria por UID; sin contenidos privados en DTO. | Firefox/WebKit/dispositivos físicos y matriz completa F. |
| ADM11-ADM13/ADM15/ADM18 | No cerrados por C. | D/E/F y aceptación final, sin despliegue. |

## Estado observado tras D — 15 de diciembre

[Informe de pruebas](package-d-results.md) y [contrato](package-d-contract.md) para el código en 6e93a71. El resultado técnico es local y la aceptación final sigue abierta.

| ID | Resultado D | Comprobación pendiente |
| --- | --- | --- |
| ADM11 | Catálogo efectivo en el proceso de ingesta. Cambios de URL, pausas, conservación de datos y restricciones de red cubiertos. | Contrastar alternativas públicas para las 22 incidencias del [recorrido real](package-d-feed-checks.csv) en fase 2. |
| ADM12 | Ronda automática de Verity y operación manual real auditada. MBA deduplicó 100 entradas en dos sincronizaciones reales en base desechable. Historial, límites, exclusión y claves de idempotencia probados. | Incorporar medios reales a la campaña de MBA y validar su calidad editorial. |
| ADM14, ADM16 y ADM17 | Auditoría ampliada a fuentes, permisos, respuestas filtradas y Chromium de escritorio y móvil emulado. | Recuperación supervisada, pruebas de privacidad y matriz completa en E y F. |
| ADM13, ADM15 y ADM18 | Fuera del cierre de D. | Políticas, operación, aceptación y reintegración local. |

## Evidencia local de E · 15 de diciembre de 2026

| Criterio | Evidencia | Pendiente |
| --- | --- | --- |
| ADM13 | Versiones, cuotas efectivas, conflictos, límites y permisos en pruebas aisladas. | Aceptación por el propietario sin alterar sus cuotas por defecto. |
| ADM14 | Intención persistente, idempotencia, exclusión y tratamiento de incertidumbre. | Recuperación supervisada y revisión transversal en F. |
| ADM15 | Pausa en ambos módulos con dobles, presupuesto inalterado, retención sin borrado y [copia real verificada](package-e-results.md) mediante restauración aislada de ambas bases. | Integración desechable de Verity superada en F el 18 de diciembre. |
| ADM16–ADM18 | Validación parcial de escritorio y móvil emulado. | Matriz completa y reintegración tras revisión en F. |

## Primera revisión de F · 18 de diciembre de 2026

Véase el [informe de resultados y la lista de aceptación](package-f-results.md). ADM16 tiene evidencia en tres motores con escritorio y móvil emulado. ADM17 incluye denegaciones, cambio de cuenta, una muestra de respuestas privadas y el CSV estático de D. El 18 de diciembre David dio su conformidad a la revisión visual y funcional del panel local. El 20 de diciembre se aplazó la comprobación en dispositivos físicos hasta después del despliegue de V2.

## Dictamen de privacidad y seguridad · 18 de diciembre de 2026

**ADM17 · F-01 a F-03 verificadas en local.** La [auditoría](package-f-privacy-audit.md) conserva el diagnóstico original y la repetición con registros activos, errores controlados y motivos filtrados. Las tres incidencias dejan de bloquear la candidata. Antes de certificarla, repetir el cambio de cuenta, el botón Atrás y la recuperación de pestañas sobre la compilación definitiva. No existe una exportación CSV del panel que se pueda certificar.

El [informe de la candidata](package-f-candidate.md) conserva la evidencia intermedia. El [informe final](package-f-final.md) recoge la comprobación posterior de identidad, historial y cierre real.

**ADM18 en el corte intermedio.** Se mantiene la conformidad visual comunicada por David. En ese momento faltaban la revisión del cambio completo, los controles sobre el commit definitivo y la reintegración revisada. La prueba en hardware real se sigue por separado como [TD-ADM-005](../verity-ecosystem/technical-debt.md#td-adm-005--validación-en-dispositivos-físicos) y no bloquea la validación local.

## Resultado final del 20 de diciembre

ADM16–ADM18 quedan cerrados en el alcance local descrito en el [cierre local de F](package-f-final.md). Las limitaciones de Google, IAM, TOTP, recuperación operativa y dispositivos físicos permanecen expresas. La campaña V2 retoma la fase 2.
