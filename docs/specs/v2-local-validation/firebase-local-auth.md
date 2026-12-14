# Firebase y usuarios reales en la V2 local

Fecha: 10 de diciembre de 2026; actualización administrativa C el 14 de diciembre. Rama `v2/local-validation`, HEAD base `71d41aa` más cambios locales sin commit. Solo aplicación local y Firebase `verity-news-staging-768c7`; no despliegue, cambios de V1 ni migración de sus usuarios.

## Prioridad y alcance

Se adelanta esta comprobación como puerta transversal **antes de ampliar las pruebas por usuarios de las fases 3/4**. Probar con tres cuentas sintéticas no basta para aceptar Google, registro, recuperación o una cuenta administradora personal. No se renumeran las fases ni se cierra la fase 2 por completar autenticación.

Se usa el mismo servicio Firebase Auth para las identidades de Verity y MBA. Los datos de producto permanecen en sus bases PostgreSQL separadas. Un usuario nuevo nace FREE; iniciar sesión con Google o recibir administración no concede PREMIUM. La cuenta personal autorizada se configura por operación privilegiada explícita sobre su UID, sin lista de correos administradores en código ni permisos editables desde el perfil.

## Configuración comprobada y aplicada

| Elemento | Estado y evidencia |
| --- | --- |
| Proyecto | `verity-news-staging-768c7`, compartido por los dos backends y el build web; V1 queda fuera. |
| Correo/contraseña | Habilitado. Se mantienen los accesos existentes. |
| Google | Inicialmente ausente (404). David habilitó el proveedor en consola; la lectura posterior devuelve 200, enabled y cliente OAuth configurado. David confirmó acceso real a portada con su propia cuenta Google. |
| Dominios locales | `localhost` y `127.0.0.1`; se conservan los dos dominios Firebase anteriores. No se autorizó el dominio productivo de V1. |
| Contraseñas nuevas | Política ENFORCE, mínimo 12 caracteres. `forceUpgradeOnSignin=false`: no forzar cambio de contraseñas de cuentas existentes. La herramienta conserva reglas más estrictas si ya existen. |
| Privacidad de correo | Protección contra enumeración habilitada, confirmada por API. Recuperación muestra confirmación genérica. |
| Administrador personal | Cuenta indicada por David, verificada con Google y habilitada. Claim `admin: true` concedido y leído de nuevo; el 14 de diciembre, tras autorización adicional de David, se añadió `owner: true` con auditoría durable y lectura independiente. Demás claims conservados, plan y preferencias sin cambios. El correo personal no se publica en este expediente. |
| MFA | Firebase lo muestra deshabilitado. No se ha certificado segundo factor propio de la aplicación; revisar para administración antes de abrir un servicio público. No se cambia facturación ni se habilita SMS. |

Las lecturas de configuración y pruebas se realizan mediante SDK/API con salida saneada: nunca imprimir tokens, contraseñas, secretos OAuth o cuentas de servicio. El usuario realizó personalmente el consentimiento Google. No se automatizan contraseñas, códigos ni consentimiento de una cuenta personal.

## Cambios de producto

- Retirado el respaldo implícito que conectaba el frontend de desarrollo a Firebase V1 si faltaban variables. Cada entorno necesita configuración pública explícita y coherente con la instancia existente; si falta o difiere, no se habilita autenticación.
- Inicio de sesión Google conserva el SDK real de Firebase; mensajes diferenciados para proveedor deshabilitado, dominio no autorizado, ventana bloqueada y conexión fallida.
- Nuevas altas validan mínimo local de doce caracteres y política vigente mediante `validatePassword`. El login existente no aplica esa longitud mínima de registro.
- El registro solicita verificación de correo y permite reenviar, comprobar con recarga y token renovado, cambiar de cuenta o continuar leyendo. Si falla el envío tras crear la cuenta, se informa y se conserva la opción de reintentar.
- Recuperación de acceso mediante Firebase, con texto genérico para cuentas existentes/inexistentes y error visible de conexión. No se afirma entrega si el proveedor falla.
- La verificación de correo **todavía no restringe las APIs privadas ordinarias**. El alta administrativa personal sí exige cuenta habilitada y correo verificado. Cerrar esta distinción requiere una decisión de permisos y sus pruebas, sin alterar silenciosamente D2.

## Herramientas y operación

Desde raíz, con la configuración privada ya preparada en `backend/.env.local` (no sobrescribirla):

```powershell
node tools/firebase/local-readiness.cjs plan
node --env-file=backend/.env.local tools/firebase/local-readiness.cjs check
node --env-file=backend/.env.local tools/firebase/local-readiness.cjs inspect
```

`plan` y `check` son inertes. `inspect` solo lee y muestra campos permitidos. `prepare-local` modifica exclusivamente el staging fijado: añade loopbacks, establece política de nuevas contraseñas y privacidad, conserva dominios/reglas existentes y confirma la lectura posterior. No crea el cliente OAuth Google ni modifica cuotas, facturación, Analytics o producción. No ejecutar mutaciones por inferencia de esta guía.

