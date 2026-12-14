# ADR-006 — capacidades del dashboard administrativo

Fecha: 10 de diciembre de 2026. Estado: decisión de diseño para la propuesta aprobada, implementación C verificada técnicamente el 14 de diciembre, con primer propietario activado tras autorización expresa y TOTP cloud pendiente, en `feature/v2-admin-dashboard`. Complementa [D2](ADR-001-firebase-administrative-identity.md); la decisión documental no cambia cuentas por sí sola. La ejecución privilegiada y sus límites constan en [el informe C](../specs/v2-admin-dashboard/package-c-results.md).

## Decisión

Firebase sigue siendo autoridad de identidad. Cualquier API administrativa comprueba token firmado con revocación y cuenta actual habilitada; `admin: true` estricto en ambos sigue siendo obligatorio. Los secretos internos de servicio no sustituyen ese permiso.

La feature distinguirá propietario y administrador operativo. El propietario requiere además `owner: true` estricto en token y registro actual; `owner` sin `admin` no concede acceso. Los operadores tendrán las lecturas administrativas autorizadas y únicamente las escrituras delegadas mediante `adminCapabilities`, array acotado de nombres enumerados. Para escribir, la capacidad debe estar en token y registro actual. Capacidades desconocidas/tipos inválidos no amplían acceso. El propietario recibe las capacidades definidas por política de servidor y las mismas guardas de gasto/datos.

Los nombres y alcances quedan en [permissions.md](../specs/v2-admin-dashboard/permissions.md). Validar el límite total de claims Firebase y conservar campos ajenos; no guardar configuración, datos personales ni mapas arbitrarios en claims. Plan FREE/PREMIUM y entitlements permanecen separados de autoridad administrativa.

## Protecciones y coordinación

La inicialización del primer propietario se completó el 14 de diciembre de 2026 mediante operación privilegiada específica sobre la identidad verificada expresamente indicada y autorizada por David, después de implementar y probar las guardas. No se asigna por ser el primer registro, por dirección en frontend, por seed genérico ni por esta preparación documental.

No se admite autoelevación o pérdida de la última autoridad. Las mutaciones críticas se serializan mediante coordinador server-side que cubra todas las vías permitidas, incluidas CLI que se conserven. Intención y resultado se registran con identificador/idempotencia y lectura posterior; un fallo parcial requiere reconciliación explícita. PostgreSQL/Firebase no comparten una transacción atómica. La auditoría o coordinación en DB no crea una segunda lista autorizante de administradores.

Retirada: eliminar permiso antes de revocar sesiones; una petición nueva vuelve a consultar el registro actual. Alta: token renovado con el permiso nuevo. Reautenticación de hasta cinco minutos según `auth_time` verificado para cambios sensibles; renovar token no equivale a reautenticar. Definir/probar MFA adecuado antes de delegación amplia; el login Google no demuestra segundo factor. No activar SMS, facturación o servicios nuevos por inferencia.

## Consecuencias

- Las rutas administrativas antiguas afectadas deben adoptar controles equivalentes; no dejar un bypass por conservar una API legacy.
- D2 existente permanece operativo hasta implementar y probar esta extensión por paquetes. La cuenta actual de David conserva solo los claims ya configurados.
- Ningún permiso permite ampliar los 4 EUR acumulados, borrar reservas, purgar el corpus actual, restaurar sobre activo, leer secretos o ejecutar SQL/shell desde web.
- La capacidad de copia solo se ofrece si el adaptador local restringido está listo; no admite destinos arbitrarios. Los modelos/prompts se consultan inicialmente, sin publicación libre.
- Los cambios se aceptan mediante [ADM01-ADM18](../specs/v2-admin-dashboard/acceptance.md), con pruebas positivas/negativas, concurrencia, estado parcial y comprobación humana; no quedan certificados por este ADR.

Fuentes: [custom claims Firebase](https://firebase.google.com/docs/auth/admin/custom-claims), [sesiones](https://firebase.google.com/docs/auth/admin/manage-sessions), [autorización OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html).

## Ajuste aprobado: acceso de producto propio

El 14 de diciembre David autorizó que un propietario verificado modifique su propio plan/concesiones, manteniendo autoridad y auditoría. Se admite solo access sobre el mismo UID, con admin/owner estrictos en token y cuenta actual habilitada. No se permite modificar otro propietario ni eludir protección de autoridad, bloqueo o revocación. Esta acción escribe el overlay de producto, no claims; conserva consumo/gasto y sus guardas. Evidencia en [el informe específico](../specs/v2-admin-dashboard/package-c-owner-self-access.md).
