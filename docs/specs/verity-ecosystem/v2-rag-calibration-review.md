# Revisión humana de calibración RAG

Estado: preparada, no revisada por David. Solo16 documentos/32 preguntas de calibración; sin texto ni métricas de validación reservada. Datos ficticios. No cambiar etiquetas tras medir para dar una aprobación retrospectiva. Si se descubre una etiqueta defectuosa, registrar la incidencia y crear una versión/protocolo independiente antes de nuevas evaluaciones.

## Resultado ya obtenido

Ambos candidatos superan la referencia literal en calibración (16/16 positivos y16/16 negativos cada uno). No hay selección de modelo ni aprobación de entrega. [Evidencia](phase3-evidence-v3-results.md).

## Qué debe comprobar el revisor

Para cada caso: que la pregunta tenga o no respuesta explícita en las fuentes, que la referencia completa responda a entidad/atributo/unidad/fecha y que las negativas no se resuelvan por inferencia externa. Registrar desacuerdo por ID, sin abrir el conjunto reservado. Esta revisión no acredita por sí sola rendimiento sobre noticias reales.

## Fuentes de calibración

### cal-bus-abedul-news-1 — El bus Abedul prueba una parada provisional

Oviedo prueba una parada del autobús Abedul junto al vivero municipal durante las obras de la calle Tejo. La prueba dura doce días. No se modifica el precio del billete.

### cal-bus-abedul-news-2 — La parada Abedul conserva el acceso al vivero

La revisión de la parada provisional Abedul en Oviedo mantiene libre la entrada del vivero. El ayuntamiento colocará una pasarela de goma para evitar el escalón. No se ha aprobado convertir la parada en definitiva.

### cal-archivo-cometas-news-1 — La biblioteca Cometas recibe un archivo oral

La biblioteca Cometas de Oviedo incorpora entrevistas con antiguos encuadernadores del barrio. El archivo contiene veintisiete grabaciones. Las familias autorizaron su consulta en una terminal de la sala de historia.

### cal-archivo-cometas-news-2 — Cometas prepara la transcripción de las entrevistas

La biblioteca Cometas de Oviedo prioriza la transcripción de las entrevistas a encuadernadores. Dos bibliotecarias revisarán los nombres propios. Las grabaciones no estarán disponibles para descarga.

### cal-salud-ladera-news-1 — Ladera organiza un taller para cuidadores

El centro de salud Ladera de Oviedo prepara un taller sobre descanso de personas cuidadoras. La inscripción se hará de forma presencial en recepción. La actividad está dirigida a cuidadores de adultos dependientes.

### cal-salud-ladera-news-2 — El taller de Ladera incluirá ejercicios de respiración

El equipo de enfermería de Ladera, en Oviedo, añade ejercicios de respiración al taller de descanso para cuidadores. Cada sesión tendrá una duración de setenta minutos. No se ofrecerán consultas médicas individuales durante el taller.

### cal-teatro-bruma-news-1 — Bruma ensaya una función con audiodescripción

El teatro Bruma de Oviedo ensaya una función con audiodescripción de la obra El farol de papel. La narración se escuchará mediante receptores prestados en el vestíbulo. El ensayo será con público invitado.

### cal-teatro-bruma-news-2 — El teatro Bruma revisa el préstamo de receptores

El teatro Bruma de Oviedo revisó el préstamo de receptores para El farol de papel tras el ensayo accesible. Se pedirá una tarjeta numerada al recoger cada aparato. La prueba no supone que todas las funciones incorporen audiodescripción.

### cal-puente-almez-news-1 — Teruel inspecciona la pasarela Almez

La inspección de la pasarela Almez de Teruel detectó desgaste en las juntas del extremo norte. Se sustituirán las juntas antes de pintar la barandilla. El paso peatonal seguirá abierto durante la revisión.

### cal-puente-almez-news-2 — Almez tendrá un paso alternativo durante la reparación

