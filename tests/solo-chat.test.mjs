import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-solo-'));
for (const n of ['PROGETTI', 'MONDO', 'VITA', 'SWARM', 'OBIETTIVO', 'OSPITI', 'LAVORO', 'MISSIONI']) process.env[`ORB_${n}_FILE`] = path.join(T, `${n.toLowerCase()}.json`);
Object.assign(process.env, { ORB_ISOLE_DIR: path.join(T, 'isole'), ORB_STANZA_DIR: path.join(T, 'stanza'), ORB_MEMORIA_DIR: path.join(T, 'memoria'), ORB_LOG_DIR: path.join(T, 'logs'), ORB_EMBEDDING_URL: 'http://127.0.0.1:1' });
const C = await import('../server/config.ts'), P = await import('../server/progetti.ts'), { creaMondo, mondo } = await import('../server/mondo.ts'), { quantoMondo } = await import('../server/orb/quantoMondo.ts'), { makeOrbTools } = await import('../server/mastra/tools.ts'), { contestoTurno } = await import('../server/mastra/contesto.ts');
fs.mkdirSync(C.STANZA_DIR, { recursive: true }); creaMondo({ batti: false });
test.after(async () => { mondo().chiudi(); (await import('../server/sharedMemory.ts')).chiudiMemoria(); fs.rmSync(T, { recursive: true, force: true }); });

test('solo chat: si sceglie quando nasce il progetto, e si cambia idea', () => {
  const id = P.creaProgetto({ nome: 'Tesina', soloChat: true }), altro = P.creaProgetto({ nome: 'Gioco' }), di = (x) => P.elencoProgetti().progetti.find((p) => p.id === x);
  assert.equal(di(id).soloChat, true); assert.equal(di(altro).soloChat, undefined);
  P.cambiaProgetto(id, { soloChat: false }); assert.equal(di(id).soloChat, false); P.cambiaProgetto(id, { nome: 'Tesi' }); assert.equal(di(id).soloChat, false);
});

test('solo chat: l\'isola non entra nel contesto, non si costruisce, ma ci si scrive ancora', async () => {
  const usa = (x) => makeOrbTools({}, []).Mondo.execute({ dove: '', oggetto: '', uso: '', testo: '', a: '', ...x });
  assert.equal(C.soloChat(), false); assert.equal(quantoMondo('costruisci una casa sull\'isola'), 'poco'); assert.equal((await usa({ azione: 'guarda' })).ok, true); assert.doesNotMatch(contestoTurno({}, ''), /Solo chat/);
  P.cambiaProgetto('casa', { soloChat: true }); const prima = mondo().s.stanze.length;
  assert.equal(quantoMondo('costruisci una casa sull\'isola'), 'no'); assert.equal(quantoMondo('ciao, come va?'), 'no'); assert.equal(quantoMondo('chiedi a Leo il file', true, false, ['Leo']), 'poco');
  for (const x of [{ azione: 'guarda' }, { azione: 'stanza', oggetto: 'studio' }, { azione: 'costruisci', oggetto: 'lampada' }]) assert.match((await usa(x)).risultato, /solo chat/);
  assert.equal(mondo().s.stanze.length, prima); assert.doesNotMatch((await usa({ azione: 'parla', a: 'Architetto', testo: 'Ho finito' })).risultato, /solo chat/);
  assert.match(contestoTurno({}, ''), /\[Solo chat\]/); assert.match(mondo().inBreve('Orb'), /solo la chat/);
  const meteo = mondo().s.meteoFino; mondo().batti(Date.now() + 9e9); assert.equal(mondo().s.meteoFino, meteo);
  P.cambiaProgetto('casa', { soloChat: false }); assert.equal((await usa({ azione: 'guarda' })).ok, true);
});
