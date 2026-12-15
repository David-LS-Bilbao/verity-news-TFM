export interface RssSource {
  id: string;
  name: string;
  url: string;
  category: string;
  active: boolean;
  region?: string; // Sprint 32: Para filtrar fuentes locales por ubicación
}

/**
 * Sprint 32: Mapping de provincias/regiones a fuentes locales
 * Usado para recomendar fuentes según la ubicación del usuario
 */
export const REGION_TO_SOURCES: Record<string, string[]> = {
  // Galicia
  'A Coruña': ['vozgalicia', 'laopinioncoruna'],
  'La Coruña': ['vozgalicia', 'laopinioncoruna'],
  'Coruña': ['vozgalicia', 'laopinioncoruna'],
  'Lugo': ['vozgalicia', 'elprogreso'],
  'Ourense': ['vozgalicia'],
  'Orense': ['vozgalicia'],
  'Pontevedra': ['vozgalicia', 'farodevigo'],
  'Vigo': ['farodevigo'],
  'Galicia': ['vozgalicia', 'farodevigo', 'laopinioncoruna', 'elprogreso'],

  // País Vasco / Euskadi
  'Álava': ['elcorreo', 'diariovasco'],
  'Araba': ['elcorreo', 'diariovasco'],
  'Vizcaya': ['elcorreo', 'diariovasco'],
  'Bizkaia': ['elcorreo', 'diariovasco'],
  'Guipúzcoa': ['diariovasco', 'noticiasgipuzkoa'],
  'Gipuzkoa': ['diariovasco', 'noticiasgipuzkoa'],
  'Bilbao': ['elcorreo'],
  'San Sebastián': ['diariovasco', 'noticiasgipuzkoa'],
  'Donostia': ['diariovasco', 'noticiasgipuzkoa'],
  'Vitoria': ['elcorreo'],
  'País Vasco': ['elcorreo', 'diariovasco', 'noticiasgipuzkoa'],
  'Euskadi': ['elcorreo', 'diariovasco', 'noticiasgipuzkoa'],

  // Cataluña / Catalunya
  'Barcelona': ['diaridebarcelona', 'elperiodico', 'regio7'],
  'Girona': ['diaridebarcelona'],
  'Gerona': ['diaridebarcelona'],
  'Tarragona': ['diaritarragona'],
  'Lleida': ['diaridebarcelona'],
  'Lérida': ['diaridebarcelona'],
  'Cataluña': ['diaridebarcelona', 'elperiodico', 'regio7', 'diaritarragona'],
  'Catalunya': ['diaridebarcelona', 'elperiodico', 'regio7', 'diaritarragona'],

  // Madrid - Comunidad de Madrid (ampliado con fuentes regionales)
  'Madrid': ['telemadrid', 'madriddiario', 'somosmadrid', 'comunidad_madrid_news', 'el_espanol_madrid', 'abc_madrid'],
  'Mostoles': ['telemadrid', 'madriddiario', 'somosmadrid', 'comunidad_madrid_news', 'el_espanol_madrid'],
  'Móstoles': ['telemadrid', 'madriddiario', 'somosmadrid', 'comunidad_madrid_news', 'el_espanol_madrid'],
  'Alcalá de Henares': ['telemadrid', 'comunidad_madrid_news', 'el_espanol_madrid'],
  'Leganés': ['telemadrid', 'madriddiario', 'comunidad_madrid_news'],
  'Fuenlabrada': ['telemadrid', 'madriddiario', 'comunidad_madrid_news'],
  'Alcorcón': ['telemadrid', 'madriddiario', 'comunidad_madrid_news'],
  'Getafe': ['telemadrid', 'madriddiario', 'comunidad_madrid_news'],
  'Comunidad de Madrid': ['telemadrid', 'madriddiario', 'somosmadrid', 'comunidad_madrid_news', 'el_espanol_madrid', 'abc_madrid'],

  // Andalucía
  'Málaga': ['diariosur'],
  'Sevilla': ['diariodesevilla'],
  'Granada': ['ideal'],
  'Córdoba': ['diariocordoba'],
  'Jaén': ['diariojaen'],
  'Huelva': ['diariosur'],
  'Cádiz': ['diariosur'],
  'Almería': ['ideal'],
  'Andalucía': ['diariosur', 'diariodesevilla', 'ideal', 'diariocordoba', 'diariojaen'],

  // Comunidad Valenciana
  'Valencia': ['levante', 'lasprovincias'],
  'Alicante': ['informacion'],
  'Castellón': ['levante'],
  'Castelló': ['levante'],
  'Comunidad Valenciana': ['levante', 'lasprovincias', 'informacion'],
  'Comunitat Valenciana': ['levante', 'lasprovincias', 'informacion'],

  // Aragón
  'Zaragoza': ['heraldo'],
  'Huesca': ['heraldo', 'diarioaltoaragon'],
  'Teruel': ['heraldo'],
  'Aragón': ['heraldo', 'diarioaltoaragon'],

  // Murcia
  'Murcia': ['laopinionmurcia', 'laverdad'],

  // Asturias
  'Asturias': ['lne', 'elcomercio'],
  'Oviedo': ['lne'],
  'Gijón': ['elcomercio'],

  // Cantabria
  'Cantabria': ['eldiariomontanes'],
  'Santander': ['eldiariomontanes'],

  // Castilla y León
  'Valladolid': ['nortecastilla'],
  'León': ['diariodeleon'],
  'Burgos': ['diariodeburgos'],
  'Salamanca': ['nortecastilla'],
  'Ávila': ['nortecastilla'],
  'Segovia': ['nortecastilla'],
  'Soria': ['nortecastilla'],
  'Zamora': ['nortecastilla'],
  'Palencia': ['nortecastilla'],
  'Castilla y León': ['nortecastilla', 'diariodeleon', 'diariodeburgos'],

  // La Rioja
  'La Rioja': ['larioja'],
  'Logroño': ['larioja'],

  // Navarra
  'Navarra': ['diariodenavarra', 'noticiasnavarra'],
  'Pamplona': ['diariodenavarra', 'noticiasnavarra'],

  // Extremadura
  'Extremadura': ['hoy', 'elperiodicoextremadura'],
  'Badajoz': ['hoy'],
  'Cáceres': ['hoy'],

  // Islas Baleares
  'Baleares': ['ultimahora', 'diariodemallorca'],
  'Islas Baleares': ['ultimahora', 'diariodemallorca'],
  'Mallorca': ['ultimahora', 'diariodemallorca'],
  'Palma': ['ultimahora', 'diariodemallorca'],
  'Ibiza': ['ultimahora'],
  'Menorca': ['ultimahora'],

  // Islas Canarias
  'Canarias': ['canarias7', 'laprovincia'],
  'Islas Canarias': ['canarias7', 'laprovincia'],
  'Las Palmas': ['laprovincia'],
  'Gran Canaria': ['laprovincia'],
  'Tenerife': ['canarias7'],
  'Santa Cruz de Tenerife': ['canarias7'],
};