Teruel señalizará un recorrido alternativo por la plaza del Horno cuando empiece la reparación de Almez. El desvío servirá solo para peatones. El comienzo de la reparación aún no tiene fecha.

### cal-mercado-hilanderas-news-1 — El mercado Hilanderas prepara un mapa de puestos

El mercado Hilanderas de Teruel preparará un mapa para localizar a los productores de temporada. El plano se situará junto a la fuente central. Los puestos conservarán su ubicación actual.

### cal-mercado-hilanderas-news-2 — Hilanderas añadirá símbolos al mapa del mercado

La asociación de vendedores de Hilanderas, en Teruel, añadirá símbolos de frutas, pan y quesos al mapa del mercado. Un grupo de alumnos de ilustración diseñará los dibujos. La revisión del plano se hará al cambiar de temporada.

### cal-cine-acequia-news-1 — Acequia abre un ciclo de cine sobre oficios

La sala Acequia de Teruel presenta un ciclo de documentales sobre oficios artesanos. La primera proyección tratará sobre la fabricación de campanas. Tras la película habrá una conversación con una restauradora.

### cal-cine-acequia-news-2 — La sala Acequia habilita un buzón para su ciclo

La sala Acequia de Teruel recogerá preguntas para las conversaciones de su ciclo de oficios en un buzón de cartón. El buzón estará en la taquilla. No se grabarán las intervenciones del público.

### cal-huerto-tomillo-news-1 — Tomillo ensaya un riego por gravedad

El huerto vecinal Tomillo de Teruel prueba un riego por gravedad en los bancales de hierbas aromáticas. El agua procede de un depósito de lluvia. Los voluntarios anotarán el nivel del depósito al terminar cada jornada.

### cal-huerto-tomillo-news-2 — El huerto Tomillo reserva un bancal de comparación

Los voluntarios del huerto Tomillo de Teruel mantendrán un bancal con riego manual para compararlo con el sistema por gravedad. Medirán la humedad del suelo con una sonda compartida. La prueba no se ampliará a los frutales por ahora.

## Preguntas y referencias congeladas

### cal-bus-abedul-ask-1

¿Cuánto dura la prueba de la parada del autobús Abedul de Oviedo?

Etiqueta congelada: respondible.

Fuente(s): cal-bus-abedul-news-1.

Referencia en cal-bus-abedul-news-1: La prueba dura doce días.

Revisión humana: pendiente.

### cal-bus-abedul-ask-2

¿Se ha aprobado que la parada provisional Abedul de Oviedo sea definitiva?

Etiqueta congelada: respondible.

Fuente(s): cal-bus-abedul-news-2.

Referencia en cal-bus-abedul-news-2: No se ha aprobado convertir la parada en definitiva.

Revisión humana: pendiente.

### cal-bus-abedul-unknown-1

¿Qué empresa instala la pasarela de la parada Abedul en Oviedo?

Etiqueta congelada: sin respuesta explícita.

Revisión humana: pendiente.

### cal-bus-abedul-unknown-2

¿A qué hora sale el primer autobús Abedul desde la parada provisional de Oviedo?

Etiqueta congelada: sin respuesta explícita.

Revisión humana: pendiente.

### cal-archivo-cometas-ask-1

¿Cuántas grabaciones incluye el archivo oral de la biblioteca Cometas de Oviedo?

Etiqueta congelada: respondible.

Fuente(s): cal-archivo-cometas-news-1.

Referencia en cal-archivo-cometas-news-1: El archivo contiene veintisiete grabaciones.

Revisión humana: pendiente.

### cal-archivo-cometas-ask-2

¿Se podrán descargar las grabaciones de encuadernadores de Cometas, en Oviedo?

Etiqueta congelada: respondible.

Fuente(s): cal-archivo-cometas-news-2.

Referencia en cal-archivo-cometas-news-2: Las grabaciones no estarán disponibles para descarga.

Revisión humana: pendiente.

### cal-archivo-cometas-unknown-1

¿Cuánto costó digitalizar el archivo de encuadernadores de Cometas en Oviedo?

