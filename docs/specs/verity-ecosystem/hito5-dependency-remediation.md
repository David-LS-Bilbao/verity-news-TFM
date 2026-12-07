# V2-05 · Corrección de avisos altos de dependencias

Fecha: 30 de noviembre de 2026. Rama: `integration/verity-ecosystem`. Base con código verificado: `be43968`. [CI remota](https://github.com/David-LS-Bilbao/verity-news-TFM/actions/runs/46469727160): 11/11 jobs correctos, incluidos arnés, paquetes, cobertura, navegador e integración real con bases desechables. Sin despliegue ni llamadas a IA.

## Cadena Prisma / Effect en Verity backend

La consulta inicial a npm detectó tres nodos altos (`prisma`, `@prisma/config`, `effect`) por [GHSA-7589-6fvf-x4pw](https://github.com/advisories/GHSA-7589-6fvf-x4pw). El árbol instalado contenía Prisma 7.10.1, `@prisma/config` 7.10.1 y Effect 3.20.0. `@prisma/config` fija esa versión; `npm audit --omit=dev` también reportaba los tres nodos. Se revisaron los imports de la aplicación: no hay uso directo de Effect ni `Schema.TemplateLiteral`, pero Prisma CLI forma parte de la imagen de producción para migraciones.

En una copia aislada se fijó un override explícito a Effect 3.22.1, la versión corregida del advisory. Comparando todos los nodos del lock anterior y el nuevo, **solo cambia `node_modules/effect`**. Con instalación limpia, Prisma 7.10.1 generó el cliente y validó el esquema; no se conectó a una base. Se trasladaron solo `backend/package.json` y su lock. La CI de Linux completó después paquetes, cobertura, integración Verity y los demás jobs. La auditoría de producción del lock resultante registra cero críticos y cero altos en ese backend. No se rebajó Prisma a 6.x ni se adoptó Prisma 8 RC.

El lock forma parte del manifiesto de la cualificación RAG. La primera CI del parche rechazó correctamente la antigua atestación. Se amplió el [verificador estricto](hito5-rag-provenance.md) para exigir que el lock, al revertir únicamente esos tres campos de Effect, recupere su SHA histórico; el `package.json`, al retirar únicamente el override, también debe recuperar su SHA original. Los otros veinte archivos cualificados conservan bytes exactos, y el error editorial sigue siendo la otra diferencia revisada. El nuevo hash del plan es `2fe8b8f3a22fdd56d6cdd43a1bc353d6f6b6610f104f57a6f5f38cef3374b0e3`. El replay histórico continúa rechazado; no se han generado vectores nuevos ni repetido SQL.

## Zod en MBA backend

El aviso [GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5) afecta a Zod anterior a 4.6.6. La aplicación usa cuatro esquemas de objetos y valores escalares; no se encontró una colección vulnerable en ellos, pero el aviso permanecía en la dependencia instalada. En una copia aislada se actualizó Zod 3.25.76 a 4.6.7; **es el único nodo del lock que cambia**. Se generó Prisma con URL ficticia sin conexión, pasaron tipos y 286/286 pruebas unitarias.

El manejador HTTP de MBA leía `err.errors`; con Zod 4 debe leer `err.issues`. Una nueva regresión comprueba HTTP 400 con `details` estructurados y sin el valor enviado. El contrato corregido pasó en la copia aislada y la CI completa, incluida integración MBA, resultó verde. La auditoría de producción del lock final registra cero críticos y cero altos en MBA backend.

## Resultado de la auditoría de producción

`npm audit --omit=dev --json` sobre los cuatro locks, tras las correcciones:

| Módulo | Total | Críticos | Altos | Moderados | Bajos |
| --- | ---: | ---: | ---: | ---: | ---: |
| Verity backend | 10 | 0 | 0 | 8 | 2 |
| Verity frontend | 7 | 0 | 1 | 5 | 1 |
| MBA backend | 8 | 0 | 0 | 8 | 0 |
| MBA frontend | 0 | 0 | 0 | 0 | 0 |

El único alto restante en producción es `@grpc/grpc-js` 1.9.15 transitivo de Firestore en Firebase frontend. El código actual importa `firebase/app` y `firebase/auth`, no Firestore. Firebase 12.8.0 lo arrastra mediante `@firebase/firestore` 4.10.0. La metadata consultada de Firebase 13.4.0 apunta a Firestore 4.20.0, que aún declara gRPC `~1.9.0`; cambiar Firebase no demuestra resolver el aviso. No se fuerza un override fuera del rango del padre ni se activa una capacidad nueva sin revisión. TD-DEP-001 conserva su puerta de aceptación o exclusión comprobada del artefacto final.

La corrección técnica de TD-DEP-002/003 queda verificada sobre código y CI. Los avisos moderados/bajos y la comprobación sobre el artefacto final siguen en QA-05; cero avisos altos de estos dos módulos no significa ausencia total de vulnerabilidades ni equivale a aceptación productiva de la candidata.

## Aviso nuevo durante el build de contenedores — 2026-12-01

La construcción local de Verity detectó [GHSA-ghv9-86vm-4v8m](https://github.com/advisories/GHSA-ghv9-86vm-4v8m): `cross-spawn` 7.0.6, transitivo de `prisma` → `@prisma/dev` → `foreground-child`, vulnerable en Windows al enviar argumentos no confiables a ciertos archivos por lotes. La versión corregida es 7.1.0. Aunque el contenedor objetivo es Linux, la dependencia también se instala en el desarrollo local de Windows; no se dejó el aviso crítico en el lock.

Se añadió un override exacto a 7.1.0 en los cuatro módulos. Cada lock cambia **solo versión, URL e integridad del nodo `node_modules/cross-spawn`**. `npm ci --dry-run --ignore-scripts --no-audit` aceptó los cuatro pares manifiesto/lock y resolvió 7.1.0. La consulta posterior a npm quedó así:

| Módulo | Auditoría completa (críticos / altos / moderados / bajos) | Producción (críticos / altos / moderados / bajos) |
| --- | --- | --- |
| Verity backend | 0 / 0 / 10 / 2 | 0 / 0 / 8 / 2 |
| Verity frontend | 0 / 1 / 13 / 1 | 0 / 1 / 5 / 1 |
| MBA backend | 0 / 0 / 12 / 1 | 0 / 0 / 8 / 0 |
| MBA frontend | 0 / 0 / 8 / 0 | 0 / 0 / 0 / 0 |

El alto de Verity frontend es el gRPC ya registrado en TD-DEP-001; este parche no lo resuelve. Ambas imágenes backend se reconstruyeron con los locks nuevos y `npm ci --omit=dev` mostró cero críticos y cero altos. El verificador RAG exige revertir exactamente los parches Effect y cross-spawn para recuperar el SHA histórico; las otras veinte fuentes del manifiesto siguen idénticas. La CI del nuevo commit debe confirmarse por separado antes de tomar este parche como puerta superada.

## Revisión del frontend, 7 de diciembre de 2026

La consulta nueva `npm audit --omit=dev --json` del lock Verity frontend encontró 10 avisos: 1 crítico (`websocket-driver` 0.7.5), 2 altos (DOMPurify 3.4.17 y `@grpc/grpc-js` 1.9.15), 6 moderados y 1 bajo. El crítico llegó por Firebase Database → `faye-websocket` → `websocket-driver`, cuyo rango declarado `>=0.5.1` admite la versión corregida 0.8.3. DOMPurify se usa directamente para sanear el HTML de noticias en un componente cliente; se actualizó de forma explícita a 3.5.1. El lock cambió únicamente esos nodos y `websocket-extensions` 0.1.4 → 0.3.0, dependencia exigida por el nuevo driver. No se cambió la versión de Firebase.

Tras `npm ci`, las 477 pruebas de interfaz pasaron. La auditoría de producción del lock corregido informa 8 avisos: **0 críticos, 1 alto** (`@grpc/grpc-js`), 6 moderados y 1 bajo. La imagen Verity `standalone` construida desde ese lock no contiene directorios de los tres paquetes afectados ni referencias JavaScript al paquete gRPC. Sirvió `/`, `/medios`, `/login` y un recurso estático con HTTP 200 en un contenedor sin red externa, como usuario `node`. La imagen de prueba usa Firebase y URLs ficticios. El ejecutor visual se adaptó para copiar los archivos estáticos y arrancar `server.js`; con Firebase staging real pasó seis casos de login/logout y borró su cuenta efímera. Un primer intento sin esos archivos falló en el formulario y también limpió la cuenta; la repetición correcta pasó. Esta regresión prueba la salida autónoma local, no login dentro de la imagen Docker ni un dominio desplegado. TD-DEP-001 conserva comprobación del artefacto final y CI del SHA antes de decidir su cierre.
