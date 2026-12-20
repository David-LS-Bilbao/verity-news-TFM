# Contratos del dashboard y alcance implementado

Fecha: 10 de diciembre de 2026. Este documento conserva el diseño completo, con rutas futuras. Las consultas efectivamente implementadas en B se enumeran en [package-b-contract.md](package-b-contract.md): seis rutas Verity, overview MBA y proxy Next; sistema/espacio se agregan en el overview Next, sin endpoints directos `/system` o `/storage`. Las lecturas Observer existentes se reutilizan. C implementa `/authority`, `/users/:uid/access`, `/audit`, `/operations/:id` y cuatro mutaciones de acceso según [package-c-contract.md](package-c-contract.md). D unifica catálogo, historial y escrituras en `/api/admin/feed-management` en cada backend según [contrato D](package-d-contract.md). Las rutas de fuentes separadas de las tablas siguientes son propuestas históricas. El [paquete E](package-e-results.md) implementa políticas y mantenimiento bajo `/api/admin/operational-policy` en el perfil local persistente. El proxy Next usa `/api/internal/admin/operational-policy`.

## Sobre común

Dominio propio por backend; proxy Next agrega lecturas autorizadas con Bearer y secreto interno solo donde exige contrato existente. Cada servidor verifica [permissions.md](permissions.md) antes de leer/escribir. No joins directos de Verity con tablas MBA.

```json
{
  "success": true,
  "data": {},
  "meta": {
    "schemaVersion": "verity-admin/v1",
    "observedAt": "2026-12-10T00:00:00.000Z",
    "period": { "from": null, "to": null, "timezone": "UTC" },
    "sources": [{ "key": "verity", "state": "available", "asOf": "2026-12-10T00:00:00.000Z" }],
    "partial": false
  }
}
```

Fuente: available/unavailable/stale/not_instrumented. Métrica: value, unit, state, source, asOf; valor desconocido null. Serie: instrumentedSince, sin puntos inventados anteriores. Cero solo conocido. No sumar poblaciones incompatibles.

Fechas ISO8601 UTC; UI puede mostrar Europe/Madrid indicando zona. Importes microEUR enteros serializados como string decimal; distinguir estimated/reserved/reported_billing. Techo de 4 EUR del ledger canónico, nunca política editable.

Cursor opaco, limit 20 por defecto/máximo100 y orden estable. Usuarios Firebase por páginas acotadas, no barrido completo al abrir. Validar filtros/rangos antes de consultar. Caché por identidad/ámbito, sin omitir autorización actual. Respuestas administrativas privadas no-store; la caché agregada de medición server-side no autoriza.

## Lecturas previstas

| Backend/ruta objetivo | Paquete | Datos/permiso |
| --- | --- | --- |
| Verity `GET /api/admin/overview` | B | Implementado: resumen propio/procedencia con D2 actual; admin.read es nombre de política objetivo, no un claim nuevo. |
| Verity `GET /api/admin/users` y `/:uid` | B/C | Identidad mínima/perfil nullable, users.read; no crear perfiles. |
| Verity `GET /api/admin/access-policies` | B/E | Políticas efectivas/versiones. |
| Verity `GET /api/admin/sources` y `/ingestions` | B/D | Catálogo/historial reales; no placeholder como éxito. |
| MBA `GET /api/admin/overview` y `/operations` | B/D | Cobertura y trabajos propios, parcial explícito. |
| Ambos `/api/admin/ai-usage/{overview,runs,prompts,compare}` | B | Lecturas existentes; conservar auth/secreto/DTO saneado. |
| Verity `GET /api/admin/system` y `/storage` | B/E | Adaptador autorizado; sin claves/rutas editables/portal 3166. |
| Verity `GET /api/admin/audit` | C | Auditoría transversal de identidad/acceso, saneada y paginada. La auditoría de operaciones de dominio MBA se completa en D. |
| Verity `GET /api/admin/configuration` y `/operations/:id` | B/E | Parámetros permitidos y estado del trabajo. |

Congelar DTO finales antes de cada paquete. Una carcasa que devuelve fixtures como datos reales no cumple el contrato.

## Mutaciones previstas