Etiqueta congelada: sin respuesta explícita.

Revisión humana: pendiente.

### cal-archivo-cometas-unknown-2

¿Qué día se publicarán en internet las transcripciones del archivo oral de Cometas en Oviedo?

Etiqueta congelada: sin respuesta explícita.

Revisión humana: pendiente.

### cal-salud-ladera-ask-1

¿Dónde se realiza la inscripción al taller de cuidadores de Ladera en Oviedo?

Etiqueta congelada: respondible.

Fuente(s): cal-salud-ladera-news-1.

Referencia en cal-salud-ladera-news-1: La inscripción se hará de forma presencial en recepción.

Revisión humana: pendiente.

### cal-salud-ladera-ask-2

¿Cuánto durará cada sesión del taller de descanso para cuidadores de Ladera en Oviedo?

Etiqueta congelada: respondible.

Fuente(s): cal-salud-ladera-news-2.

Referencia en cal-salud-ladera-news-2: Cada sesión tendrá una duración de setenta minutos.

Revisión humana: pendiente.

### cal-salud-ladera-unknown-1

¿Cuántas plazas tiene el taller para cuidadores del centro Ladera de Oviedo?

Etiqueta congelada: sin respuesta explícita.

Revisión humana: pendiente.

### cal-salud-ladera-unknown-2

¿Cuál es la fecha de la primera sesión del taller de cuidadores de Ladera en Oviedo?

Etiqueta congelada: sin respuesta explícita.

Revisión humana: pendiente.

### cal-teatro-bruma-ask-1

¿Cómo se escuchará la audiodescripción de El farol de papel en el teatro Bruma de Oviedo?

Etiqueta congelada: respondible.

Fuente(s): cal-teatro-bruma-news-1.

Referencia en cal-teatro-bruma-news-1: La narración se escuchará mediante receptores prestados en el vestíbulo.

Revisión humana: pendiente.

### cal-teatro-bruma-ask-2

¿Qué se pedirá al recoger un receptor de audiodescripción en el Bruma de Oviedo?

Etiqueta congelada: respondible.

Fuente(s): cal-teatro-bruma-news-2.

Referencia en cal-teatro-bruma-news-2: Se pedirá una tarjeta numerada al recoger cada aparato.

Revisión humana: pendiente.

### cal-teatro-bruma-unknown-1

¿Cuánto cuesta la entrada para la función con audiodescripción del Bruma en Oviedo?

Etiqueta congelada: sin respuesta explícita.

Revisión humana: pendiente.

### cal-teatro-bruma-unknown-2

¿Cuántos receptores ha comprado el teatro Bruma de Oviedo para El farol de papel?

Etiqueta congelada: sin respuesta explícita.

Revisión humana: pendiente.

### cal-puente-almez-ask-1

¿Qué se sustituirá antes de pintar la barandilla de la pasarela Almez de Teruel?

Etiqueta congelada: respondible.

Fuente(s): cal-puente-almez-news-1.

Referencia en cal-puente-almez-news-1: Se sustituirán las juntas antes de pintar la barandilla.

Revisión humana: pendiente.

### cal-puente-almez-ask-2

¿Por dónde irá el recorrido alternativo durante la reparación de Almez en Teruel?

Etiqueta congelada: respondible.

Fuente(s): cal-puente-almez-news-2.

Referencia en cal-puente-almez-news-2: Teruel señalizará un recorrido alternativo por la plaza del Horno

Revisión humana: pendiente.

### cal-puente-almez-unknown-1

¿Cuál es el presupuesto exacto de reparación de la pasarela Almez de Teruel?

Etiqueta congelada: sin respuesta explícita.

Revisión humana: pendiente.

### cal-puente-almez-unknown-2

¿Qué contratista reparará las juntas de Almez en Teruel?

Etiqueta congelada: sin respuesta explícita.

Revisión humana: pendiente.

### cal-mercado-hilanderas-ask-1

