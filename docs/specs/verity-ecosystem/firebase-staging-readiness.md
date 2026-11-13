# Firebase staging — protocolo preparado

Fecha: 2026-11-13. Proyecto de pruebas confirmado por el usuario: verity-news-staging-768c7. Base fe6297e. Estado: pendiente de completar configuración privada y ejecutar el ensayo real; las pruebas offline no acreditan Firebase en la nube.

## Trabajo realizado

[Ejecutor](../../../tools/firebase/validate.cjs) y [guía](../../../tools/firebase/README.md) separados de CI pública. Plan y check sin conexión; run requiere entorno staging explícito, coincidencia del proyecto esperado y cuenta de servicio del mismo proyecto. Se rechazan proyecto actual de Verity, emuladores y placeholders. El archivo backend/.env.local fue creado con identificador confirmado y placeholders; se verificó que Git lo ignora. No se leen ni muestran sus valores desde herramientas de inspección.

El ensayo crea dos usuarios sin email, con UID aleatorio y marca de propiedad. Solo opera sobre esas identidades; verifica la marca antes de limpiar una creación cuya respuesta sea incierta. Prueba doce escenarios en cada middleware real: anónimo, inválido, lector, administrador, alta de rol con token viejo/nuevo, retirada del rol, revocación, sesión nueva posterior, cuenta deshabilitada, rehabilitada y eliminada. La generación/intercambio de custom tokens y las comprobaciones Admin SDK serían reales al ejecutar run. No se usa mock de identidad en ese modo.

Los tokens y credenciales permanecen en memoria, sin incluirse en resultados. Un error de validación o limpieza invalida el ensayo. No valida bootstrap completo, DB, login visual o despliegue; inyecta un SDK real en las fábricas de autorización de ambos backends. Los SDK se inicializan desde configuración explícita, sin buscar archivos locales de service account. Para cargar las fábricas se registra ts-node una vez, sin chequeo de tipos redundante; no se modifica su código de aplicación.

## Evidencia offline

Once pruebas específicas pasan, incluidas guardas, casos de éxito/fallo con dobles y cleanup/cancelación. Un caso carga ambos SDK y ambas fábricas reales con clave RSA efímera generada en memoria y fetch/http(s) bloqueados: cero intentos de red. No es Firebase real. node tools/ci/checks.cjs run root unit pasa 243 pruebas en conjunto. [Resumen saneado](../../../tests/harness/results/firebase-staging-readiness-v1.summary.json).

## Puerta de ejecución real

El usuario ha pedido instrucciones y recibió los pasos para obtener la cuenta de servicio y la Web API Key de staging, sin compartirlas en el chat. Tras completar backend/.env.local y confirmar, ejecutar primero check y después run mediante Node --env-file. Solo un resultado real satisfactorio con cleanup permite registrar esta validación como completada. Sin nuevas llamadas IA, modificación de cuentas del producto, publicación o despliegue.

## Resultado posterior

El ensayo real ya se ejecutó y pasó: [validación y alcance](firebase-staging-validation.md). Este documento conserva la preparación histórica, no el estado actual de ejecución.
