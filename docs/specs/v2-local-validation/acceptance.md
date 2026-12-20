# Criterios de aceptación de la V2 local

Estado: criterios para la campaña nueva; no son resultados ejecutados. Fuente normativa previa: [spec.md](../verity-ecosystem/spec.md) y [matriz AC01-AC14](../verity-ecosystem/v2-acceptance-matrix.md). David aceptó la revisión visual anterior, pero la aceptación integral con noticias reales permanece abierta.

## Producto y datos

1. El catálogo completo se recorre feed por feed y cada estado queda clasificado: disponible y procesado, temporalmente inaccesible, bloqueado por la fuente, vacío, formato inválido o defecto de nuestro sistema. Se registran fechas y volumen sin almacenar en el expediente textos protegidos.
2. Las noticias visibles tienen fuente, fecha y URL original coherentes; no hay duplicados nuevos por repetir ingesta. El invitado puede abrir el medio original en un clic; las funciones privadas siguen protegidas por API.
3. MBA muestra países, medios, filtros, detalle, muestra y fechas observadas, comparación y estados de datos insuficientes. El perfil expresa que es una estimación sobre la muestra. La lectura no sincroniza ni analiza; las escrituras exigen autorización administrativa.
4. Verity conserva por identidad favoritos, perfil, cuota, análisis, historial y caché por versión. Cambio A→anónimo→B, token revocado y cuenta deshabilitada no muestran datos ajenos ni habilitan acciones privadas.
5. Observer agrega eventos reales de Verity y MBA con fuente, estado, versión, modelo y métricas disponibles. Un coste estimado no se presenta como factura. Invitado, FREE y PREMIUM no acceden al panel ni a sus APIs; una fuente caída deja un agregado parcial señalado.

## IA y RAG

- El corpus de comparación se congela antes de ajustar o puntuar modelos: distintas fuentes, temas, idiomas disponibles, extractos incompletos, paywalls y casos ambiguos. La rúbrica distingue precisión factual, atribución, citas literales, evidencia, incertidumbre, formato, utilidad, coste y latencia.
- En la muestra final aceptada no hay afirmaciones críticas inventadas ni citas presentadas como literales sin respaldo. Las cuestiones sin información suficiente se abstienen o declaran límites. Un resultado de `factCheck` sobre el artículo no se describe como verificación externa de la verdad.
- Modelos y prompts solo se comparan sobre entradas equivalentes y versiones registradas. El umbral cuantitativo y tamaño de muestra se fijan antes del lote final según coste viable. Si el saldo no permite una comparación real suficiente, se informa que el criterio está pendiente.
- La búsqueda y el chat se evalúan con noticias reales indexadas: preguntas positivas, negativas y cercanas; frases recuperadas verificables; no mezclar espacios de embeddings. No extrapolar la evaluación sintética anterior.
- El límite acumulado de 4 EUR incluye cualquier prueba nueva y la futura V2. No reiniciar el guard; comprobar reservas, facturación disponible y control de cada ruta antes de llamar a un proveedor.

## Seguridad, resistencia y uso

- Ningún caso probado permite a contenido externo seguir instrucciones de sistema, cambiar roles, exfiltrar datos o activar una llamada adicional. Los ataques de prompt injection se ejecutan como entradas no confiables y se evalúa la salida final, no solo el prompt de defensa.
- No hay bypass de autorización, datos de otra cuenta, secretos en respuestas/logs o lectura de archivos por URL. Verificar cuota/concurrencia, límites, proveedor caído, RSS roto, MBA caído y presupuesto agotado.
- Probar en escritorio Chromium/Firefox y, si está disponible, Safari/WebKit; en móvil Android y iOS o sus navegadores/emuladores con límites registrados. La validación local usa emulación móvil. La comprobación en dispositivos físicos se aplaza para después del despliegue de V2 según [TD-ADM-005](../verity-ecosystem/technical-debt.md#td-adm-005--validación-en-dispositivos-físicos) y no se marcará como superada por emulación. Se priorizan ancho estrecho, teclado, foco, tacto y retorno del enlace al medio.
- Cero incidencias P0/P1 abiertas para la candidata. Cada P2 restante necesita decisión explícita, mitigación y condición de revisión. Pasar una suite no basta para aceptar calidad editorial o privacidad.

## Evidencia de cierre

Cada AC01-AC14 debe tener estado actualizado, prueba/evaluación concreta, SHA, entorno, datos, resultado y límite. Las pruebas afectadas se repiten después de una corrección. La aceptación final incluye un recorrido de David sobre la candidata local con datos reales y una lista de capacidades validadas y de límites pendientes. Este cierre no autoriza despliegue.