La herramienta `tools/firebase/local-admin.cjs` no crea usuarios, no marca correos como verificados y no acepta las identidades efímeras del harness. Sin argumentos imprime un plan inerte. Para una cuenta existente indicada expresamente por su propietario:

```powershell
node --env-file=backend/.env.local tools/firebase/local-admin.cjs inspect --email CORREO_AUTORIZADO
node tools/firebase/local-owner.cjs plan
node --env-file=backend/.env.local tools/firebase/local-owner.cjs inspect --email CORREO_AUTORIZADO
```

Desde C están retirados `local-admin.cjs grant` y `scripts/firebase-admin-role.cjs --apply`; no son mecanismos operativos para personas. Las acciones web pasan por permisos actuales, intención durable y coordinador. El procedimiento `local-owner.cjs` inicializa exclusivamente el primer propietario en staging: grant explícito posterior a revisión y aprobación, sin eliminación/transferencia de propiedad. La única ejecución personal aprobada se completó el 14 de diciembre de 2026 a las 17:14 Madrid, con lectura posterior y coordinador libre; véase el informe C. No volver a ejecutarla como paso de arranque. No ejecutarlo por inferencia de la guía. Las instrucciones anteriores de concesión describen la comprobación histórica de D2. Tras un cambio de autoridad, cerrar sesión e iniciar de nuevo; TOTP real sigue pendiente y la delegación amplia se deniega sin esa prueba. Véase [el contrato C](../v2-admin-dashboard/package-c-contract.md).

## Validación y límites

- Herramientas: primera comprobación de 21/21 pruebas y regresión ampliada de 47/47 pruebas Node de guardas, configuración, operador y protocolos; rechazan proyecto incorrecto/emulador, identidades no verificadas/deshabilitadas, comandos ambiguos y lectura posterior inconsistente. Los dobles no acreditan Firebase real.
- Formulario/SDK/contexto: 45/45 unitarias en cuatro archivos, TypeScript y ESLint de los archivos afectados correctos. Simulan SDK: no acreditan entrega de correo ni OAuth por sí solas.
- Firebase real: 24/24 comprobaciones en Verity/MBA sobre identidades efímeras propias; anónimo/token inválido 401, lector 403, admin 200, token antiguo tras alta 403, nuevo 200, rol retirado 403, revocado/deshabilitado/eliminado 401. Limpieza confirmada. Usa fábricas middleware reales; no sustituye el recorrido API/UI integrado.
- Middleware backend: 60/60 unitarias de autenticación ordinaria y administración, con proveedores simulados y destino inerte.
- Build de producción local completado por el lanzador; perfil persistente reiniciado y listo, sin seeds ni recreación de cuentas. Navegador integrado Chromium: FREE escritorio, PREMIUM móvil emulado y ADMIN escritorio autenticaron, conservaron perfil al recargar, recibieron 403/403/200 tanto en API admin como en proxy Next y solo ADMIN vio sincronización global. Anónimo y token inválido: 401. Las cuentas sintéticas no verificadas pudieron seguir leyendo; no se enviaron correos de prueba.
- Registro Firebase real: contraseña de ocho caracteres rechazada por proveedor (400); alta con contraseña fuerte aceptada, correo sin verificar, sin claim admin y acceso administrativo 403. Identidad ficticia retirada, sin escrituras PostgreSQL ni prueba de envío de correo.
- Google real: proveedor/configuración leídos por API, acceso humano confirmado por David, registro actual de su cuenta verificado con proveedor `google.com`. Rol posterior confirmado por SDK; David cerró sesión, volvió a entrar y confirmó ambos accesos: Administración/AI Observer y Administración de fuentes.
- Presupuesto IA sin cambios: cero llamadas nuevas a modelos, índice sin cambios, perfil persistente con IA apagada.

Pendientes antes de declarar autenticación lista para público: entrega y uso real de verificación/recuperación en un buzón controlado, controles de abuso/MFA adecuados al entorno final, revisión de dominios y plantillas del entorno que se vaya a publicar. El proyecto de staging no pasa a ser producción por disponer de una cuenta real. El comportamiento móvil/OAuth debe repetirse en la matriz de dispositivos de fase 9. No declarar que se ha probado el segundo factor, la entrega de correo o todos los navegadores.

Fuentes oficiales: [Google en web](https://firebase.google.com/docs/auth/web/google-signin), [contraseñas, política y privacidad](https://firebase.google.com/docs/auth/web/password-auth), [claims administrativos](https://firebase.google.com/docs/auth/admin/custom-claims) y [actualización acotada de configuración](https://docs.cloud.google.com/identity-platform/docs/reference/rest/v2/projects/updateConfig).
