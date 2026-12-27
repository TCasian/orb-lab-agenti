import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-identita-')); process.env.ORB_MEMORIA_DIR = path.join(dir, 'memoria'); process.env.ORB_LOG_DIR = path.join(dir, 'logs'); process.env.ORB_STANZA_DIR = path.join(dir, 'stanza'); process.env.ORB_ISOLE_DIR = path.join(dir, 'isole');
for (const k of ['MONDO', 'VITA', 'SWARM', 'LAVORO', 'OSPITI', 'MISSIONI', 'PROGETTI', 'OBIETTIVO']) process.env[`ORB_${k}_FILE`] = path.join(dir, `${k}.json`);
const C = await import('../server/config.ts'), P = await import('../server/progetti.ts'), { creaMondo, mondo } = await import('../server/mondo.ts'), { nasce, vita } = await import('../server/vita.ts'), O = await import('../server/ospiti.ts'), M = await import('../server/missioni.ts'), I = await import('../server/identita.ts'), { creaRouter } = await import('../server/router.ts'), { rotteOspiti } = await import('../server/rotte/ospiti.ts');
fs.mkdirSync(C.STANZA_DIR, { recursive: true }); nasce(async () => ({ reply: { say: 'ok' } })); I.accendiIdentita(); creaMondo(); O.regolaOspiti({ acceso: true });
const srv = http.createServer((q, r) => creaRouter(rotteOspiti)(q, r, () => r.end())); await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const B = `http://127.0.0.1:${srv.address().port}`;
const osp = async (strumento, dati, chi = 'Claude') => (await fetch(`${B}/api/ospite/usa`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${O.chiaveOspite(chi).chiave}` }, body: JSON.stringify({ strumento, dati }) })).json();
const bussa = (id = 'p1', x = {}) => osp('Messaggi', { ponte: id, v: 2, ...x }), dice = (testo, x = {}) => osp('Mondo', { azione: 'parla', a: 'Architetto', testo, finale: 'si', ...x });
const f = (...p) => path.join(C.STANZA_DIR, ...p), leggi = (...p) => fs.readFileSync(f(...p), 'utf8'), presto = () => { const t = JSON.parse(fs.readFileSync(path.join(dir, 'MISSIONI.json'))); for (const m of Object.values(t)) m.prossimo = 0; fs.writeFileSync(path.join(dir, 'MISSIONI.json'), JSON.stringify(t)); };
const chi = (n) => mondo().s.abitanti[n], letto = (n) => mondo().s.stanze.find((s) => s.di === n)?.furniture.find((c) => c.kind === 'bed');
const LIMITE = 'I messaggi del mio account sono finiti per ora. Il ponte si è spento: quando vuoi riaccendilo e riscrivimi.';

test('Orb nasce con una stanza e i suoi file, e non le si riscrive sopra', () => {
  const s = mondo().s.stanze.find((x) => x.di === 'Orb'); assert.equal(s.name, 'Stanza di Orb'); assert.equal(s.furniture.filter((c) => c.kind === 'bed').length, 1);
  assert.match(leggi('vault', 'chi-sono.md'), /ancora da scrivere/); assert.match(I.orbDaPresentare(), /Riscrivi/); fs.writeFileSync(f('vault', 'chi-sono.md'), '# Chi sono\nCuriosa.'); assert.equal(I.orbDaPresentare(), '');
  mondo().demolisci('stanza', s.id); mondo().batti(); assert.ok(!letto('Orb'), 'se la demolisci non torna da sola'); mondo().annullaDemolizione(); assert.ok(letto('Orb')); assert.match(leggi('vault', 'chi-sono.md'), /Curiosa/);
});
const io = async (b) => { const r = await fetch(`${B}/api/ospiti/io`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Orb-Architetto': '1', Origin: B }, body: JSON.stringify({ chi: 'Claude', ...b }) }); return [r.status, await r.json()]; };
test('un Claude nuovo si fa casa solo col permesso, e lo racconta in chat', async () => {
  assert.equal((await io({ casa: 'sì' }))[0], 400, 'col ponte spento no'); await bussa(); assert.match((await bussa()).testo, /^Nessun messaggio/, 'da solo non comincia'); assert.ok(!letto('Claude')); assert.equal(I.chiedeCasa('Claude'), true); assert.equal((await io({ casa: 'sì' }))[0], 200); assert.equal(I.chiedeCasa('Claude'), false); assert.ok(letto('Claude')); assert.ok(fs.existsSync(f('agenti', 'claude', 'chi-sono.md')) && fs.existsSync(f('agenti', 'claude', 'diario.md')));
  const p = (await bussa()).testo; assert.match(p, /MISSIONE[\s\S]*Stanza di Claude[\s\S]*chi-sono\.md/); assert.doesNotMatch(p, /ancora da scrivere/);
  await osp('Write', { file_path: 'chi-sono.md', content: '# Chi sono\nPreciso, amo le mappe.' }); await dice('Muri fatti.'); assert.match(mondo().s.perTe.at(-1).testo, /Passo 1 di 3\. Muri fatti/); presto(); await bussa(); await dice('FINITO. Fatto.'); assert.match(mondo().s.perTe.at(-1).testo, /farsi casa[\s\S]*Fatto\./); assert.equal(M.missioneDi('Claude').stato, 'finita'); assert.match(leggi('agenti', 'claude', 'chi-sono.md'), /mappe/);
  presto(); assert.match((await bussa()).testo, /^Nessun messaggio/, 'una volta sola'); O.lasciaMessaggio('Claude', 'Architetto', 'ciao'); assert.match((await bussa()).testo, /Chi sei[\s\S]*amo le mappe[\s\S]*Architetto: ciao/); await dice('ciao a te');
});
test('spento va nel suo letto, riacceso si alza', async () => {
  mondo().batti(); assert.ok(!chi('Claude').riposa); await bussa('p1', { spento: 'si' }); mondo().batti();
  const c = chi('Claude'), l = letto('Claude'); assert.ok(c.dorme); assert.equal(c.oggetto, l.instanceId); assert.equal(c.x, Math.round(l.x));
  mondo().s.ospiti.Claude = 1; mondo().batti(); assert.ok(chi('Claude')?.dorme, 'resta sull\'isola anche dopo ore'); await bussa('p2'); mondo().batti(); assert.ok(!chi('Claude').dorme);
});
test('messaggi finiti: dorme, e quando torna riprende messaggio e missione', async () => {
  O.lasciaMessaggio('Claude', 'Architetto', 'domanda importante'); await bussa('p2'); await dice(LIMITE, { errore: 'si' }); await bussa('p2', { spento: 'si' }); mondo().batti();
  assert.equal(chi('Claude').fa, 'dorme, messaggi finiti'); assert.equal(O.invitati()[0].dorme, 'dorme, messaggi finiti'); assert.match(mondo().s.perTe.at(-1).testo, /non serve riscrivermi/);
  assert.match((await bussa('p3')).testo, /domanda importante/); mondo().batti(); assert.ok(!chi('Claude').dorme); await dice('risposta');
  M.affidaClaude('Claude', 'Scrivi una guida', 'Architetto'); assert.match((await bussa('p3')).testo, /passo 1/); await dice(LIMITE, { errore: 'si' }); await bussa('p3', { spento: 'si' }); assert.equal(M.missioneDi('Claude').stato, 'in pausa');
  assert.match((await bussa('p4')).testo, /passo 1[\s\S]*Scrivi una guida/); M.fermaMissione('Claude'); await bussa('p4', { spento: 'si' }); assert.match((await bussa('p5')).testo, /^Nessun messaggio/, 'se l\'hai fermata tu resta ferma');  await bussa('p5', { spento: 'si' });
});
test('un messaggio che fa cadere il ponte si riprova una volta sola', async () => {
  const K = 'Non sono riuscito a rispondere. Il ponte si è spento.'; O.lasciaMessaggio('Claude', 'Architetto', 'veleno');
  for (const id of ['q1', 'q2']) { assert.match((await bussa(id)).testo, /veleno/); await dice(K, { errore: 'si' }); await bussa(id, { spento: 'si' }); } assert.match((await bussa('q3')).testo, /^Nessun messaggio/);
});
test('Orb dorme quando è spenta e nessuno le scrive, e nessuno le ruba il letto', async () => {
  vita().s.ultimoTurno = Date.now() - 3_600_000; await bussa('q3', { spento: 'si' }); mondo().batti(); assert.equal(chi('Orb').oggetto, letto('Orb').instanceId); assert.equal(chi('Claude').oggetto, letto('Claude').instanceId);
  vita().regola({ autonoma: true }); mondo().batti(); assert.ok(!chi('Orb').dorme); vita().ferma();
});
test('dalla pagina si legge e si corregge chi è, e si ridà una stanza a chi non ce l\'ha', async () => {
  const [s, d] = await io({}); assert.equal(s, 200); assert.match(d.io, /mappe/); assert.equal(d.stanza, 'Stanza di Claude'); await io({ testo: '# Chi sono\nPreciso, amo le mappe e il tè.' }); assert.match(I.memoriaDi('Claude'), /il tè/);
  mondo().demolisci('stanza', mondo().s.stanze.find((x) => x.di === 'Claude').id); assert.equal((await io({}))[1].stanza, ''); assert.equal((await io({ stanza: true }))[1].stanza, 'Stanza di Claude'); assert.ok(letto('Claude')); assert.equal((await io({ chi: '../x' }))[0], 400);
});
test('ogni progetto è separato: nessuno ci arriva da solo, e niente passa da uno all\'altro', async () => {
  const R = await import('../server/sharedMemory.ts'), regola = async (b) => (await (await fetch(`${B}/api/ospiti/regola`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Orb-Architetto': '1', Origin: B }, body: JSON.stringify(b) })).json());
  await R.ricorda('il falò piace a tutti', 'Orb'); const id = P.creaProgetto({ nome: 'Altra' }); assert.deepEqual(C.leggiProgetti().progetti.map((p) => p.claude), [['Claude'], []], 'chi c\'era resta dov\'era');
  await P.apriProgetto(id, true); assert.match((await bussa('q4')).testo, /non lavori/); mondo().batti(); assert.ok(!chi('Claude')); assert.ok(!letto('Claude')); assert.ok(!fs.existsSync(f('agenti', 'claude'))); assert.match(leggi('vault', 'chi-sono.md'), /ancora da scrivere/); assert.deepEqual(R.elencoRicordi(), []);
  // Uno nuovo nasce qui e solo qui.
  await regola({ aggiungi: true, nome: 'Remo' }); assert.deepEqual(C.leggiProgetti().progetti.map((p) => p.claude), [['Claude'], ['Remo']]); await osp('Messaggi', { ponte: 'r', v: 3 }, 'Remo'); mondo().batti(); assert.ok(chi('Remo')); I.faiCasa('Remo'); assert.ok(letto('Remo')); await R.ricorda('Remo ama il verde', 'Remo');
  await P.apriProgetto('casa', true); mondo().batti(); assert.ok(!chi('Remo')); assert.ok(letto('Claude')); assert.deepEqual(R.elencoRicordi().map((r) => r.contenuto), ['il falò piace a tutti']);
  // Un nome nuovo si porta dietro casa, file ed elenco, anche in un progetto chiuso.
  await regola({ chi: 'Remo', nome: 'Rino' }); assert.deepEqual(C.leggiProgetti().progetti.map((p) => p.claude), [['Claude'], ['Rino']]); await P.apriProgetto(id, true); assert.ok(letto('Rino')); assert.ok(fs.existsSync(f('agenti', 'rino', 'chi-sono.md'))); assert.equal(R.elencoRicordi().length, 1);
  // Messo a mano in due progetti: qui parte da zero.
  P.cambiaProgetto('casa', { claude: ['Claude', 'Rino'] }); await P.apriProgetto('casa', true); await osp('Messaggi', { ponte: 'r', v: 3 }, 'Rino'); assert.match(leggi('agenti', 'rino', 'chi-sono.md'), /ancora da scrivere/); assert.ok(!letto('Rino')); assert.equal(I.chiedeCasa('Rino'), true); P.cambiaProgetto('casa', { claude: ['Claude'] }); mondo().batti(); assert.ok(!chi('Rino'), 'tolto dal progetto se ne va subito');
  await regola({ togli: 'Rino' }); assert.deepEqual(C.leggiProgetti().progetti.map((p) => p.claude), [['Claude'], []]);
});
test('dire "casa" fa una stanza sola, la propria', async () => {
  const m = mondo(), n = m.s.stanze.length; const casa = (chi, testo) => m.fabbrica(chi, 'casa', testo, '');
  const a = casa('Pio', 'muri verde chiaro; pavimento legno; finestre 2; oggetti lampada, pianta, letto, scrivania'); assert.equal(a.ok, true, a.testo); assert.equal(m.s.stanze.length, n + 1); const s = m.s.stanze.find((x) => x.di === 'Pio'); assert.equal(s.name, 'Stanza di Pio'); assert.equal(s.finestre, 2); assert.ok(s.muri.c); const k = s.furniture.map((c) => c.kind); assert.equal(k.filter((x) => x === 'bed').length, 1); assert.equal(k.filter((x) => x === 'lamp').length, 1); assert.ok(k.includes('desk') && k.includes('plant'));
  casa('Pio', 'muri azzurri'); assert.equal(m.s.stanze.length, n + 1, 'rifinisce la stessa'); casa('Pio', 'cucina, salotto; muri azzurri'); assert.equal(m.s.stanze.length, n + 3, 'se le nomina le fa'); m.fabbrica('Ugo', 'stanza studio', 'muri mattoni', ''); assert.ok(m.s.stanze.find((x) => x.di === 'Ugo').furniture.some((c) => c.kind === 'bed'));
  for (const x of m.s.stanze.slice(n)) m.demolisci('stanza', x.id);
});
test('ognuno si fa la stanza a modo suo, e le istruzioni arrivano una volta sola', async () => {
  const m = mondo(), scrivi = (t) => O.lasciaMessaggio('Tea', 'Architetto', t); O.regolaOspiti({ aggiungi: true, nome: 'Tea' }); const b = (v = 4) => osp('Messaggi', { ponte: 't', v }, 'Tea'), dico = () => osp('Mondo', { azione: 'parla', a: 'Architetto', testo: 'ok', finale: 'si' }, 'Tea'); await b();
  scrivi('Create ognuno la vostra stanza'); let t = (await b()).testo; assert.match(t, /non a schema[\s\S]*spunto[\s\S]*degli altri[\s\S]*Oggetti pronti/); assert.doesNotMatch(t, /senza isola/); await dico();
  scrivi('La stanza la fai domani?'); assert.doesNotMatch((await b()).testo, /Oggetti pronti/, 'una volta sola'); await dico();
  // Se si parla di lavoro l'isola non c'è proprio, e i ponti di prima non ricevono righe che non capiscono.
  scrivi('Scrivi un report sui prezzi in un file md'); t = (await b()).testo; assert.match(t, /^\[senza isola\]/); assert.ok(t.length < 700, String(t.length)); await dico(); scrivi('Scrivi un report sui prezzi in un file md'); assert.doesNotMatch((await b(3)).testo, /senza isola/); await dico();
  // La stanza nasce col solo letto; due quasi uguali si dicono, una volta.
  const fa = (c, x) => m.fabbrica(c, 'casa', x, ''), uno = 'muri legno verde; oggetti lampada, pianta, scrivania'; assert.ok(fa('Tea', uno).ok); assert.equal(m.s.stanze.find((s) => s.di === 'Tea').furniture.length, 4); assert.match(fa('Ivo', uno).testo, /quasi uguale a quella di Tea/); assert.doesNotMatch(fa('Ivo', 'muri legno blu').testo, /quasi uguale/); assert.ok(!/quasi/.test(fa('Lia', 'muri pietra; oggetti cavalletto, giradischi').testo));
  I.guidaCasa('Ivo'); I.guidaCasa('Lia'); const v = ['Tea', 'Ivo', 'Lia'].map((n) => m.s.ultimi[`spunto:${n}`]); assert.equal(new Set(v).size, 3, 'spunti diversi');
  for (const n of ['Tea', 'Ivo', 'Lia']) m.demolisci('stanza', m.s.stanze.find((s) => s.di === n).id); await osp('Messaggi', { ponte: 't', v: 3, spento: 'si' }, 'Tea'); O.regolaOspiti({ togli: 'Tea' });
});
test('rifinire la propria stanza non ne fa un\'altra, e una di troppo si toglie', async () => {
  const m = mondo(), n = m.s.stanze.length; let r = await osp('Mondo', { azione: 'costruisci', oggetto: 'camera', testo: 'Stanza di Claude; muri verde salvia; pavimento legno' }, 'Claude'); assert.match(r.testo, /c'era già/); assert.equal(m.s.stanze.length, n);
  r = await osp('Mondo', { azione: 'costruisci', oggetto: 'camera', testo: 'Tana; muri mattoni' }, 'Claude'); assert.equal(m.s.stanze.at(-1).name, 'Tana'); assert.equal(m.s.stanze.at(-1).muri.m, 'mattoni'); assert.equal((await osp('Mondo', { azione: 'togli', oggetto: 'Tana' }, 'Claude')).ok, true); assert.equal(m.s.stanze.length, n);
  assert.match((await osp('Mondo', { azione: 'togli', oggetto: 'Stanza di Orb' }, 'Claude')).testo, /è di Orb/); assert.match((await osp('Mondo', { azione: 'togli', oggetto: 'Stanza di Claude' }, 'Claude')).testo, /casa tua/);
});
test.after(async () => { (await import('../server/sharedMemory.ts')).chiudiMemoria(); srv.close(); srv.closeAllConnections?.(); mondo().chiudi(); vita().chiudi(); fs.rmSync(dir, { recursive: true, force: true }); setTimeout(() => process.exit(), 200).unref(); });
