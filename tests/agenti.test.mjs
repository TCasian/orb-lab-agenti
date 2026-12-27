process.env.ORB_AGENTE_PAUSA_MIN_MS = '30';
process.env.ORB_SWARM_FILE = `${process.env.TMPDIR || process.env.TEMP || '/tmp'}/orb-swarm-${process.pid}.json`.replace(/\\/g, '/');
process.env.ORB_LAVORO_FILE = process.env.ORB_SWARM_FILE.replace('orb-swarm', 'orb-lavoro');
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { creaAgente, affida, spegni, elimina, elencoAgenti, fermaTutti, __setEsecutore } from '../server/agenti.ts';
import { listAgents, removeAgent } from '../agentSwarm.ts';
import { prendiEsiti } from '../server/approvazioni.ts';

const dormi = (ms) => new Promise((k) => setTimeout(k, ms));
const stanza = `prova-${Date.now()}`;
const pulisci = () => { fermaTutti(); for (const a of listAgents(stanza)) removeAgent(a.id); };

test('un agente porta avanti la missione da solo fino a FINITO', { timeout: 20_000 }, async (t) => {
  t.after(pulisci);
  let n = 0;
  __setEsecutore(async () => { n++; await dormi(10); return { say: n >= 3 ? 'FINITO: ho consegnato il report' : `passo ${n} fatto`, wake: 0.05, file: n === 1 ? ['agenti/x/nota.md'] : [] }; });
  t.after(() => __setEsecutore(null));
  assert.match(creaAgente({ nome: 'Vera', ruolo: 'ricercatrice', carattere: 'pignola e scettica', cervello: 'veloce' }, stanza), /Creato Vera/);
  assert.match(await affida('Vera', 'trova chi gestisce example.com', {}), /porta avanti da solo/);
  const t0 = Date.now();
  while (listAgents(stanza)[0]?.working && Date.now() - t0 < 10_000) await dormi(50);
  assert.ok(n >= 3, `cicli: ${n}`);
  const vera = listAgents(stanza)[0];
  assert.equal(vera.working, false);
  assert.equal(vera.active, true);          // finita la missione resta acceso: lo spegne Orb
  assert.match(vera.stato, /compiuta/);
  const esiti = prendiEsiti().join('\n');
  assert.match(esiti, /ha cominciato/);     // avviso di partenza
  assert.match(esiti, /FINITO/);            // avviso di fine
  assert.match(elencoAgenti(), /Vera/);
  assert.match(spegni('Vera'), /in pausa/);
  assert.equal(listAgents(stanza)[0].active, true);     // in pausa resta nella stanza
  assert.match(elimina('Vera'), /eliminato/);
  assert.equal(listAgents(stanza).length, 0);           // elimina la toglie del tutto
});

test('spegnere ferma davvero il ciclo', { timeout: 20_000 }, async (t) => {
  t.after(pulisci);
  let n = 0;
  __setEsecutore(async () => { n++; await dormi(10); return { say: `passo ${n}`, wake: 0.05, file: [] }; });
  t.after(() => __setEsecutore(null));
  creaAgente({ nome: 'Infinito', ruolo: 'tester', carattere: 'instancabile', cervello: 'veloce' }, stanza);
  await affida('Infinito', 'conta all infinito', {});
  await dormi(400);
  spegni('Infinito');
  const dopo = n;
  await dormi(600);
  assert.ok(n <= dopo + 1, `dopo lo spegni i cicli devono fermarsi: ${dopo} -> ${n}`);
});

test('non si possono affidare missioni a più di due agenti insieme', { timeout: 20_000 }, async (t) => {
  t.after(pulisci);
  __setEsecutore(async () => { await dormi(5_000); return { say: 'lavoro', wake: 0.05, file: [] }; });
  t.after(() => __setEsecutore(null));
  for (const nome of ['A', 'B', 'C']) creaAgente({ nome, ruolo: 'r', carattere: 'c', cervello: 'veloce' }, stanza);
  assert.match(await affida('A', 'm', {}), /porta avanti/);
  assert.match(await affida('B', 'm', {}), /porta avanti/);
  assert.match(await affida('C', 'm', {}), /NON AFFIDATO/);
});

test('un agente finito nella stanza "default" ricompare in quella vera, e i passi con agenti hanno la prova', async (t) => {
  t.after(pulisci);
  const { adottaOrfani } = await import('../agentSwarm.ts');
  const L = await import('../server/lavoro.ts');
  creaAgente({ nome: 'Orfano', ruolo: 'r', carattere: 'c', cervello: 'veloce' }, 'default');
  assert.equal(listAgents(stanza).length, 0);
  adottaOrfani(stanza);
  assert.equal(listAgents(stanza)[0].name, 'Orfano');
  const { makeOrbTools } = await import('../server/mastra/tools.ts');
  const st = makeOrbTools({}, [], undefined, { chi: 'Z', stanzaId: stanza });
  L.inizia('Z', 'Revisione', [{ testo: 'Leggere i file esistenti', tipo: 'ricerca' }, { testo: "Creare l'agente pignolo", tipo: 'codice' }]);
  t.after(() => L.togliLavoro('Z'));
  assert.match(L.chiudiPasso('Z', 'x'), /NON ANCORA/);
  fs.mkdirSync('stanza/_ag', { recursive: true }); fs.writeFileSync('stanza/_ag/x.txt', 'x'); t.after(() => fs.rmSync('stanza/_ag', { recursive: true, force: true }));
  assert.equal((await st.Read.execute({ file_path: '_ag/x.txt' }, {})).ok, true);
  assert.match(L.chiudiPasso('Z', 'x'), /Prossimo passo/);
  await st.Agenti.execute({ azione: 'crea', nome: 'Pigno', carattere: 'pignolo' }, {});
  assert.match(L.chiudiPasso('Z', 'x'), /LAVORO FINITO/);
  assert.equal(listAgents(stanza).length, 2);
});
