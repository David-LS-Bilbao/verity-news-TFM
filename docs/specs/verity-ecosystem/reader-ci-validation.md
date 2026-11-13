# Recorrido lector real automatizado — 2026-11-13

Base ae5f249, rama integration/verity-ecosystem. Se añade reader-integration al workflow y [tools/ci/reader.cjs](../../../tools/ci/reader.cjs) para repetir navegador → Next/proxy → MBA → PostgreSQL. Sin argumentos solo muestra plan. run genera Prisma, compila frontend con destinos inertes, prepara una base nueva, aplica migraciones guardadas y fixtures, inicia MBA real, ejecuta Playwright y retira servidor/base.

Se conservan las cinco pruebas lectoras existentes, sin mocks API ni cambios de producto. La evidencia exige ocho tablas iguales entre seed y arranque y antes/después de la lectura, contadores externos cero y exactamente cinco resultados de navegador sin fallos/reintentos/omitidos. El resultado JSON anterior del navegador se elimina antes de ejecutar para no reutilizar evidencia. El proyecto verity-ci-reader es separado de las suites de escritura y comparte exclusión mutua con MBA. Preflight rechaza Docker remoto, recursos preexistentes y puertos ocupados. Cleanup por finally y respaldo condicionado a propiedad en GitHub.

## Validación local

- node tools/ci/reader.cjs run: build correcto y cinco recorridos reales correctos. Snapshot global fe5220c5e6fa874e128cf53c067add2a04b09f8087302dbc2344b9120a7f6153, ocho tablas idénticas y tres contadores de proveedores a cero.
- node tools/ci/checks.cjs run root unit: 232 pruebas correctas, incluidas once nuevas del ejecutor lector. Este número corresponde al cierre de este lote antes de añadir el protocolo Firebase.
- Puertos 55433/3142/3144 cerrados; contenedores, red y volúmenes del proyecto ausentes. Sin acceso a datos reales, nuevas llamadas IA o cambios Firebase.

[Resumen saneado](../../../tests/harness/results/reader-ci-v1.summary.json). Logs locales ignorados: tmp/ci-reader/run.log, browser.json, result.json y harness.log. El workflow se parsea y el diff se comprueba; no se ha publicado o ejecutado Actions remoto ni protegido main. Los resultados locales no certifican el host Ubuntu de GitHub.

## Siguiente dependencia: Firebase real

El usuario confirma que solo dispone del proyecto actual y va a crear otro de staging. Se prepara [protocolo separado](../../../tools/firebase/README.md), sin secretos en GitHub y con usuarios efímeros. No se declara validado hasta disponer del identificador, configuración privada y resultado real. No equivale a despliegue de staging ni al recorrido visual de login. La deuda RAG y operativa permanece abierta.
