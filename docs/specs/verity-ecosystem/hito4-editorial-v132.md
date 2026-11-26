# Ajustes editoriales 1.3.2 del Hito 4

Implementados y comprobados en local el 21 de noviembre de 2026. Las siete operaciones se ejecutaron el 23 de noviembre. [Informe 1.3.2](hito4-calibration-v132.md) · [Parámetros y huellas de la preparación](calibration/analysis-v132.json).

## Salida profunda

El prompt pide un objeto compacto con hasta cuatro afirmaciones de 24 palabras en cadenas planas y hasta dos aportaciones adicionales en `known`. Conserva al menos una limitación y un riesgo de interpretación. Las referencias aparecen en `biasEvidence[].evidenceId` y `deep.sections.quoteEvidenceIds[]`. El presupuesto de salida sigue fijado en 2.200 tokens y el máximo estándar en 1.600.

| Campo | Objetivo solicitado a Gemini |
| --- | --- |
| Resumen profundo | 60–80 palabras, con atribución de las afirmaciones clave |
| Afirmaciones | Hasta 4 cadenas de hasta 24 palabras |
| Evidencia de sesgo | Hasta 4 indicadores con explicaciones de hasta 18 palabras |
| Citas profundas | Hasta 3 referencias, con fragmentos de hasta 24 palabras |
| Límites y riesgos | De 1 a 2 elementos por campo, hasta 18 palabras por elemento |
| Comprobaciones pendientes | Hasta 2 |
| Comentarios y explicaciones | Hasta 120 caracteres por campo |

El backend calcula la puntuación normalizada y usa el valor por defecto del estado factual cuando se omite. Si una respuesta estructurada devuelve un objeto de afirmación, el parser recupera el texto de una clave conocida y descarta los objetos que solo contienen IDs u otros metadatos. Los objetivos de longitud guían la generación. Confirmar su cumplimiento y el cierre del JSON en una respuesta real forma parte de la siguiente calibración.

## Atribución y citas

El prompt exige atribuir cada afirmación técnica audiovisual a quien la sostiene. Para indicios reconocibles de autenticidad o inspección, el adaptador retira aseveraciones sin atribución y marca el alcance textual. Conserva las afirmaciones con atribución explícita y los límites de comprobación. Los patrones detectan formulaciones concretas y la evaluación editorial sigue siendo necesaria para otras variantes de lenguaje.

El mismo catálogo `sentence-clause-v3` aporta las referencias al modelo y las resuelve en el backend. Excluye las etiquetas de créditos y noticias relacionadas, así como las relativas reconocibles que pierden su antecedente. La selección conserva el literal y sus offsets UTF-16. El control contextual también se aplica al procesar una respuesta nueva de formato anterior.

El flujo profundo conserva hasta cuatro citas aceptadas con su texto y espacios. Una selección vacía se guarda y se reutiliza como tal. El panel conserva las demás secciones del análisis y deja sin mostrar el apartado de citas cuando no hay ninguna.

## Comprobaciones

- El replay local del recibo de Robots de la 1.3.1 pasa de cinco afirmaciones a cuatro. Retira la afirmación audiovisual sin atribución y da un aviso de alcance.
- Las siete peticiones se reconstruyeron sin red con las entradas, referencias y parámetros de generación de la comparación. El catálogo de las cinco fuentes ofrece 171 segmentos literales. Quedan excluidos el crédito con barra en Valencia, la relativa sin antecedente en Revuelta y los rótulos de relacionados detectados.
- Pasaron 1.774 pruebas en 105 archivos de backend, TypeScript y 77 pruebas del harness de reutilización y calibración.
- La estimación conservadora de la reserva es 0,349408 € para siete llamadas. El guard registra 1,153067 € disponibles. La preparación usó reproducciones locales y clientes simulados.

Economía profundo termina en 867 tokens de salida en la 1.3.2. El aviso de alcance y el filtro de Robots se activan en la prueba real. El ensayo produjo 7/7 análisis y 6/7 conformes con el protocolo. La revisión editorial provisional obtuvo 1/7 conformes, con críticos en Robots y Peinado. Las nuevas calibraciones se aplazan hasta disponer de un historial más amplio de noticias en la base de datos. La validación editorial reservada sigue cerrada. [Informe 1.3.2](hito4-calibration-v132.md).
