'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {isSafeReason,visibleReason} = require('../../tools/admin/reason.cjs');
for (const [label,reason] of Object.entries({
  email:'Contacto lector@example.invalid', phone:'Llamar al 612 345 678', document:'Solicitud 12345678Z',
  auth:'Bearer sample-only', key:'api_key: sample-only', uri:'https://demo:example@feed.invalid/rss',
  pem:'-----BEGIN ' + 'PRIVATE KEY-----', jwt:'eyJabc123.test.example', secret:'contraseña = muestra',
  hidden:'To\u200bken: prueba', multiline:'Revisar\ncanal local', long:'x'.repeat(501),
  compatibility:'ｔｏｋｅｎ＝muestra', invalid:null
})) {
  test('private audit reason blocked and hidden on read: '+label, () => {
    assert.equal(isSafeReason(reason),false);
    assert.equal(visibleReason(reason),'Motivo oculto por privacidad');
  });
}
test('ordinary Spanish reasons retain punctuation and accents', () => {
  const input='Revisión del plan PREMIUM y del límite de 5.000 análisis';
  assert.equal(isSafeReason(input),true);
  assert.equal(visibleReason(input),input);
});
