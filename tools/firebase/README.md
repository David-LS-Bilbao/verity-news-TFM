# Validación Firebase de staging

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
