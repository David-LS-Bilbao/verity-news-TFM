export interface PublisherIdentity { name: string; id: string }
const publishers: Array<[string, string, string]> = [
  ['cincodias.elpais.com', 'Cinco Días', 'cincodias'],
  ['elpais.com', 'El País', 'elpais'],
  ['elmundo.es', 'El Mundo', 'elmundo'],
  ['abc.es', 'ABC', 'abc'],
  ['lavanguardia.com', 'La Vanguardia', 'lavanguardia'],
  ['20minutos.es', '20 Minutos', '20minutos'],
  ['elconfidencial.com', 'El Confidencial', 'elconfidencial'],
  ['eldiario.es', 'elDiario.es', 'eldiario'],
  ['elespanol.com', 'El Español', 'elespanol'],
  ['larazon.es', 'La Razón', 'larazon'],
  ['publico.es', 'Público', 'publico'],
  ['eleconomista.es', 'El Economista', 'eleconomista'],
  ['expansion.com', 'Expansión', 'expansion'],
  ['bolsamania.com', 'Bolsamanía', 'bolsamania'],
  ['capitalradio.es', 'Capital Radio', 'capitalradio'],
  ['lainformacion.com', 'La Información', 'lainformacion'],
  ['merca2.es', 'Merca2', 'merca2'],
  ['emprendedores.es', 'Emprendedores', 'emprendedores'],
  ['businessinsider.es', 'Business Insider ES', 'businessinsider'],
  ['marca.com', 'Marca', 'marca'],
  ['mundodeportivo.com', 'Mundo Deportivo', 'mundodeportivo'],
  ['sport.es', 'Sport', 'sport'],
  ['estadiodeportivo.com', 'Estadio Deportivo', 'estadiodeportivo'],
  ['superdeporte.es', 'Superdeporte', 'superdeporte'],
  ['defensacentral.com', 'Defensa Central', 'defensacentral'],
  ['palco23.com', 'Palco23', 'palco23'],
  ['eurosport.com', 'Eurosport ES', 'eurosport'],
  ['besoccer.com', 'BeSoccer', 'besoccer'],
  ['xataka.com', 'Xataka', 'xataka'],
  ['genbeta.com', 'Genbeta', 'genbeta'],
  ['applesfera.com', 'Applesfera', 'applesfera'],
  ['computerhoy.com', 'Computer Hoy', 'computerhoy'],
  ['gizmodo.com', 'Gizmodo ES', 'gizmodo'],
  ['microsiervos.com', 'Microsiervos', 'microsiervos'],
  ['hipertextual.com', 'Hipertextual', 'hipertextual'],
  ['elchapuzasinformatico.com', 'El Chapuzas Informático', 'elchapuzas'],
  ['softonic.com', 'Softonic News', 'softonic'],
  ['muycomputer.com', 'MuyComputer', 'muycomputer'],
  ['agenciasinc.es', 'Agencia SINC', 'sinc'],
  ['muyinteresante.es', 'Muy Interesante', 'muyinteresante'],
  ['nationalgeographic.com', 'National Geographic ES', 'natgeo'],
  ['investigacionyciencia.es', 'Investigación y Ciencia', 'investigacionyciencia'],
  ['efeverde.com', 'EFE Verde', 'efeverde'],
  ['naukas.com', 'Naukas', 'naukas'],
  ['theconversation.com', 'The Conversation ES', 'theconversation'],
  ['europapress.es', 'Europa Press', 'europapress'],
  ['efe.com', 'EFE', 'efe'],
  ['infolibre.es', 'InfoLibre', 'infolibre'],
  ['vozpopuli.com', 'VozPópuli', 'vozpopuli'],
  ['theobjective.com', 'The Objective', 'theobjective'],
  ['moncloa.com', 'Moncloa.com', 'moncloa'],
  ['elplural.com', 'El Plural', 'elplural'],
  ['consumer.es', 'Consumer', 'consumer'],
  ['webconsultas.com', 'WebConsultas', 'webconsultas'],
  ['formulatv.com', 'FormulaTV', 'formulatv'],
  ['as.com', 'AS', 'as'],
  ['vanitatis.elconfidencial.com', 'Vanitatis', 'vanitatis'],
  ['e00-elmundo.uecdn.es', 'El Mundo', 'elmundo'],
  ['e00-marca.uecdn.es', 'Marca', 'marca'],
  ['e00-expansion.uecdn.es', 'Expansión', 'expansion'],
  ['nationalgeographic.com.es', 'National Geographic ES', 'natgeo'],
];

/** Identify the publisher by hostname, not arbitrary strings in the URL or RSS title. */
export function identifyPublisher(value: string): PublisherIdentity | null {
  try {
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol)) return null;
    const host = url.hostname.toLowerCase();
    if ((host === 'www.elespanol.com' || host === 'elespanol.com') && /^\/(?:rss\/)?invertia(?:\/|$)/.test(url.pathname)) {
      return { name: 'Invertia', id: 'invertia' };
    }
    const match = publishers.filter(([domain]) => host === domain || host.endsWith('.' + domain))
      .sort((a, b) => b[0].length - a[0].length)[0];
    return match ? { name: match[1], id: match[2] } : null;
  } catch { return null; }
}
