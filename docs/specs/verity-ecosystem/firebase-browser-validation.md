# Login visual con Firebase real validado

Fecha: 2026-11-13. Base aae1221; rama integration/verity-ecosystem. Proyecto exclusivo de staging: verity-news-staging-768c7. Entorno local Windows, Node24.11.0/npm11.6.1, Next production y Chromium instalado.

## Resultado

Pasan seis comprobaciones con el formulario real de la aplicación y Firebase real: formulario accesible, contraseña incorrecta rechazada, acceso correcto, persistencia al recargar, redirección desde /login cuando hay sesión y cierre de sesión desde la interfaz seguido del formulario anónimo. No se inyecta sesión ni se simula Firebase.

La compilación recibe los seis campos públicos obtenidos por [web-config.cjs](../../../tools/firebase/web-config.cjs) desde la Management API con guard de staging, proyecto/API Key coincidentes y aplicación inequívoca. No recibe credenciales Admin. Esos metadatos se guardan en salida local ignorada y no se muestran sus valores. [Contrato oficial de configuración web](https://firebase.google.com/docs/reference/firebase-management/rest/v1beta1/projects.webApps/getConfig).

El proyecto tenía email deshabilitado; se habilitan únicamente signIn.email.enabled y signIn.email.passwordRequired en staging, preservando los demás ajustes. El método queda habilitado para futuras pruebas. No se activa Google, teléfono, Analytics o facturación, ni se modifica el proyecto actual del producto. [Campos oficiales de proveedor](https://docs.cloud.google.com/identity-platform/docs/reference/rest/v2/Config).

El [ejecutor visual](../../../tools/firebase/browser.cjs) crea una identidad efímera de correo reservado example.invalid con contraseña aleatoria en memoria. Se comprueba UID, marca y email antes de borrarla. No se generan trazas o capturas con datos de sesión ni se registran claves/contraseña/tokens. El navegador permite únicamente loopback3156 y los hosts Firebase enumerados; se bloquean otros destinos.

## Evidencia ejecutada

- node --env-file=backend/.env.local tools/firebase/web-config.cjs run: recuperación pública correcta en modo lectura.
- node --env-file=backend/.env.local tools/firebase/browser.cjs run: seis checks correctos, salida 0 y limpieza completa.
- node tools/ci/checks.cjs run root unit: 263 pruebas correctas; incluye doce del ejecutor visual y cinco del lector de metadatos.
- Consulta Firebase independiente posterior: cero usuarios temporales; servidor local3156 retirado y puerto cerrado.

El primer intento visual falla por codificación de los selectores del ejecutor, no por credenciales. Se corrigen los textos exactos con escapes Unicode y se precisa la subfase en el diagnóstico sin publicar errores crudos. La repetición completa pasa. No se modifica código de aplicación ni se debilitan las aserciones. Los dos intentos terminan con limpieza de identidad.

[Resumen saneado](../../../tests/harness/results/firebase-browser-validation-v1.summary.json). Logs locales ignorados: tmp/firebase-browser/validation-final.log, cleanup.json y harness-final.log. Configuración privada excluida de Git. No se publican los artefactos web-config.json ni datos de la cuenta efímera.

## Alcance y próximo paso

Se valida email/contraseña desde navegador local en build de producción y Firebase real. La API de aplicación usa destinos inertes: no acredita bootstrap/backend/DB, Google popup, registro visual o servidor desplegado. La autorización real de ambos backends ya tiene su [evidencia propia](firebase-staging-validation.md). No se declara que toda la cadena desplegada esté validada.

El usuario confirma VPS IONOS con Ubuntu24.04, 6 CPU, 8 GB RAM, 240 GB y n8n. [Plan adaptado](staging-deployment-plan.md): tres servicios de producto mínimos, bases separadas, proxy/TLS y convivencia con n8n, migraciones/jobs explícitos y rollback. Faltan dominio y acceso, inspección del servidor y recetas de imágenes/compose verificadas; no se ha conectado al VPS, publicado GitHub ni desplegado. TD-RAG/OPS mantienen sus pendientes.

## Repetición con salida autónoma, 7 de diciembre de 2026

Tras cambiar Verity frontend a `output: "standalone"`, el ejecutor visual pasó de `next start` a `node .next/standalone/server.js` y copió `public` y `.next/static` a esa salida, igual que la imagen V2. Un primer ensayo sin la copia falló en `login_form` y eliminó correctamente su identidad temporal; se verificó la ausencia de ambos directorios, se corrigió el ejecutor y pasaron sus 12 pruebas aisladas. La repetición real con `verity-news-staging-768c7` superó formulario, contraseña incorrecta, login, persistencia, redirección y logout. Resultado: `status=passed`, `cleanupFailed=false`, `temporaryUserDeleted=true`; sin claves ni tokens en la salida. Esta prueba acredita el servidor autónomo local con Firebase real, no login dentro del contenedor ni desde el dominio desplegado.
