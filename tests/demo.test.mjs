import assert from 'node:assert/strict'; import test from 'node:test';
import { risposta, TRAGUARDO } from '../demo/copione.mjs';
const chiede = (testo, sistema = '') => risposta({ messages: [{ role: 'system', content: sistema }, { role: 'user', content: testo }] }).testo;
test('la demo divide il suo traguardo, e dice di non conoscerne altri', () => {
  assert.equal(JSON.parse(chiede(`Traguardo: ${TRAGUARDO}\nDividi il traguardo in compiti`)).compiti.length, 3); assert.match(chiede('Traguardo: un sito di candele\nDividi il traguardo in compiti'), /conosco pochi lavori/);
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
test('la stanza di Python: se il ciclo fa quattro giri torna indietro, e Elio sa spiegare perché sono cinque', () => {
  const T = 'Crea una stanza per studiare Python', d = (testo, usati = 0) => risposta({ tools: [{}], messages: [{ role: 'system', content: 'Sei Leo, un agente creato da Orb.' }, { role: 'user', content: `${T}\n${testo}` }, ...Array.from({ length: usati }, () => ({ role: 'tool', content: '{}' }))] });
  assert.match(d('vai').dati.content, /range\(1, 5\)/); assert.match(d('Il tuo lavoro è stato controllato e rimandato: x').dati.content, /range\(1, 6\)/);
  assert.match(risposta({ messages: [{ role: 'system', content: 'Sei Elio. Parli con chi gioca.' }, { role: 'user', content: 'Perché il ciclo fa cinque giri?' }] }).testo, /range/);
});
test('gli oggetti che si inventano gli agenti nella demo sono oggetti veri dell\'isola', async () => {
  const [{ leggiModello }, aula, decidono] = await Promise.all([import('../src/mondo/modelli.ts'), import('../demo/aula.mjs'), import('../demo/decidono.mjs')]);
  for (const o of [...aula.OGGETTI, ...decidono.OGGETTI]) { const r = leggiModello(JSON.stringify(o)); assert.equal(r.bozza?.nome, o.nome); assert.equal(r.bozza?.usi?.length ?? 0, o.usi?.length ?? 0, o.nome); assert.deepEqual(r.avvisi ?? [], []); }
  assert.ok(decidono.OGGETTI.some((o) => o.usi.some((u) => u.chiama)));
});
