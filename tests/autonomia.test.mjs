import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-auto-'));
for (const n of ['PROGETTI', 'MONDO', 'VITA', 'SWARM', 'OBIETTIVO', 'OSPITI', 'LAVORO', 'MISSIONI', 'AUTONOMIA']) process.env[`ORB_${n}_FILE`] = path.join(T, `${n.toLowerCase()}.json`);
Object.assign(process.env, { ORB_ISOLE_DIR: path.join(T, 'isole'), ORB_STANZA_DIR: path.join(T, 'stanza'), ORB_MEMORIA_DIR: path.join(T, 'memoria'), ORB_LOG_DIR: path.join(T, 'logs') });
const C = await import('../server/config.ts'), { creaMondo, mondo } = await import('../server/mondo.ts'), O = await import('../server/ospiti.ts'), V = await import('../server/autonomia.ts'), A = await import('../server/agenti.ts'), S = await import('../agentSwarm.ts'), Mi = await import('../server/missioni.ts'), { creaRouter } = await import('../server/router.ts'), { rotteOspiti } = await import('../server/rotte/ospiti.ts');
fs.mkdirSync(C.STANZA_DIR, { recursive: true }); creaMondo({ batti: false }); O.regolaOspiti({ acceso: true }); for (const nome of ['Uno', 'Due']) O.regolaOspiti({ aggiungi: true, nome });
const srv = http.createServer((q, r) => creaRouter(rotteOspiti)(q, r, () => r.end())); await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const B = `http://127.0.0.1:${srv.address().port}`;
const usa = async (chi, strumento, dati) => (await fetch(`${B}/api/ospite/usa`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${O.chiaveOspite(chi).chiave}` }, body: JSON.stringify({ strumento, dati }) })).json(), bussa = (chi) => usa(chi, 'Messaggi', { ponte: `p-${chi}`, v: 4 }), dice = (chi, testo, x = {}) => usa(chi, 'Mondo', { azione: 'parla', a: 'Architetto', testo, finale: 'si', ...x });
const F = process.env.ORB_AUTONOMIA_FILE, metti = (chi, x) => { const d = JSON.parse(fs.readFileSync(F)); Object.assign(d[chi], x); fs.writeFileSync(F, JSON.stringify(d)); }, presto = (chi) => metti(chi, { prossimo: 0 }), niente = async (chi) => assert.match((await bussa(chi)).testo, /^Nessun messaggio/);
test.after(async () => { srv.close(); srv.closeAllConnections(); mondo().chiudi(); (await import('../server/sharedMemory.ts')).chiudiMemoria?.(); fs.rmSync(T, { recursive: true, force: true, maxRetries: 3 }); });

test('autonomia: spenta nessuno si muove da solo; accesa si sveglia quando è ora, e una volta sola', async () => {
  await niente('Uno'); V.regolaAutonomia({ nome: 'Uno', acceso: true }); await niente('Uno'); presto('Uno'); const p = await bussa('Uno'); assert.match(p.testo, /Tempo libero/); assert.match(p.testo, /Fai UNA cosa sola/); await niente('Due');
  assert.equal(V.eDaSolo('Uno'), true); assert.match((await usa('Uno', 'Esegui', { code: 'print(1)' })).testo, /tempo libero/); assert.match((await usa('Uno', 'WebSearch', { query: 'x' })).testo, /tempo libero/);
  const prima = mondo().s.perTe.length; await dice('Uno', 'Ho annaffiato i fiori.'); assert.equal(mondo().s.perTe.length, prima, 'non ti riempie la chat'); assert.match(mondo().s.cronaca.at(-1).testo, /annaffiato/); assert.equal(V.eDaSolo('Uno'), false); assert.equal(V.autonomie().Uno.oggi, 1); await niente('Uno');
});
test('autonomia: ricorda le ultime cose, a te scrive solo se vale la pena, e se si annoia rallenta', async () => {
  presto('Uno'); assert.match((await bussa('Uno')).testo, /Le ultime volte hai fatto:\n- Ho annaffiato/); await dice('Uno', '@Architetto: ho trovato una bottiglia'); assert.deepEqual([mondo().s.perTe.at(-1).chat, mondo().s.perTe.at(-1).testo], ['con:Uno', 'ho trovato una bottiglia']);
  const pausa = () => JSON.parse(fs.readFileSync(F)).Uno.prossimo - Date.now(); for (let i = 0; i < 3; i++) { presto('Uno'); await bussa('Uno'); await dice('Uno', 'NIENTE'); } assert.ok(pausa() > 90 * 60_000); assert.doesNotMatch(mondo().s.cronaca.at(-1).testo, /NIENTE/);
});
test('autonomia: il tetto del giorno, i tuoi messaggi e i compiti vengono prima', async () => {
  metti('Uno', { fatti: 12, prossimo: 0 }); await niente('Uno'); metti('Uno', { giorno: '2020-01-01', vuoti: 0 }); assert.match((await bussa('Uno')).testo, /Tempo libero/); await dice('Uno', 'Fatto un giro.'); assert.equal(V.autonomie().Uno.oggi, 1);
  presto('Uno'); O.lasciaMessaggio('Uno', 'Architetto', 'vieni qui'); assert.match((await bussa('Uno')).testo, /vieni qui/); await dice('Uno', 'eccomi'); Mi.affidaClaude('Uno', 'leggi il file', 'Architetto', 2); assert.match((await bussa('Uno')).testo, /MISSIONE/); assert.equal(V.eDaSolo('Uno'), false); Mi.fermaMissione('Uno');
});
test('autonomia: per tutti, uno dopo l\'altro, e lo stop li spegne', async () => {
  S.spawnAgent({ name: 'Tre', role: 'giardiniere', brain: 'cloud', personality: 'calmo', roomId: 'isola' }); V.regolaAutonomia({ nome: 'Uno', acceso: false }); V.regolaAutonomia({ acceso: true }); const a = V.autonomie(); assert.deepEqual(Object.values(a).map((x) => x.acceso), [true, true, true, true].slice(0, Object.keys(a).length)); assert.ok(a.Due.prossimo !== a.Tre.prossimo);
  const visti = []; A.__setEsecutore(async (x, p, caps) => { visti.push([x.name, p, caps]); return { say: 'Ho piantato un albero.', wake: 0, file: [] }; }); await V.giroAutonomia(); assert.equal(visti.length, 0, 'non è ancora ora'); presto('Tre'); await V.giroAutonomia(); A.__setEsecutore(null);
  assert.equal(visti.length, 1); assert.match(visti[0][1], /Tempo libero/); assert.deepEqual([visti[0][2].python, visti[0][2].web, visti[0][2].navigatore, visti[0][2].agenti], [false, false, false, false]); assert.match(mondo().s.cronaca.at(-1).testo, /albero/);
  V.regolaAutonomia({ nome: 'Due', ogni: 7, alGiorno: 9999 }); assert.deepEqual([V.autonomie().Due.ogni, V.autonomie().Due.alGiorno], [30, 12]); assert.throws(() => V.regolaAutonomia({ nome: 'Nessuno', acceso: true })); V.spegniAutonomia(); assert.ok(Object.values(V.autonomie()).every((x) => !x.acceso));
});
