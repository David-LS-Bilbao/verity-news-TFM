# Firebase en Verity News

La preparación vigente de usuarios, Google y administración personal de la V2 local está en [Firebase local](../../docs/specs/v2-local-validation/firebase-local-auth.md). Usa las herramientas `local-readiness.cjs` y `local-admin.cjs`, con plan inerte por defecto y staging fijado. El perfil habitual de aplicación es [persistente](../../docs/specs/v2-local-validation/local-persistence.md). Los ensayos de roles descritos después conservan su propio alcance y limpian solo identidades efímeras. El protocolo visual histórico de correo no acredita Google; la comprobación Google real del 10 de diciembre está registrada en la guía actual. No sobrescribir `.env.local` ya preparado.

## Validación Firebase de staging (protocolo aislado)

Esta comprobación se prepara aparte de CI pública: no incorpora credenciales a GitHub y no despliega servicios. No utiliza el proyecto actual de Verity ni modifica sus cuentas. Usa un proyecto Firebase separado y dos identidades efímeras creadas y eliminadas por el ensayo. No necesita Firestore, Analytics, Functions, Hosting, teléfonos o modelos IA.

## Configuración privada

1. Crear un proyecto de pruebas en la [consola Firebase](https://console.firebase.google.com/), recomendado verity-news-staging. Conservar Spark, sin vincular facturación ni activar Analytics. El identificador real puede tener sufijo.
2. Inicializar Authentication. Este protocolo usa autenticación mediante custom token, no envía correos/SMS ni usa contraseñas personales. No acredita por sí solo el flujo visual de Google/email del producto.
3. Registrar una aplicación web de pruebas y obtener su configuración pública, incluida la Web API Key del mismo proyecto. Si tiene restricciones de API, conservar acceso a Identity Toolkit y Token Service; no cambiar las del proyecto actual.
4. Desde configuración del proyecto / cuentas de servicio, preparar acceso Firebase Admin exclusivo del proyecto de staging con permisos de gestión Authentication. Guardar la clave fuera del repositorio y no enviarla al chat. No hace falta compartirla con CI.
5. Copiar [staging.env.example](staging.env.example) a backend/.env.local y completar los valores privadamente. Este archivo está excluido de Git. FIREBASE_PROJECT_ID debe coincidir exactamente con FIREBASE_STAGING_EXPECTED_PROJECT_ID. FIREBASE_PRIVATE_KEY usa saltos escapados \n dentro de comillas. No poner claves privadas en variables NEXT_PUBLIC ni en archivos .example.

Desde raíz, con Node 24 y dependencias ya instaladas:

```text
node --env-file=backend/.env.local tools/firebase/validate.cjs check
node --env-file=backend/.env.local tools/firebase/validate.cjs run
```

Sin argumentos, el ejecutor solo muestra el plan. check no contacta Firebase y muestra únicamente nombres de variables faltantes/estado. run sí crea temporalmente dos usuarios, modifica únicamente sus roles/sesiones y los elimina al terminar; se rehúsan emulador, entorno no staging y el proyecto actual del producto. No copiar salidas de credenciales ni tokens a informes o al chat.

## Evidencia y límites

El ensayo usa los SDK Firebase Admin instalados y las fábricas reales de autorización de Verity/MBA, con API Firebase real para obtener y verificar ID tokens. Comprueba lectura sin privilegios, administración, necesidad de renovar token tras alta de rol, retirada inmediata del rol, revocación, cuenta deshabilitada y eliminada. La limpieza forma parte del éxito. Si falla, se informa solo etapa/código saneado y se debe revisar que no queden las identidades efímeras de esa ejecución antes de repetir.

Es una validación de identidad y autorización contra Firebase real, no un despliegue de staging ni el recorrido visual completo del frontend. Configurar posteriormente ambos backends con el mismo proyecto de staging y la configuración pública del frontend al compilar su build de producción; Next no carga automáticamente un archivo .env.staging.local. Las bases, dominios, secretos internos y despliegue necesitan su propia preparación.

Fuentes oficiales: [custom tokens](https://firebase.google.com/docs/auth/admin/create-custom-tokens), [REST de Authentication](https://firebase.google.com/docs/reference/rest/auth), [sesiones y revocación](https://firebase.google.com/docs/auth/admin/manage-sessions), [planes Firebase](https://firebase.google.com/docs/projects/billing/firebase-pricing-plans).

## Inicio de sesión visual con Firebase real

El protocolo visual está separado del ensayo de roles. Requiere correo/contraseña habilitado en Authentication del proyecto de staging. En el lote visual histórico se habilitó únicamente correo/contraseña. Google se habilitó después para la campaña V2 local, según la guía vigente; teléfonos, Analytics y facturación quedan fuera.

Desde raíz:

```text
node --env-file=backend/.env.local tools/firebase/web-config.cjs run
node --env-file=backend/.env.local tools/firebase/browser.cjs run
```

Sin argumentos ambos ejecutores muestran un plan inerte. web-config consulta Management API en modo lectura, exige una aplicación web inequívoca del proyecto y una API Key coherente, y guarda únicamente sus seis campos públicos en tmp/firebase-browser/web-config.json. No muestra sus valores ni escribe tokens o credenciales privadas. Si la cuenta no tiene acceso a esos metadatos, falla sin modificar permisos.

browser compila Next en production con la configuración pública, copia `public` y `.next/static` a la salida `standalone` como hace la imagen V2, inicia su `server.js` en loopback3156 y crea una identidad de email/contraseña aleatoria sin dirección real. Comprueba formulario, contraseña incorrecta, acceso correcto, persistencia tras recarga, redirección desde login con sesión y logout por interfaz. El navegador solo permite el origen local y los hosts de Firebase enumerados; API de aplicación, publicidad y proveedores IA quedan fuera de la prueba. No se simula Firebase ni se inyecta una sesión en el navegador.

La contraseña y tokens no se registran ni se almacenan, no se generan trazas o capturas con datos de sesión, y Next no recibe secretos Firebase Admin. La identidad propia se comprueba por UID, marca y email antes de borrar; se retiran navegador, Next y bloqueo local. El resultado debe acreditar cleanup y puerto cerrado. No compartir el build frontend con otra ejecución. Las pruebas con dobles se etiquetan como simuladas.

El alcance es login email/contraseña en navegador local y Firebase real. No acredita Google popup, registro visual, API/DB de aplicación, bootstrap de credenciales backend o un dominio desplegado. [Plan de staging](../../docs/specs/verity-ecosystem/staging-deployment-plan.md).


El protocolo visual v2 sigue la pantalla de verificación de sus cuentas ficticias no verificadas y pulsa «Seguir leyendo noticias»; no marca sus correos como verificados ni envía correos para el ensayo. La prueba de una sesión verificada conserva su alcance en las unitarias de login y en la comprobación Google humana registrada. Los resultados v1 anteriores son históricos.
