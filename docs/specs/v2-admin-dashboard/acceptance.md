# Criterios de aceptación ADM

**Objetivos, no resultados.** Fecha: 10 de diciembre de 2026. Todos los criterios funcionales pendientes. Base `6487805b41094e1ccaa07a94ffcb06eef9aff056`. El coordinador registra preparación A con evidencia/SHA; no convierte estos criterios en aprobados.

| ID | Paquete | Criterio y prueba mínima |
| --- | --- | --- |
| ADM01 | B | Invitado/FREE/PREMIUM denegados en UI/proxy/API directa:401/403 y cero consultas sensibles antes de autorizar. |
| ADM02 | B/C | Rol desde token firmado+registro actual, sin caché permisiva. Probar vencido/revocado, bloqueado, rol retirado, Firebase caído y claims de tipo incorrecto. |
| ADM03 | B | `/admin` con nueve secciones/enlaces Observer/retorno lector; menú ausente para lectores y enlaces profundos protegidos. |
| ADM04 | B/D/E | Métricas con fuente/periodo/fecha/cobertura; desconocido=null, cero conocido. Parcial/antiguo visibles, sin históricos inventados; caída MBA no oculta Verity. |
| ADM05 | B | Abrir/filtrar/paginar/recargar no genera RSS/IA/índice/correos/perfiles/mantenimiento; comprobar red y snapshots DB desechable. |
| ADM06 | B/C | Usuarios paginados/orden estable, identidad/perfil nullable separados; sin chats/búsquedas/favoritos ajenos y sin filtrar objetivo a actores denegados. |
| ADM07 | C | Plan/concesión temporal afecta permiso efectivo/caducidad, conserva consumo/gasto. Defaults 500/5.000 análisis y 20/200 mensajes mensuales; cuota sola no habilita chat. |
| ADM08 | C | Bloquear/reactivar/revocar separados, auditados y sin borrado. Operador no afecta admin/owner ni se eleva; probar API directa y target manipulado. |
| ADM09 | C | Delegación/retirada solo owner verificado, con reautenticación/MFA según política; token antiguo tras alta no habilita, retirada deniega siguiente petición. |
| ADM10 | C | Dos mutaciones simultáneas no eliminan última propiedad. Coordinador abarca vías permitidas y falla cerrado si falta exclusión; sin contar solo en cliente o asumir atomicidad Firebase/DB. |
| ADM11 | D | Catálogo editable conecta worker real; preserva IDs/categorías/cuerpos/paywall/análisis/favoritos. SSRF y redirecciones inseguras denegadas. |
| ADM12 | D | Ingesta feed/lote y MBA con límites/exclusión/idempotencia; conteo único e intento/éxito/fallo durable. Placeholder no es historial. Lecturas no escriben. |
| ADM13 | E | Ajustes enumerados/tipados/versionados/vigentes; conflicto 409 y readback. Sin ENTERPRISE/diarios implícitos, claves libres o editor de secretos. |
| ADM14 | C/E | Intención auditada antes de mutar y resultado/motivo durables. Doble clic/reintento no duplica; misma clave/payload distinto 409. Parcial reconciliable sin rollback inventado. |
| ADM15 | E | Ledger canónico de 4 EUR inalterable/reservas preservadas/IA offline bloqueada. Retención en preview sin borrar; 40 GiB lógico/margen de 5 GiB etiquetados. Copias exclusivas hasta terminar restore/rotación. |
| ADM16 | B/F | Móvil/foco/teclado/táctil/errores/filtros/tablas usables; Chromium/Firefox y WebKit si disponible; registrar dimensiones/emulación frente a hardware. |
| ADM17 | F | Sin secretos ni contenidos privados en respuesta/log/caché/exportación; A→logout→B y CSV saneado. Sin SQL/shell/socket Docker/purge/restauración sobre activo/eliminación de usuarios. |
| ADM18 | F | Gates al SHA final, sin P0/P1, revisión David y evidencia completa. Reintegración revisada/regreso fase 2; sin despliegue. |

## Evidencia

Por ID: estado, SHA exacto y dirty/clean, entorno/destinos, datos, comando, esperado/observado, artefacto saneado, incidencia y repetición. Passed refiere ejecución; contrato/mock/screenshot no prueba implementación completa.

Unitarias con dobles. Integración en bases nuevas desechables y propiedad verificada. Firebase cloud solo staging e identidades efímeras propias. Nunca bloquear/revocar cuenta personal para simular baja. Preservar corpus habitual; ensayos destructivos aislados.

Sin instrumentación, estado honesto, no inventar telemetría ni activar Analytics. Si no se verifican última autoridad, MFA requerido o adaptador, mantener mutación cerrada y paquete no completo.