/**
 * Default Spanish media sources (60+ outlets)
 * Solo 3 activos por defecto para no saturar
 */
export const DEFAULT_SOURCES: RssSource[] = [
  // --- GENERAL (TOP 10) --- Solo 4 primeras activas por defecto
  { id: 'elpais', name: 'El País', url: 'https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/portada', active: true, category: 'General' },
  { id: 'elmundo', name: 'El Mundo', url: 'https://e00-elmundo.uecdn.es/elmundo/rss/portada.xml', active: true, category: 'General' },
  { id: '20min', name: '20 Minutos', url: 'https://www.20minutos.es/rss/', active: true, category: 'General' },
  { id: 'abc', name: 'Diario ABC', url: 'https://www.abc.es/rss/2.0/portada', active: true, category: 'General' },
  { id: 'lavanguardia', name: 'La Vanguardia', url: 'https://www.lavanguardia.com/mvc/feed/rss/home', active: false, category: 'General' },
  { id: 'elconfi', name: 'El Confidencial', url: 'https://rss.elconfidencial.com/espana/', active: false, category: 'General' },
  { id: 'elespanol', name: 'El Español', url: 'https://www.elespanol.com/rss/', active: false, category: 'General' },
  { id: 'larazon', name: 'La Razón', url: 'https://www.larazon.es/rss/portada.xml', active: false, category: 'General' },
  { id: 'eldiario', name: 'Eldiario.es', url: 'https://www.eldiario.es/rss/', active: false, category: 'General' },
  { id: 'publico', name: 'Público', url: 'https://www.publico.es/rss/', active: false, category: 'General' },

  // --- ECONOMÍA (TOP 10) --- Solo 4 primeras activas por defecto
  { id: 'eleconomista', name: 'El Economista', url: 'https://www.eleconomista.es/rss/rss-portada.php', active: true, category: 'Economía' },
  { id: 'cincodias', name: 'Cinco Días', url: 'https://cincodias.elpais.com/seccion/rss/portada/', active: true, category: 'Economía' },
  { id: 'expansion', name: 'Expansión', url: 'https://e00-expansion.uecdn.es/rss/portada.xml', active: true, category: 'Economía' },
  { id: 'invertia', name: 'Invertia', url: 'https://www.elespanol.com/invertia/rss/', active: true, category: 'Economía' },
  { id: 'bolsamania', name: 'Bolsamanía', url: 'https://www.bolsamania.com/rss/rss_bolsamania.xml', active: false, category: 'Economía' },
  { id: 'capitalradio', name: 'Capital Radio', url: 'https://www.capitalradio.es/rss', active: false, category: 'Economía' },
  { id: 'lainformacion', name: 'La Información', url: 'https://www.lainformacion.com/rss/', active: false, category: 'Economía' },
  { id: 'merca2', name: 'Merca2', url: 'https://www.merca2.es/feed/', active: false, category: 'Economía' },
  { id: 'emprendedores', name: 'Emprendedores', url: 'https://www.emprendedores.es/feed/', active: false, category: 'Economía' },
  { id: 'businessinsider', name: 'Business Insider ES', url: 'https://www.businessinsider.es/rss', active: false, category: 'Economía' },

  // --- DEPORTES (TOP 10) --- Solo 4 primeras activas por defecto
  { id: 'marca', name: 'Marca', url: 'https://e00-marca.uecdn.es/rss/portada.xml', active: true, category: 'Deportes' },
  { id: 'as', name: 'Diario AS', url: 'https://as.com/rss/tikitakas/portada.xml', active: true, category: 'Deportes' },
  { id: 'mundodeportivo', name: 'Mundo Deportivo', url: 'https://www.mundodeportivo.com/mvc/feed/rss/home', active: true, category: 'Deportes' },
  { id: 'sport', name: 'Diario Sport', url: 'https://www.sport.es/rss/last-news/news.xml', active: true, category: 'Deportes' },
  { id: 'estadiodeportivo', name: 'Estadio Deportivo', url: 'https://www.estadiodeportivo.com/rss/', active: false, category: 'Deportes' },
  { id: 'superdeporte', name: 'Superdeporte', url: 'https://www.superdeporte.es/rss/section/2', active: false, category: 'Deportes' },
  { id: 'defensacentral', name: 'Defensa Central', url: 'https://www.defensacentral.com/rss/', active: false, category: 'Deportes' },
  { id: 'palco23', name: 'Palco23', url: 'https://www.palco23.com/rss', active: false, category: 'Deportes' },
  { id: 'eurosport', name: 'Eurosport ES', url: 'https://espanol.eurosport.com/rss.xml', active: false, category: 'Deportes' },
  { id: 'besoccer', name: 'BeSoccer', url: 'https://es.besoccer.com/rss/noticias', active: false, category: 'Deportes' },

  // --- TECNOLOGÍA (TOP 10) --- Solo 4 primeras activas por defecto
  { id: 'xataka', name: 'Xataka', url: 'https://www.xataka.com/feed/index.xml', active: true, category: 'Tecnología' },
  { id: 'genbeta', name: 'Genbeta', url: 'https://www.genbeta.com/feed/index.xml', active: true, category: 'Tecnología' },
  { id: 'applesfera', name: 'Applesfera', url: 'https://www.applesfera.com/feed/index.xml', active: true, category: 'Tecnología' },
  { id: 'computerhoy', name: 'Computer Hoy', url: 'https://computerhoy.com/feed', active: true, category: 'Tecnología' },
  { id: 'gizmodo', name: 'Gizmodo ES', url: 'https://es.gizmodo.com/rss', active: false, category: 'Tecnología' },
  { id: 'microsiervos', name: 'Microsiervos', url: 'https://www.microsiervos.com/index.xml', active: false, category: 'Tecnología' },
  { id: 'hipertextual', name: 'Hipertextual', url: 'https://hipertextual.com/feed', active: false, category: 'Tecnología' },
  { id: 'elchapuzas', name: 'El Chapuzas Informático', url: 'https://elchapuzasinformatico.com/feed/', active: false, category: 'Tecnología' },
  { id: 'softonic', name: 'Softonic News', url: 'https://www.softonic.com/es/articulos/feed', active: false, category: 'Tecnología' },
  { id: 'muycomputer', name: 'MuyComputer', url: 'https://www.muycomputer.com/feed/', active: false, category: 'Tecnología' },

  // --- CIENCIA (TOP 8) --- Solo 4 primeras activas por defecto
  { id: 'agenciasinc', name: 'Agencia SINC', url: 'https://www.agenciasinc.es/var/ezflow_site/storage/rss/rss_portada.xml', active: true, category: 'Ciencia' },
  { id: 'muyinteresante', name: 'Muy Interesante', url: 'https://www.muyinteresante.es/rss', active: true, category: 'Ciencia' },
  { id: 'natgeo', name: 'National Geographic', url: 'https://www.nationalgeographic.com.es/feeds/rss/', active: true, category: 'Ciencia' },
  { id: 'investigacionyciencia', name: 'Investigación y Ciencia', url: 'https://www.investigacionyciencia.es/rss/noticias.xml', active: true, category: 'Ciencia' },
  { id: 'efeverde', name: 'EFE Verde', url: 'https://www.efeverde.com/feed/', active: false, category: 'Ciencia' },
  { id: 'naukas', name: 'Naukas', url: 'https://naukas.com/feed/', active: false, category: 'Ciencia' },
  { id: 'theconversation', name: 'The Conversation ES', url: 'https://theconversation.com/es/articles.atom', active: false, category: 'Ciencia' },
  { id: 'materia', name: 'Materia (El País)', url: 'https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/section/ciencia/portada', active: false, category: 'Ciencia' },

  // --- POLÍTICA (TOP 8) --- Solo 4 primeras activas por defecto
  { id: 'europapress_nac', name: 'Europa Press Nacional', url: 'https://www.europapress.es/rss/rss.aspx?ch=00066', active: true, category: 'Política' },
  { id: 'efe_pol', name: 'EFE Política', url: 'https://www.efe.com/efe/espana/politica/10002.xml', active: true, category: 'Política' },
  { id: 'eldiario_pol', name: 'Eldiario.es Política', url: 'https://www.eldiario.es/rss/politica/', active: true, category: 'Política' },
  { id: 'infolibre', name: 'InfoLibre', url: 'https://www.infolibre.es/rss/', active: true, category: 'Política' },
  { id: 'vozpopuli', name: 'VozPópuli', url: 'https://www.vozpopuli.com/rss', active: false, category: 'Política' },
  { id: 'theobjective', name: 'The Objective', url: 'https://theobjective.com/feed/', active: false, category: 'Política' },
  { id: 'moncloa', name: 'Moncloa.com', url: 'https://www.moncloa.com/feed/', active: false, category: 'Política' },
  { id: 'elplural', name: 'El Plural', url: 'https://www.elplural.com/rss', active: false, category: 'Política' },

  // --- LOCAL (Diarios Regionales - 40 fuentes) --- Solo 4 primeras activas por defecto
  // Galicia (4 fuentes)
  { id: 'vozgalicia', name: 'La Voz de Galicia', url: 'https://www.lavozdegalicia.es/rss/portada.xml', active: true, category: 'Local', region: 'Galicia' },
  { id: 'farodevigo', name: 'Faro de Vigo', url: 'https://www.farodevigo.es/rss/2.0/?section=portada', active: false, category: 'Local', region: 'Galicia' },
  { id: 'laopinioncoruna', name: 'La Opinión A Coruña', url: 'https://www.laopinioncoruna.es/rss/2.0/?section=portada', active: false, category: 'Local', region: 'Galicia' },
  { id: 'elprogreso', name: 'El Progreso (Lugo)', url: 'https://www.elprogreso.es/rss/', active: false, category: 'Local', region: 'Galicia' },

  // País Vasco (3 fuentes)
  { id: 'elcorreo', name: 'El Correo', url: 'https://www.elcorreo.com/rss/2.0/?section=portada', active: true, category: 'Local', region: 'País Vasco' },
  { id: 'diariovasco', name: 'El Diario Vasco', url: 'https://www.diariovasco.com/rss/2.0/?section=portada', active: false, category: 'Local', region: 'País Vasco' },
  { id: 'noticiasgipuzkoa', name: 'Noticias de Gipuzkoa', url: 'https://www.noticiasdegipuzkoa.eus/rss/2.0/?section=portada', active: false, category: 'Local', region: 'País Vasco' },

  // Cataluña (4 fuentes)
  { id: 'diaridebarcelona', name: 'Diari de Girona', url: 'https://www.diaridegirona.cat/rss/', active: false, category: 'Local', region: 'Cataluña' },
  { id: 'elperiodico', name: 'El Periódico', url: 'https://www.elperiodico.com/es/rss/rss_portada.xml', active: false, category: 'Local', region: 'Cataluña' },
  { id: 'regio7', name: 'Regió7 (Barcelona)', url: 'https://www.regio7.cat/rss/', active: false, category: 'Local', region: 'Cataluña' },
  { id: 'diaritarragona', name: 'Diari de Tarragona', url: 'https://www.diaridetarragona.com/rss/', active: false, category: 'Local', region: 'Cataluña' },

  // Madrid - Comunidad de Madrid (6 fuentes)
  { id: 'telemadrid', name: 'Telemadrid', url: 'https://www.telemadrid.es/rss/', active: true, category: 'Local', region: 'Madrid' },
  { id: 'madriddiario', name: 'Madrid Diario', url: 'https://www.madriddiario.es/rss', active: true, category: 'Local', region: 'Madrid' },
  { id: 'somosmadrid', name: 'Somos Madrid', url: 'https://www.somosmalasana.com/feed/', active: true, category: 'Local', region: 'Madrid' },
  { id: 'comunidad_madrid_news', name: 'Comunidad de Madrid (Noticias)', url: 'https://www.comunidad.madrid/rss-noticias', active: true, category: 'Local', region: 'Madrid' },
  { id: 'el_espanol_madrid', name: 'El Español - Madrid', url: 'https://www.elespanol.com/rss/madrid', active: true, category: 'Local', region: 'Madrid' },
  { id: 'abc_madrid', name: 'ABC Madrid', url: 'https://www.abc.es/rss/2.0/madrid/', active: false, category: 'Local', region: 'Madrid' },

  // Andalucía (5 fuentes)
  { id: 'diariosur', name: 'Diario Sur (Málaga)', url: 'https://www.diariosur.es/rss/2.0/?section=portada', active: false, category: 'Local', region: 'Andalucía' },
  { id: 'diariodesevilla', name: 'Diario de Sevilla', url: 'https://www.diariodesevilla.es/rss/2.0/?section=portada', active: false, category: 'Local', region: 'Andalucía' },
  { id: 'ideal', name: 'Ideal Granada', url: 'https://www.ideal.es/rss/2.0/?section=portada', active: false, category: 'Local', region: 'Andalucía' },
  { id: 'diariocordoba', name: 'Diario Córdoba', url: 'https://www.diariocordoba.com/rss/2.0/?section=portada', active: false, category: 'Local', region: 'Andalucía' },
  { id: 'diariojaen', name: 'Diario Jaén', url: 'https://www.diariojaen.es/rss/2.0/?section=portada', active: false, category: 'Local', region: 'Andalucía' },

  // Comunidad Valenciana (3 fuentes)
  { id: 'levante', name: 'Levante-EMV', url: 'https://www.levante-emv.com/rss/2.0/?section=portada', active: true, category: 'Local', region: 'Valencia' },
  { id: 'lasprovincias', name: 'Las Provincias', url: 'https://www.lasprovincias.es/rss/2.0/?section=portada', active: false, category: 'Local', region: 'Valencia' },
  { id: 'informacion', name: 'Información (Alicante)', url: 'https://www.diarioinformacion.com/rss/2.0/?section=portada', active: false, category: 'Local', region: 'Valencia' },

  // Aragón (2 fuentes)
  { id: 'heraldo', name: 'Heraldo de Aragón', url: 'https://www.heraldo.es/rss/seccion/portada/', active: true, category: 'Local', region: 'Aragón' },
  { id: 'diarioaltoaragon', name: 'Diario del AltoAragón', url: 'https://www.diariodelaltoaragon.es/rss/', active: false, category: 'Local', region: 'Aragón' },

  // Murcia (2 fuentes)
  { id: 'laopinionmurcia', name: 'La Opinión de Murcia', url: 'https://www.laopiniondemurcia.es/rss/2.0/?section=portada', active: false, category: 'Local', region: 'Murcia' },
  { id: 'laverdad', name: 'La Verdad (Murcia)', url: 'https://www.laverdad.es/rss/2.0/?section=portada', active: false, category: 'Local', region: 'Murcia' },

  // Asturias (2 fuentes)
  { id: 'lne', name: 'La Nueva España', url: 'https://www.lne.es/rss/2.0/?section=portada', active: false, category: 'Local', region: 'Asturias' },
  { id: 'elcomercio', name: 'El Comercio (Asturias)', url: 'https://www.elcomercio.es/rss/2.0/?section=portada', active: false, category: 'Local', region: 'Asturias' },

  // Cantabria (1 fuente)
  { id: 'eldiariomontanes', name: 'El Diario Montañés', url: 'https://www.eldiariomontanes.es/rss/2.0/?section=portada', active: false, category: 'Local', region: 'Cantabria' },

  // Castilla y León (3 fuentes)
  { id: 'nortecastilla', name: 'El Norte de Castilla', url: 'https://www.elnortedecastilla.es/rss/2.0/?section=portada', active: false, category: 'Local', region: 'Castilla y León' },
  { id: 'diariodeleon', name: 'Diario de León', url: 'https://www.diariodeleon.es/rss/2.0/?section=portada', active: false, category: 'Local', region: 'Castilla y León' },
  { id: 'diariodeburgos', name: 'Diario de Burgos', url: 'https://www.diariodeburgos.es/rss/', active: false, category: 'Local', region: 'Castilla y León' },

  // La Rioja (1 fuente)
  { id: 'larioja', name: 'La Rioja', url: 'https://www.larioja.com/rss/2.0/?section=portada', active: false, category: 'Local', region: 'La Rioja' },

  // Navarra (2 fuentes)
  { id: 'diariodenavarra', name: 'Diario de Navarra', url: 'https://www.diariodenavarra.es/rss/', active: false, category: 'Local', region: 'Navarra' },
  { id: 'noticiasnavarra', name: 'Noticias de Navarra', url: 'https://www.noticiasdenavarra.com/rss/', active: false, category: 'Local', region: 'Navarra' },

  // Extremadura (2 fuentes)
  { id: 'hoy', name: 'Hoy (Extremadura)', url: 'https://www.hoy.es/rss/2.0/?section=portada', active: false, category: 'Local', region: 'Extremadura' },
  { id: 'elperiodicoextremadura', name: 'El Periódico Extremadura', url: 'https://www.elperiodicoextremadura.com/rss/', active: false, category: 'Local', region: 'Extremadura' },

  // Islas Baleares (2 fuentes)
  { id: 'ultimahora', name: 'Última Hora (Mallorca)', url: 'https://www.ultimahora.es/rss/', active: false, category: 'Local', region: 'Baleares' },
  { id: 'diariodemallorca', name: 'Diario de Mallorca', url: 'https://www.diariodemallorca.es/rss/2.0/?section=portada', active: false, category: 'Local', region: 'Baleares' },

  // Islas Canarias (2 fuentes)
  { id: 'canarias7', name: 'Canarias7', url: 'https://www.canarias7.es/rss/', active: false, category: 'Local', region: 'Canarias' },
  { id: 'laprovincia', name: 'La Provincia (Las Palmas)', url: 'https://www.laprovincia.es/rss/2.0/?section=portada', active: false, category: 'Local', region: 'Canarias' },
];