| Caso | Ruta orientativa | Condición |
| --- | --- | --- |
| Plan/concesión | `PATCH /api/admin/users/:uid/access` | users.plan.write; campos permitidos, motivo, vigencia, versión. Sin roles/consumo. |
| Bloquear/reactivar | `POST /api/admin/users/:uid/status` | users.status.write; reautenticación/protección autoridad. |
| Revocar sesiones | `POST /api/admin/users/:uid/revoke-sessions` | users.sessions.revoke; separada de bloqueo. |
| Administración/delegación | `POST /api/admin/users/:uid/administration` | Owner, coordinación, auditoría; sin campo owner en UI inicial. |
| Catálogo Verity | `PATCH /api/admin/sources/:id` | sources.write, versión y URL segura; worker usa catálogo. |
| Sincronización sin IA | `POST /api/admin/sources/:id/sync` | sources.sync; lote enumerado, exclusión y límites. |
| Catálogo/sync MBA | Rutas existentes ajustadas | Capacidad específica, igual control en acceso directo. |
| Clasificar/analizar MBA | Rutas existentes ajustadas | mba.ai.request más guard/perfil/presupuesto; bloqueado offline. |
| Lectura E | `GET /api/admin/operational-policy` | Administración vigente. Política local, versión y 50 operaciones recientes. |
| Cuotas, pausa y vista previa | `POST /api/admin/operational-policy` | Propietario con autenticación reciente. Acciones `limits`, `pause` y `preview`. |
| Solicitar copia | `POST /api/admin/operational-policy` | Acción `backup` para propietario o capacidad `operations.backup.request`. Destino fijo y exclusión hasta verificar. |

Propuestas; sin SQL/shell/purge/restauración sobre activo/eliminación de usuarios o editor de prompts/modelos. El guard monetario manda antes del proveedor.

E agrupa las operaciones en un único recurso del perfil persistente. El proxy Next usa `/api/internal/admin/operational-policy`. Para E, el identificador de seguimiento es `data.id` y el GET del mismo recurso ofrece el historial con el estado. Un 202 solo confirma recepción. Véase el [contrato concreto y sus límites](package-e-results.md).

## Operación durable

Mutación con reason de 10-500 caracteres, expectedVersion si aplica e Idempotency-Key UUID. Actor UID del token. Registrar clave por actor+capacidad+objetivo+hash canónico del payload; mismo intento devuelve operación existente, distinto payload con misma clave 409. Reintento no vuelve a gastar/duplicar.

Trabajo asíncrono acepta 202 con operationId, estado y URL de consulta, nunca completado anticipado. Estados: pending/running/completed/failed/partial/reconciliation_required. Mutación sin tarea confirma 200 tras lectura posterior. Fallo incierto exige parcial/reconciliación; no inventar rollback entre Firebase y PostgreSQL.

Intención durable antes de escritura sensible o rechazar. Evento final: identificador, actor, objetivo, acción, motivo, versión previa/nueva, antes/después permitido, fechas, resultado, request/correlationId. Sin tokens/claves/contraseñas/cuerpos privados/headers arbitrarios. No editar auditoría desde UI.

## Errores

Sobre success:false y error:{code,message,requestId}, mensaje saneado. AUTH_REQUIRED 401, IDENTITY_INVALID 401, CAPABILITY_REQUIRED 403, REAUTH_REQUIRED 403, MFA_REQUIRED 403, VALIDATION_ERROR 400, NOT_FOUND 404 con permiso, VERSION_CONFLICT 409, IDEMPOTENCY_CONFLICT 409, OWNER_PROTECTED 409, RATE_LIMITED 429, IDENTITY_UNAVAILABLE 503, AUDIT_UNAVAILABLE 503, COORDINATION_UNAVAILABLE 503. Conservar códigos ya contratados del guard/presupuesto donde existan.

Fuente caída puede dejar parcial después de autorizar. Una denegación401/403 de una fuente no se convierte en agregado parcial para mostrar sus datos. Ningún error muestra configuración privada.

### Privacidad de las operaciones · Revisión de F

Se acepta un motivo de 10 a 500 caracteres sin controles, direcciones de correo, teléfonos españoles reconocibles, DNI/NIE ni patrones identificables de credenciales. La validación del servidor es obligatoria aunque se omita la interfaz. El rechazo devuelve un error de validación sin reproducir el valor, antes de registrar la intención. Los administradores que ya podían consultar el historial del ámbito ven el motivo válido. Para los valores históricos detectados solo se muestra «Motivo oculto por privacidad». El registro durable se mantiene intacto.

La API administrativa marca sus respuestas con `no-store`, incluidos los errores anteriores a la autorización. El registro HTTP general excluye rutas concretas, cuerpos, consultas y cabeceras. Los eventos autorizados de auditoría conservan los datos necesarios para atribución y conciliación. Ver [pruebas y límites](package-f-privacy-audit.md#segunda-auditoría-local).
