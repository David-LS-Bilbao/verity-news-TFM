# QA05: lote de seguridad v2

Lote local autorizado y revisable. Resultados funcionales posteriores en el informe de validación. No se certifica CI remota ni ausencia total de avisos.

| Módulo | Total antes → después | Críticos antes → después | Altos antes → después |
| --- | --- | --- | --- |
| backend | 71 → 12 | 6 → 0 | 35 → 0 |
| frontend | 45 → 15 | 5 → 0 | 18 → 1 |
| media-bias-atlas/backend | 29 → 14 | 4 → 0 | 10 → 1 |
| media-bias-atlas/frontend | 25 → 8 | 1 → 0 | 12 → 0 |

## Ocho archivos modificados y SHA-256

- `backend/package.json`: `52876d7585c364acf8a154c26f087af0f46929b47b1eb271940e3eab74e7c264`
- `backend/package-lock.json`: `f8978beade91548276c89f2b65b58ee776d72caad6faa60afb4db726a8b2f93e`
- `frontend/package.json`: `154617ed117bcfdd022adcafa1bd9effc295ea27f13d6b5710baf32997659913`
- `frontend/package-lock.json`: `e96521bcdebfc9268f2905b01de33bb306044bf64b6396e0f349eeb2a42ea885`
- `media-bias-atlas/backend/package.json`: `96125a742f9e35063be0c10cd47fce9345acb3eab8f8bd2ccd2dbe75dd71aad2`
- `media-bias-atlas/backend/package-lock.json`: `14323ff829631f4d0ae6e3bf77090bdf1478596ca58069611744e9c2d42ae03e`
- `media-bias-atlas/frontend/package.json`: `c91686743fb86fd31fdff78cb037e9a4b2ec88da059944ccbea082ad2eefddff`
- `media-bias-atlas/frontend/package-lock.json`: `254aa767e49fb649560e7ff96dafa975d825ff7ea9c35f17c61c7ca82f6e158d`

## Validación de este subagente

MBA backend: 22/22 regresiones dirigidas con Vitest 4.1.12, sin adaptar configuración. Verity frontend: 35/35 dirigidas y TypeScript PASS. MBA frontend: 5/5 dirigidas y TypeScript PASS. Prisma Client 7.10.1 generado explícitamente con configuración ficticia sin dotenv ni DB. git diff --check PASS. Root coordina después las suites completas, builds y pruebas integradas.

## Residuales contextualizados

- Frontend Verity `@grpc/grpc-js 1.9.15`, alto de producción según lock: https://github.com/grpc/grpc-node/security/advisories/GHSA-m9gg-hp2v-232j y los otros tres avisos guardados en frontend-final-audit.json. El de certificados requiere servidor gRPC, requireClientCertificate=false y getAuthContext usado como autenticación. El código de aplicación revisado importa firebase/app y firebase/auth, sin Firestore ni llamadas getFirestore/initializeFirestore. No se identificó esa ruta gRPC en el flujo actual; ello no acredita ausencia de toda carga o futuros usos. No se fuerza una override fuera de ~1.9.0 del padre.
- Las metadata primarias consultadas de Firebase JS 13.1.0/13.2.0/13.3.0 siguen declarando @grpc/grpc-js ~1.9.0 en Firestore. La 13.3.0 exige además Node>=24.12.0 y no es compatible con el Node24.11.0 local. No proponer la migración como solución comprobada: https://raw.githubusercontent.com/firebase/firebase-js-sdk/firebase@13.3.0/packages/firestore/package.json .
- Antecedente RESUELTO por1.1.22, frontend `brace-expansion 1.1.12`, alto DEV: https://github.com/advisories/GHSA-rgw5-rvv9-x895 y otros rangos conservados. Parche compatible propuesto >=1.1.21, para siguiente refresh cuando root libere los runners. No se ejecutó otra mutación después de liberar node_modules.
- Backend MBA `zod 3.25.76`, alto: https://github.com/advisories/GHSA-mrhx-c7xc-m3w5 . Se revisaron los cuatro consumidores locales de Zod: CreateOutletDTO, ArticleBiasJsonParser, AdminAiUsageController y AddRssFeedUseCase; son objetos/valores escalares, sin z.array/.array, z.map, z.set o z.record encontrados. No se encontró la ruta de colección excesiva del advisory en esos esquemas. express.json() conserva el límite por defecto de body-parser1.20.9: 102400bytes, verificado en la dependencia instalada. Son límites y condiciones observadas, no cierre del aviso ni una prueba adversarial. El paso a Zod4.6.7 sigue pendiente de revisión de errores de validación.

Los avisos moderados/bajos permanecen visibles en los cuatro JSON finales. Las dependencias opcionales sharp-win32-ia32 con engineNode20 solo están en el lock: no están instaladas en el host win32/x64; no se presentan como incompatibilidad activa.

## Alcance de revisión y agrupación

Solo ocho manifests/locks y node_modules. La migración adicional autorizada de Vitest/coverage MBA1→4.1.12 se concentra en los dos archivos MBA backend junto a su refresh compatible de Express4; debe explicitarse al separar ese grupo del resto en commits. No hubo cambios de fuente de producto, tests o configuración por este subagente. Detalle de cambios transitivos y hashes completo: update-result.json. Informes previos/intermedios/finales y logs permanecen en esta carpeta.

## Parche final coordinado

Refresh exclusivo de brace-expansion1.1.12→1.1.22: un único nodo cambió de versión, sin modificación del manifiesto ni otros paquetes. El aviso alto DEV de brace-expansion descrito en el apartado histórico anterior está RESUELTO; queda un alto en frontend (@grpc/grpc-js). La auditoría vigente es frontend-brace-final-audit.json; v1 y su informe anterior permanecen preservados. Los hashes y residuales estructurados actualizados están en update-result-v2.json.


[Resumen vigente de los cuatro audits](../../../tests/harness/results/v2-dependency-security.summary.json). Los árboles completos y logs permanecen en tmp/v2-fixes/dependencies. Que no haya críticos reportados no equivale a ausencia de toda vulnerabilidad ni a un análisis de explotación.

## Corrección posterior de dependencias — 2026-11-30

El parche de Effect en backend y la migración de Zod en MBA se verificaron en copias aisladas y en la [CI remota del commit be43968](https://github.com/David-LS-Bilbao/verity-news-TFM/actions/runs/46469727160), 11/11 jobs. La [evidencia y auditoría actualizada](hito5-dependency-remediation.md) deja cero avisos altos de producción en ambos backends. Sigue pendiente el aviso gRPC del frontend, así como los avisos de menor severidad. El guard RAG conserva la procedencia exacta del lock cambiado; no se repitió la cualificación ni el replay.