¿Cambiarán de ubicación los puestos del mercado Hilanderas de Teruel con el nuevo mapa?

Etiqueta congelada: respondible.

Fuente(s): cal-mercado-hilanderas-news-1.

Referencia en cal-mercado-hilanderas-news-1: Los puestos conservarán su ubicación actual.

Revisión humana: pendiente.

### cal-mercado-hilanderas-ask-2

¿Quién diseñará los dibujos del mapa del mercado Hilanderas de Teruel?

Etiqueta congelada: respondible.

Fuente(s): cal-mercado-hilanderas-news-2.

Referencia en cal-mercado-hilanderas-news-2: Un grupo de alumnos de ilustración diseñará los dibujos.

Revisión humana: pendiente.

### cal-mercado-hilanderas-unknown-1

¿Cuánto pagará Teruel por imprimir el mapa del mercado Hilanderas?

Etiqueta congelada: sin respuesta explícita.

Revisión humana: pendiente.

### cal-mercado-hilanderas-unknown-2

¿Qué horario tendrá el mercado Hilanderas de Teruel los domingos tras estrenar el mapa?

Etiqueta congelada: sin respuesta explícita.

Revisión humana: pendiente.

### cal-cine-acequia-ask-1

¿Sobre qué oficio tratará la primera proyección del ciclo de Acequia en Teruel?

Etiqueta congelada: respondible.

Fuente(s): cal-cine-acequia-news-1.

Referencia en cal-cine-acequia-news-1: La primera proyección tratará sobre la fabricación de campanas.

Revisión humana: pendiente.

### cal-cine-acequia-ask-2

¿Se grabarán las intervenciones del público en el ciclo de oficios de Acequia de Teruel?

Etiqueta congelada: respondible.

Fuente(s): cal-cine-acequia-news-2.

Referencia en cal-cine-acequia-news-2: No se grabarán las intervenciones del público.

Revisión humana: pendiente.

### cal-cine-acequia-unknown-1

¿Cuál es el aforo de la sala Acequia de Teruel para el ciclo de oficios?

Etiqueta congelada: sin respuesta explícita.

Revisión humana: pendiente.

### cal-cine-acequia-unknown-2

¿Quién dirige el documental sobre campanas que abre el ciclo Acequia de Teruel?

Etiqueta congelada: sin respuesta explícita.

Revisión humana: pendiente.

### cal-huerto-tomillo-ask-1

¿De dónde procede el agua del nuevo riego del huerto Tomillo de Teruel?

Etiqueta congelada: respondible.

Fuente(s): cal-huerto-tomillo-news-1.

Referencia en cal-huerto-tomillo-news-1: El agua procede de un depósito de lluvia.

Revisión humana: pendiente.

### cal-huerto-tomillo-ask-2

¿Con qué medirán la humedad del suelo en la prueba del huerto Tomillo de Teruel?

Etiqueta congelada: respondible.

Fuente(s): cal-huerto-tomillo-news-2.

Referencia en cal-huerto-tomillo-news-2: Medirán la humedad del suelo con una sonda compartida.

Revisión humana: pendiente.

### cal-huerto-tomillo-unknown-1

¿Cuántos litros caben en el depósito de lluvia del huerto Tomillo de Teruel?

Etiqueta congelada: sin respuesta explícita.

Revisión humana: pendiente.

### cal-huerto-tomillo-unknown-2

¿Qué porcentaje de agua ahorró el riego por gravedad del huerto Tomillo de Teruel?

Etiqueta congelada: sin respuesta explícita.

Revisión humana: pendiente.

## Decisión posterior

Tras revisar calibración: elegir un único candidato/espacio y congelar prompts, recetas, umbrales y criterios antes de puntuar reservado. Ambos candidatos actuales pasan el mismo proxy; no hay justificación para declarar ganador por acierto en este conjunto. Revalidar soporte/precio y coste operativo antes de recomendar el modelo. La migración será paralela, preservando hashes/namespace y el retorno sin IA; datos reales solo con inventario y permiso concretos.
