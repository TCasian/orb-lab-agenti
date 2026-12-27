import assert from 'node:assert/strict'; import test from 'node:test';
import { risposta, TRAGUARDO } from '../demo/copione.mjs';
const chiede = (testo, sistema = '') => risposta({ messages: [{ role: 'system', content: sistema }, { role: 'user', content: testo }] }).testo;
test('la demo divide il suo traguardo, e dice di non conoscerne altri', () => {
  assert.equal(JSON.parse(chiede(`Traguardo: ${TRAGUARDO}\nDividi il traguardo in compiti`)).compiti.length, 3); assert.match(chiede('Traguardo: un sito di candele\nDividi il traguardo in compiti'), /due lavori soli/);
});
test('il controllo della demo rifà davvero le somme', () => {
  const giudica = (totale) => JSON.parse(chiede(`${TRAGUARDO}\nCompito di Leo: Fare i conti.\nI file veri:\n{"elettrica":{"voci":{"prezzo":10,"energia":5},"totale":${totale}},"benzina":{"voci":{"prezzo":7},"totale":7}}\n\nIl compito è fatto?`));
  assert.equal(giudica(15).va, true); const no = giudica(12); assert.equal(no.va, false); assert.match(no.perche, /Mancano 3 euro/);
});
test('gli agenti usano strumenti, un passo per volta, e correggono se rimandati', () => {
  const d = (io, testo, usati = 0) => risposta({ tools: [{}], messages: [{ role: 'system', content: `Sei ${io}, un agente creato da Orb.` }, { role: 'user', content: `${TRAGUARDO}\n${testo}` }, ...Array.from({ length: usati }, () => ({ role: 'tool', content: '{}' }))] });
  assert.equal(d('Nora', 'vai').strumento, 'Write'); assert.match(d('Nora', 'vai', 1).testo, /FINITO/); assert.doesNotMatch(d('Leo', 'vai', 2).dati.content, /reduce/); assert.match(d('Leo', 'Il tuo lavoro è stato controllato e rimandato: x').dati.content, /reduce/);
});
test('un fiocco di neve ha sei bracci uguali: se non lo sono il controllo lo rimanda', () => {
  const giudica = (bracci) => JSON.parse(chiede(`Fai crescere un fiocco di neve con umidità 20\nCompito di Leo: Far crescere il fiocco. x\nI file veri:\n{"umidita":20,"passi":9,"bracci":${JSON.stringify(bracci)}}\n\nIl compito è fatto?`));
  assert.equal(giudica([74, 74, 74, 74, 74, 74]).va, true); const no = giudica([37, 37, 1, 37, 37, 1]); assert.equal(no.va, false); assert.match(no.perche, /sei lati identici/);
});
