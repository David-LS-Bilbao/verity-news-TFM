# Reglas para la feature administrativa V2

Complementan [AGENTS raíz](../../../AGENTS.md); instrucciones del usuario prevalecen. Aplican al expediente y al trabajo guiado por sus contratos.

## Antes de cambiar código

Leer [README](README.md), [spec](spec.md), [permisos](permissions.md), [contratos](contracts.md), [plan](plan.md) y [aceptación](acceptance.md). Distinguir aprobación, contrato objetivo, runtime existente y prueba ejecutada. Preparar documentos no autoriza implementación, llamadas reales, migraciones o cambios de identidad por sí solo.

Usar base/rama registradas; sin commits/cambios de rama/publicación/integración fuera de autorización. Delegación con archivos exclusivos y coordinación de puertos/DB/builds/locks. Cada lote devuelve diff, SHA, destinos, pruebas y límites.

## Permisos y datos

- Firebase sigue autoridad: revocación/cuenta actual, no UI/correo/PREMIUM/secretos internos/listas DB autorizantes.
- El primer propietario se activó el 14 de diciembre de 2026 mediante una operación autorizada. No repetir el alta ni cambiar permisos personales para pruebas. La delegación amplia sigue condicionada a TOTP real.
- Rutas antiguas no pueden ser bypass. Revisar proxy/ambos servidores y autorizar antes de efectos.
- No leer `.env`, inspeccionar claves descifradas, mostrar tokens o copiar secretos a contratos/resultados. No exponer portal 3166/accesos sintéticos.
- Conservar corpus/favoritos/persistencia en 55434/55435. Sin seeds/resets/down-v/purgas/restauración sobre activo. Integración a desechables guardadas en 55432/55433.
- Sin SQL/shell/socket Docker web/editor secretos o lectura general de privados. Acciones enumeradas; nunca construir comandos desde campos del navegador.

## Métricas, coste y cambios

No inventar cero/histórico/actividad/éxito sin evidencia. Identidades/perfiles y artículos de cada dominio son poblaciones distintas. Declarar fuente/periodo/observación/cobertura. Leer no activa IA/RSS/correos/mantenimiento.

Techo único de 4 EUR acumulados, sin segundo ledger/reinicio/ampliación/devolución. Modelos/prompts solo consulta inicialmente. Retención en preview sin borrar noticias. Panel no autoriza proveedores/Analytics/SMS/facturación/despliegue.

Cambios con motivo/auditoría/idempotencia/versión/readback. Sin atomicidad ficticia Firebase/PostgreSQL. Si falta identidad/auditoría/coordinación, denegar escritura. El registro local de E queda fuera de las copias PostgreSQL. Preservarlo ante fallos y consultar [el procedimiento de E](package-e-results.md) antes de intervenir. La suma de comprobación detecta corrupción accidental. La bitácora no es inviolable.

## Validación y cierre

Aplicar positivos/negativos [ADM01-ADM18](acceptance.md). Sin tests espejo de Markdown. Gates del proyecto, no compartir build de app activa. Registrar ejecutado/no ejecutado; mocks no acreditan Firebase real y emulación no es dispositivo físico.

Cierre requiere revisión/evidencia/aceptación; luego regreso `v2/local-validation` y fase 2. No cerrar editorial/RAG/seguridad ni desplegar por inferencia.
