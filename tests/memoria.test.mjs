import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import test from 'node:test';
import assert from 'node:assert/strict';
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-mem-'));
/** Un finto servizio di embedding: ogni gruppo di parole che vogliono dire la stessa cosa è una direzione. */
const SENSI = [/caffè|bevanda/i, /pubblica|online/i, /gatto|felino/i, /martedì|scuola/i, /snake|serpente/i, /budget|soldi/i], chieste = [];
let acceso = true;
const srv = http.createServer((q, r) => { let b = ''; q.on('data', (c) => { b += c; }); q.on('end', () => {
  const x = JSON.parse(b); chieste.push({ ...x, chiave: q.headers.authorization }); if (!acceso) { r.statusCode = 503; r.end('{}'); return; }
  // Alla rovescia apposta: conta l'indice, non l'ordine d'arrivo.
  r.end(JSON.stringify({ data: x.input.map((t, index) => ({ index, embedding: [...SENSI.map((s) => (s.test(t) ? 1 : 0)), 1] })).reverse() }));
}); });
await new Promise((k) => srv.listen(0, '127.0.0.1', k));
delete process.env.ORB_EMBEDDING_URL; process.env.ORB_EMBEDDING_MODEL = 'nvidia/nemotron-3.5-embed-8b:free';
Object.assign(process.env, { ORB_MEMORIA_DIR: T, OPENROUTER_API_KEY: 'finta', ORB_OPENROUTER_URL: `http://127.0.0.1:${srv.address().port}` });
const M = await import('../server/sharedMemory.ts');
test.after(() => { M.chiudiMemoria(); srv.close(); srv.closeAllConnections(); fs.rmSync(T, { recursive: true, force: true }); });
const FATTI = ['Prende il caffè amaro', 'Il sito si pubblica da solo', 'Il gatto si chiama Miele', 'Le lezioni sono il martedì', 'Il serpente va a otto caselle', 'Il budget è zero'];

test('memoria: trova per significato, senza parole in comune', async () => {
  for (const f of FATTI) await M.ricorda(f, 'Orb');
  assert.match(chieste[0].input[0], /^passage: /); assert.equal(chieste[0].chiave, 'Bearer finta');
  const r = await M.cercaRicordi('che bevanda vuole?'); assert.deepEqual(r.map((x) => x.contenuto), [FATTI[0]]);
  assert.match(chieste.at(-1).input[0], /^query: /);
  assert.equal((await M.cercaRicordi('come si chiama quel felino'))[0].contenuto, FATTI[2]);
  assert.deepEqual(await M.cercaRicordi('distanza della luna'), []);
});

test('memoria: chi è stato salvato a modello spento prende il vettore dopo, e intanto si trova per parole', async () => {
  acceso = false; await M.ricorda('Elio insegna scuola di sera', 'Orb');
  assert.match((await M.cercaRicordi('Elio cosa insegna'))[0].contenuto, /Elio/);
  await new Promise((k) => setTimeout(k, 100)); // il primo tentativo a vuoto: poi si aspetta prima di riprovare
  acceso = true; const n = chieste.length; assert.equal(await M.rifaiVettori(), 0); assert.equal(chieste.length, n);
  const ora = Date.now; Date.now = () => ora() + 6 * 60_000; try { assert.equal(await M.rifaiVettori(), 1); } finally { Date.now = ora; }
});

test('memoria: cambiato modello, i vettori vecchi si rifanno e non si confrontano', async () => {
  process.env.ORB_EMBEDDING_MODEL = 'altro/modello'; assert.equal(await M.rifaiVettori(), 7);
  assert.equal(chieste.at(-1).model, 'altro/modello'); assert.doesNotMatch(chieste.at(-1).input[0], /^passage/); assert.equal(await M.rifaiVettori(), 0);
});

test('memoria: nel contesto entra il ricordo vecchio che c\'entra, non solo gli ultimi', async () => {
  for (let i = 0; i < 20; i++) await M.ricorda(`Nota qualunque numero ${i}`, 'Orb');
  assert.doesNotMatch(await M.ricordiInBreve(), /amaro/);
  const t = await M.ricordiInBreve('che bevanda preparo?'); assert.match(t, /amaro/); assert.equal(t.split('\n').length, 15);
});
