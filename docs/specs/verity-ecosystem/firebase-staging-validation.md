# Firebase real validado: identidad y autorización

Fecha: 2026-11-13. Proyecto exclusivo de pruebas verity-news-staging-768c7, confirmado por el usuario. Base d5aa8ef; ejecución local Node 24.11.0/npm 11.6.1 contra Firebase Authentication real. Sin publicación o despliegue.

## Resultado

El ensayo pasa **24 comprobaciones: doce en cada backend**, usando los SDK Firebase Admin instalados y las fábricas reales de autorización. La identidad se obtiene mediante custom token e intercambio REST real; las firmas, proyecto, revocación y registro actual se comprueban mediante Admin SDK, sin dobles de identidad en esta ejecución.

| Caso | Verity / MBA |
| --- | --- |
| Sin credencial o token inválido | 401 / 401 |
| Lector sin administración | 403 / 403 |
| Administrador con claim actual | 200 / 200 |
| Alta del rol, token antiguo | 403 / 403 |
| Alta del rol, token nuevo | 200 / 200 |
| Retirada del rol, token aún vigente | 403 / 403 |
| Sesión revocada | 401 / 401 |
| Nueva sesión tras revocación | 200 / 200 |
| Cuenta deshabilitada | 401 / 401 |
| Cuenta rehabilitada | 200 / 200 |
| Cuenta eliminada | 401 / 401 |

Las respuestas conservan Cache-Control: no-store. Solo se crean dos identidades sin email por ensayo; altas de rol, revocaciones y borrados se limitan a esas identidades, con marca de propiedad para resolver creaciones inciertas. La limpieza del ensayo final termina correctamente. Una consulta independiente posterior a Authentication confirma **cero usuarios temporales de validación**. El proyecto actual del producto y sus cuentas no se modifican.

[Resumen saneado](../../../tests/harness/results/firebase-staging-validation-v1.summary.json). Logs ignorados: tmp/firebase-staging/validation-final.log, cleanup.json y harness-final.log. El archivo privado backend/.env.local continúa excluido de Git; valores y tokens no se incluyen en evidencia.

## Ajustes necesarios y repetición

El primer intento detecta Authentication sin inicializar: el acceso de la cuenta de servicio funciona, pero la API devuelve auth/configuration-not-found. El usuario lo inicializa y se confirma mediante lectura que no quedan identidades temporales del intento interrumpido.

Después se corrige un error del ejecutor: exigía localId en una respuesta de signInWithCustomToken que no lo garantiza. Se sustituye esa dependencia por verificación criptográfica del ID token con Admin SDK y comparación estricta del UID esperado; si localId está presente y es inconsistente también se rechaza. [Contrato oficial de respuesta](https://docs.cloud.google.com/identity-platform/docs/reference/rest/v1/accounts/signInWithCustomToken). Dos regresiones cubren respuesta válida sin localId y rechazo de token/identificador ajeno. No se debilita la validación ni cambia código de producto.

El diagnóstico distingue etapas y publica exclusivamente códigos de error permitidos; no imprime mensajes del proveedor o valores arbitrarios. Una tercera regresión comprueba esa redacción. Las catorce pruebas específicas y las **246 pruebas del harness** pasan después de los ajustes. Los intentos tras inicializar Authentication finalizan con cleanup completo; la última ejecución termina con código 0. No se contabilizan intentos fallidos como éxitos.

El usuario confirma la sustitución de la clave compartida anteriormente antes de este lote real. La revocación IAM de aquella clave no se audita de forma independiente desde el ensayo de Authentication; no se guardan sus valores ni se afirma esa auditoría como resultado de las pruebas.

## Alcance y siguiente fase

Queda validada D2 para el núcleo de identidad/autorización frente a Firebase real: permisos, actualización del rol, cuenta vigente, revocación y denegación en ambos middlewares. Se usa inyección de un proveedor real en las fábricas; **no acredita el bootstrap completo de credenciales, el login visual en navegador, proveedores Google/email, un servidor desplegado o la disponibilidad de staging**.

El recorrido lector real de MBA ya está automatizado y validado en [su lote](reader-ci-validation.md). Falta publicar y ejecutar CI remoto cuando esté autorizado y configurar el despliegue de staging con ambos backends y el frontend apuntando al mismo proyecto, seguido del login visual completo. TD-RAG-001/002 y TD-OPS-001/002 conservan su alcance; no se activa limpieza real ni presupuesto IA global. Ninguna llamada a modelos IA se ha realizado.
