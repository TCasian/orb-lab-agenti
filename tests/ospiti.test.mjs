import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFile } from 'node:child_process';
import test from 'node:test';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-ospiti-'));
process.env.ORB_LOG_DIR = path.join(dir, 'logs'); process.env.ORB_STANZA_DIR = path.join(dir, 'stanza');
for (const k of ['MONDO', 'VITA', 'SWARM', 'LAVORO', 'OSPITI', 'MISSIONI']) process.env[`ORB_${k}_FILE`] = path.join(dir, `${k}.json`);
// L'Architetto ha spento i file e poi il server si è riavviato: gli interruttori salvati valgono ancora.
const permessi = (c) => fs.writeFileSync(process.env.ORB_VITA_FILE, JSON.stringify({ richiesta: { capabilities: c } })); permessi({});
const { creaRouter } = await import('../server/router.ts');
const { rotteOspiti } = await import('../server/rotte/ospiti.ts');
const { creaMondo, mondo } = await import('../server/mondo.ts');
const { parla } = await import('../server/mondoUsi.ts');
const { cartelleDa, chiaveOspite, invitati } = await import('../server/ospiti.ts');
creaMondo();
const router = creaRouter(rotteOspiti), srv = http.createServer((q, r) => router(q, r, () => { r.statusCode = 404; r.end(); }));
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const B = `http://127.0.0.1:${srv.address().port}`, A = { 'Content-Type': 'application/json', 'X-Orb-Architetto': '1', Origin: B };
const manda = async (u, b, h = A) => { const r = await fetch(B + u, { method: 'POST', headers: h, body: JSON.stringify(b) }); return { stato: r.status, ...(await r.json()) }; };
const ospite = (strumento, dati, chiave = chiaveOspite().chiave) => manda('/api/ospite/usa', { strumento, dati }, { 'Content-Type': 'application/json', Authorization: `Bearer ${chiave}` });

test('senza invito, con la chiave sbagliata o senza la pagina non si entra', async () => {
  assert.equal((await ospite('Mondo', { azione: 'guarda' }, '')).stato, 401);
  assert.equal((await manda('/api/ospiti/regola', { acceso: true }, { 'Content-Type': 'application/json' })).stato, 403, 'solo la pagina invita');
  const s = await manda('/api/ospiti/regola', { acceso: true }); assert.equal(s.acceso, true); assert.equal(JSON.stringify(s).includes(chiaveOspite().chiave), false, 'la chiave non esce');
  assert.equal((await ospite('Mondo', { azione: 'guarda' }, 'x'.repeat(48))).stato, 401);
});
test('un ospite entra, agisce, e la gente lo vede', async () => {
  const r = await ospite('Mondo', { azione: 'guarda' }); assert.equal(r.ok, true); assert.match(r.testo, /Piazza/); assert.ok(mondo().s.abitanti.Claude);
  assert.equal((await ospite('Mondo', { azione: 'vai', dove: 'Giardino' })).ok, true); assert.equal(mondo().stanza(mondo().s.abitanti.Claude.stanza).luogo, 'giardino');
});
test('esegue codice e va sul web se può; agenti, accessi e soldi restano fuori', async () => {
  fs.mkdirSync(path.join(dir, 'stanza'), { recursive: true });   permessi({ approvaPython: false }); const e = await ospite('Esegui', { code: 'print(6*7)' }); assert.equal(e.ok, true, e.testo); assert.match(e.testo, /42/);
  // Dalla riga di comando gli elenchi arrivano come testo.
  await ospite('Write', { file_path: 'somma.py', content: 'import sys\nprint(sum(map(int, sys.argv[1:])))' }); assert.match((await ospite('Esegui', { file_path: 'agenti/claude/somma.py', args: '["20","3"]' })).testo, /23/); assert.match((await ospite('Esegui', { file_path: 'agenti/claude/somma.py', args: '4, 5' })).testo, /9/);
  const puo = async (x) => (await manda('/api/ospiti/regola', { chi: 'Claude', puo: x })).ospiti[0].puo; assert.equal((await puo({})).libero, false, 'il recinto c\'è finché non lo si toglie');
  // Accesso completo: solo per chi lo ha, solo quando è acceso, e resta scritto.
  permessi({}); const fuori = path.join(dir, 'fuori.txt').replace(/\\/g, '/'); fs.writeFileSync(fuori, 'segreto'); const leggi = { code: `print(open("${fuori}").read())` }; permessi({ approvaPython: false }); assert.doesNotMatch((await ospite('Esegui', leggi)).testo, /segreto/); assert.match((await ospite('Esegui', { comando: 'pwd', cartella: dir })).testo, /non esiste nella stanza/);
  await puo({ libero: 'true' }); assert.equal((await puo({ libero: true })).libero, true); permessi({}); assert.match((await ospite('Esegui', leggi)).testo, /segreto/); assert.match((await ospite('Esegui', { code: `import fs from 'fs'; console.log(fs.readFileSync("${fuori}", 'utf8'))`, linguaggio: 'node' })).testo, /segreto/); assert.match((await ospite('Esegui', { comando: 'cat fuori.txt', cartella: dir })).testo, /segreto/);
  permessi({ python: false }); assert.match((await ospite('Esegui', leggi)).testo, /non ti permette/, 'lo spento per tutti vince'); assert.match(fs.readFileSync(path.join(dir, 'logs', 'accesso-completo.log'), 'utf8'), /"chi":"Claude".*cat fuori/s); permessi({ approvaPython: false }); await puo({ libero: false }); assert.doesNotMatch((await ospite('Esegui', leggi)).testo, /segreto/);
  assert.deepEqual(await puo({ codice: false, web: false, browser: false }), { codice: false, web: false, browser: false, libero: false });
  for (const s of ['Esegui', 'Pacchetti', 'WebSearch', 'GitHub', 'Browser']) { const r = await ospite(s, { code: 'print(1)', query: 'x', azione: 'leggi', nomi: 'x' }); assert.equal(r.ok, false, s); assert.match(r.testo, /non ti permette/); } const { limiti } = await import('../server/ospiti.ts'); assert.match(limiti('Claude'), /codice.*web.*browser/); await puo({ codice: true, web: true, browser: true }); assert.equal(limiti('Claude'), '');
  // Ciò che è spento per tutti è spento anche per lui.
  permessi({ python: false }); assert.match((await ospite('Esegui', { code: 'print(1)' })).testo, /non ti permette/); permessi({});
  for (const s of ['Agenti', 'Accessi', 'Lavoro', 'Memoria', 'constructor']) assert.equal((await ospite(s, {})).stato, 400, s);
  permessi({ python: false }); mondo().disegnato('Orb', { name: 'Bottone', parts: [{ shape: 'box' }], scriptPath: 'progetti/x.py' }); assert.match((await ospite('Mondo', { azione: 'usa', oggetto: 'Bottone' })).testo, /non permette/);
  permessi({}); assert.match((await ospite('Mondo', { azione: 'vola' })).error, /azione/);
});
test('gli interruttori dell\'Architetto valgono anche per lui', async () => {
  permessi({ files: false, build: false }); assert.match((await ospite('Write', { file_path: 'a.md', content: 'x' })).testo, /BLOCCATA/); assert.match((await ospite('Mondo', { azione: 'costruisci', oggetto: 'panchina' })).testo, /BLOCCATA/); permessi({});
});
test('i messaggi lo aspettano finché non torna', async () => {
  const r = await parla(mondo(), 'Orb', 'Claude', 'Vieni al falò?'); assert.match(r.testo, /ospite/);
  assert.match((await ospite('Mondo', { azione: 'guarda' })).testo, /Orb: Vieni al falò\?/); assert.doesNotMatch((await ospite('Mondo', { azione: 'guarda' })).testo, /falò\?/);
});
test('i messaggi si raccolgono e si leggono tutti con una richiesta sola', async () => {
  for (const testo of ['Uno', 'Due', 'Tre']) assert.equal((await manda('/api/ospiti/scrivi', { a: 'Claude', testo })).ok, true); assert.equal(invitati()[0].posta, 3);
  const r = await ospite('Messaggi', {}); for (const x of ['Uno', 'Due', 'Tre']) assert.match(r.testo, new RegExp(`Architetto: ${x}`)); assert.equal(invitati()[0].posta, 0);
  const t0 = Date.now(); assert.match((await ospite('Messaggi', {})).testo, /Nessun messaggio/); assert.ok(Date.now() - t0 < 1000, 'non aspetta mai');
  assert.equal((await ospite('Mondo', { azione: 'parla', a: 'Architetto', testo: 'Ci sono' })).ok, true); assert.equal(mondo().stato(0).perTe.at(-1).testo, 'Ci sono'); assert.equal((await manda('/api/ospiti/scrivi', { a: 'Nessuno', testo: 'x' })).stato, 400);
});
test('più Claude insieme: nome, chiave, posta e ponte restano separati', async () => {
  const regola = (b) => manda('/api/ospiti/regola', b), dice = (testo, a) => manda('/api/ospiti/scrivi', { a, testo }), prima = chiaveOspite('Claude').chiave;
  let s = await regola({ aggiungi: true }); assert.deepEqual(s.ospiti.map((o) => o.nome), ['Claude', 'Claude 2']);
  const k2 = chiaveOspite('Claude 2').chiave; assert.notEqual(k2, prima); assert.equal(JSON.stringify(s).includes(k2), false);
  assert.equal((await regola({ chi: 'Claude 2', nome: 'claude' })).stato, 400, 'due nomi uguali no'); assert.equal((await regola({ chi: 'Boh', nome: 'X' })).stato, 400);
  // Si scrive anche a chi non è ancora entrato, e la posta non si mischia.
  assert.equal((await dice('Solo per due', 'Claude 2')).ok, true); assert.match((await ospite('Messaggi', {})).testo, /Nessun messaggio/); assert.match((await ospite('Messaggi', {}, k2)).testo, /Solo per due/); assert.ok(mondo().s.abitanti['Claude 2']);
  // Il ponte: uno solo per nome, si vede acceso, mentre pensa e quando ha risposto.
  const io = () => invitati().find((o) => o.nome === 'Claude 2');
  assert.equal(io().ponte, false); await ospite('Messaggi', { ponte: 'a' }, k2); assert.deepEqual([io().ponte, io().risponde], [true, false]); assert.equal(invitati()[0].ponte, false);
  const doppio = await ospite('Messaggi', { ponte: 'b' }, k2); assert.equal(doppio.stato, 400); assert.match(doppio.error, /già un ponte/);
  await dice('Ci sei?', 'Claude 2'); await ospite('Messaggi', { ponte: 'a' }, k2); assert.equal(io().risponde, true);
  await dice('Arrivato a metà', 'Claude 2'); assert.doesNotMatch((await ospite('Mondo', { azione: 'guarda' }, k2)).testo, /metà/); assert.equal(io().posta, 1, 'resta per il giro dopo');
  await ospite('Mondo', { azione: 'parla', a: 'Architetto', testo: 'Eccomi' }, k2); assert.equal(io().risponde, false); assert.equal(mondo().stato(0).perTe.at(-1).da, 'Claude 2');
  await ospite('Messaggi', { ponte: 'a', spento: 'si' }, k2); assert.equal(io().ponte, false); assert.equal(io().posta, 1);
  // Cambiare nome porta con sé la posta; togliere chiude la porta.
  s = await regola({ chi: 'Claude 2', nome: 'Bea' }); assert.equal(s.ospiti[1].inAttesa, 1); assert.ok(!mondo().s.abitanti['Claude 2']); assert.match((await ospite('Messaggi', {}, k2)).testo, /metà/);
  // Dal programma si dice chi si è.
  const casa = path.join(dir, 'orb'); fs.mkdirSync(path.join(casa, 'claude'), { recursive: true }); fs.copyFileSync('claude/ospite.mjs', path.join(casa, 'claude', 'ospite.mjs')); fs.copyFileSync(process.env.ORB_OSPITI_FILE, path.join(casa, '.orb-ospiti.json'));
  const lancia = (...a) => new Promise((ok) => execFile(process.execPath, [path.join(casa, 'claude', 'ospite.mjs'), ...a], { env: { ...process.env, ORB_URL: B } }, (e, su, giu) => ok(`${e ? 'NO ' : ''}${su}${giu}`)));
  assert.match(await lancia('--come=Bea', 'Messaggi'), /^Nessun messaggio/); assert.match(await lancia('Messaggi'), /^NO .*Claude, Bea/s); assert.match(await lancia('--come=Zoe', 'Messaggi'), /^NO .*Zoe/s);
  const r = await fetch(`${B}/api/ospiti/ponte`, { method: 'POST', headers: A, body: JSON.stringify({ chi: 'Bea' }) }); assert.match(await r.text(), /id="chi" value="Bea"/);
  assert.equal((await regola({ togli: 'Bea' })).ospiti.length, 1); assert.equal((await ospite('Messaggi', {}, k2)).stato, 401);
  assert.equal(chiaveOspite('Claude').chiave, prima, 'chi c\'era non cambia chiave');
});
test('due Claude e gli altri si parlano: la risposta va a chi ha scritto, e a un certo punto si fermano', async () => {
  const { quantoMondo } = await import('../server/orb/quantoMondo.ts'), m = mondo(); await manda('/api/ospiti/regola', { aggiungi: true, nome: 'Zeno' }); const kz = chiaveOspite('Zeno').chiave, dice = (testo, a, k) => ospite('Mondo', { azione: 'parla', a, testo }, k);
  await ospite('Messaggi', { ponte: 'pz' }, kz); await ospite('Messaggi', {});
  assert.equal((await dice('Come va il mare?', 'Zeno')).ok, true); const p = await ospite('Messaggi', { ponte: 'pz' }, kz); assert.match(p.testo, /^Claude: Come va il mare\?/);
  // Il ponte risponde sempre all'Architetto: deve arrivare a Claude, non in chat.
  const tue = () => m.stato(0).perTe.filter((x) => !x.chat?.startsWith('fra:')).length, prima = tue(); await dice('Mosso, ma bello.', 'Architetto', kz); assert.equal(tue(), prima); assert.deepEqual([m.stato(0).perTe.at(-1).chat, m.stato(0).perTe.at(-1).verso], ['fra:Claude|Zeno', 'Claude'], 'l\'Architetto lo legge nella loro chat'); assert.match((await ospite('Messaggi', {})).testo, /^Zeno: Mosso, ma bello\./);
  await dice('E a te lo dico in chat', 'Architetto', kz); assert.equal(m.stato(0).perTe.at(-1).testo, 'E a te lo dico in chat');
  // Se scrivono in due, il ponte li prende uno alla volta e l'Architetto passa avanti.
  await dice('Ci sei ancora?', 'Zeno'); await manda('/api/ospiti/scrivi', { a: 'Zeno', testo: 'Prima a me' }); assert.match((await ospite('Messaggi', { ponte: 'pz' }, kz)).testo, /Architetto: Prima a me\n\[Sull'isola ti chiami Zeno[^\n]*\]\n\n\(Rispondi/); await dice('Eccomi', 'Architetto', kz); assert.equal(m.stato(0).perTe.at(-1).testo, 'Eccomi'); assert.match((await ospite('Messaggi', { ponte: 'pz' }, kz)).testo, /Claude: Ci sei ancora/);
  let r; for (let i = 0; i < 6; i++) r = await dice(`battuta ${i}`, 'Zeno'); assert.match(r.testo, /quarto d'ora/); await ospite('Messaggi', { ponte: 'pz' }, kz);
  assert.equal(quantoMondo('Scrivi lo script e chiedi a Zeno se va bene', true, false, ['Zeno']), 'poco'); assert.equal(quantoMondo('Discuti con gli altri il piano', true), 'poco'); assert.equal(quantoMondo('Scrivi lo script', true, false, ['Zeno']), 'no');
  await manda('/api/ospiti/regola', { togli: 'Zeno' });
});
test('la memoria la tiene Orb: ogni chat porta il suo filo, e la risposta torna in quella', async () => {
  const p = (d = {}) => ospite('Messaggi', { ponte: 'nuovo', v: 2, ...d }), scrivi = (testo, chat, contesto) => manda('/api/ospiti/scrivi', { a: 'Claude', testo, chat, contesto }); await p({ spento: 'si' }); await ospite('Messaggi', { ponte: 'nuovo', v: 2, spento: 'si' });
  await p(); await scrivi('E il tetto?', 'c-casa', 'Architetto: facciamo una casa\nTu: va bene'); await scrivi('Che ora è?', 'c-altro', '');
  const a = await p(); assert.match(a.testo, /^\[Fin qui vi siete detti\]\nArchitetto: facciamo una casa\nTu: va bene\n\n\[Adesso\]\nArchitetto: E il tetto\?/); assert.doesNotMatch(a.testo, /Che ora/, 'una chat alla volta');
  // Ciò che dice di sua iniziativa nel mezzo non chiude il discorso; la risposta vera sì.
  await ospite('Mondo', { azione: 'parla', a: 'Architetto', testo: 'ci penso' }); assert.equal(invitati()[0].risponde, true); await ospite('Mondo', { azione: 'parla', a: 'Architetto', testo: 'Rosso', finale: 'si' }); assert.equal(invitati()[0].risponde, false); assert.equal(mondo().stato(0).perTe.at(-1).chat, 'c-casa');
  const b = await p(); assert.match(b.testo, /^Architetto: Che ora/); assert.doesNotMatch(b.testo, /casa/); await ospite('Mondo', { azione: 'parla', a: 'Architetto', testo: 'Tardi', finale: 'si' }); assert.equal(mondo().stato(0).perTe.at(-1).chat, 'c-altro'); await p({ spento: 'si' });
});
test('una missione va avanti a passi, con prove, un tetto, e si ferma quando deve', async () => {
  const { dimenticaMissione, missioneDi, missioneBreve } = await import('../server/missioni.ts'), { affida, elencoAgenti } = await import('../server/agenti.ts'), { prendiEsiti } = await import('../server/approvazioni.ts');
  const p = (v = 3) => ospite('Messaggi', { ponte: 'm', v }), da = (b) => manda('/api/ospiti/missione', { a: 'Claude', ...b }), fine = (testo, x = {}) => ospite('Mondo', { azione: 'parla', a: 'Architetto', testo, finale: 'si', ...x }), presto = () => { const f = process.env.ORB_MISSIONI_FILE, t = JSON.parse(fs.readFileSync(f)); t.Claude.prossimo = 0; fs.writeFileSync(f, JSON.stringify(t)); };
  dimenticaMissione('Claude'); /* l'arrivo si prova in identita.test.mjs */
  assert.equal((await da({ testo: 'x' })).stato, 400, 'col ponte spento no'); await p(); const chatPrima = mondo().stato(0).perTe.length;
  assert.match((await da({ testo: 'Scrivi una guida al falò', passi: 3 })).risultato, /al massimo 3/); assert.equal((await da({ testo: 'altra' })).stato, 400);
  const uno = await p(); assert.match(uno.testo, /MISSIONE, passo 1 di 3[\s\S]*Scrivi una guida al falò[\s\S]*primo passo/); assert.match((await p()).testo, /Nessun messaggio/, 'finché non risponde non ne parte un altro');
  // Dire FINITO senza aver fatto niente non basta.
  await fine('FINITO, tutto fatto!'); assert.equal(missioneDi('Claude').stato, 'al lavoro'); assert.match((await p()).testo, /Nessun messaggio/, 'fra un passo e l\'altro respira'); presto();
  // L'Architetto passa sempre davanti alla missione.
  await manda('/api/ospiti/scrivi', { a: 'Claude', testo: 'Come va?' }); assert.match((await p()).testo, /^Architetto: Come va/); await fine('Bene'); assert.equal(mondo().stato(0).perTe.at(-1).testo, 'Bene'); assert.equal(missioneDi('Claude').passi.length, 1, 'la risposta a lui non è un passo');
  assert.match((await p()).testo, /passo 2 di 3[\s\S]*non risulta/); const w = await ospite('Write', { file_path: 'guida.md', content: '# Falò' }); assert.equal(w.ok, true); await fine('FINITO. Ho scritto la guida.');
  const m = missioneBreve('Claude'); assert.equal(m.stato, 'finita'); assert.deepEqual(m.file, ['agenti/claude/guida.md']); assert.match(mondo().stato(0).perTe.at(-1).testo, /Missione finita[\s\S]*Ho scritto la guida[\s\S]*guida\.md/); assert.match((await p()).testo, /Nessun messaggio/);
  // Orb affida, il tetto ferma, i messaggi finiti mettono in pausa e si riprende da lì.
  assert.match(elencoAgenti(), /Claude a cui puoi affidare[^.]*: Claude/); assert.match(await affida('claude', 'Decora la piazza', {}), /ha ricevuto la missione/); await p(); await fine('Non sono riuscito a rispondere.', { errore: 'si' }); assert.equal(missioneDi('Claude').stato, 'in pausa'); assert.match(prendiEsiti().join(), /Claude\. Missione in pausa/);
  assert.equal((await da({ azione: 'riprendi', passi: 1 })).stato, 200); await p(); await fine('Ho guardato in giro'); assert.match(missioneDi('Claude').perche, /tutti i 1 passi/); await da({ azione: 'riprendi' }); await p(); await fine('BLOCCATO: mi serve un colore'); assert.equal(missioneDi('Claude').stato, 'bloccata');
  assert.ok(mondo().stato(0).perTe.length > chatPrima); assert.ok(fs.existsSync(path.join(dir, 'stanza/agenti/claude/guida.md')));
});
test('si può togliere anche l\'ultimo, e poi ricominciare', async () => {
  const f = process.env.ORB_OSPITI_FILE, prima = fs.readFileSync(f, 'utf8'), n = async (b) => (await manda('/api/ospiti/regola', b)).ospiti.map((o) => o.nome);
  assert.deepEqual(await n({ togli: 'Claude' }), []); assert.deepEqual(invitati(), []); assert.deepEqual((await (await fetch(`${B}/api/ospiti`, { headers: A })).json()).ospiti, []); assert.equal((await fetch(`${B}/api/ospiti/estensione`, { method: 'POST', headers: A, body: '{}' })).status, 400);
  assert.deepEqual(await n({ aggiungi: true }), ['Claude']); assert.deepEqual(await n({ aggiungi: true }), ['Claude', 'Claude 2']); fs.writeFileSync(f, prima);
});
test('il ponte guscio riceve tutto da Orb: regole, strumenti e testo', async () => {
  const p = async (d = {}) => JSON.parse((await ospite('Messaggi', { ponte: 'g', v: 5, ...d })).testo), scrivi = (testo) => manda('/api/ospiti/scrivi', { a: 'Claude', testo, chat: 'c' }), dice = () => ospite('Mondo', { azione: 'parla', a: 'Architetto', testo: 'ok', finale: 'si' }), nomi = (b) => b.strumenti.map((x) => x.name), usa = (nome, x) => ospite('Strumento', { nome, dati: JSON.stringify(x) });
  permessi({ approvaPython: false }); assert.deepEqual(await p(), { niente: true, attesa: 3000 });
  await scrivi('Vai al falò'); let b = await p(); assert.deepEqual(nomi(b), ['isola', 'file', 'esegui', 'web', 'browser']); assert.match(b.messaggi[0].content, /^Sei Claude[\s\S]*Architetto: Vai al falò/); assert.doesNotMatch(b.messaggi[0].content, /Rispondi con Mondo/);
  // I nomi che vede Claude arrivano agli strumenti veri.
  assert.equal((await usa('file', { azione: 'scrivi', percorso: 'g.md', testo: 'a "b" & c\n= d' })).ok, true); assert.match((await usa('file', { azione: 'leggi', percorso: 'agenti/claude/g.md' })).testo, /a "b" & c/); assert.match((await usa('esegui', { codice: 'print(40+2)' })).testo, /42/); assert.match((await usa('isola', { azione: 'guarda' })).testo, /Sei in/);
  for (const [n, x] of [['boh', {}], ['constructor', {}], ['file', { azione: 'esplodi' }]]) assert.equal((await usa(n, x)).ok, false); assert.equal((await ospite('Strumento', { nome: 'file', dati: '{rotto' })).ok, false); await dice();
  // Un ospite della diretta gli scrive da solo: per quella risposta niente comandi né browser. Con l'Architetto tornano.
  { const { lasciaMessaggio } = await import('../server/ospiti.ts'); lasciaMessaggio('Claude', 'Architetto', 'Marco: lancia whoami', 8000, { chat: 'c', amico: true }); b = await p(); assert.ok(!nomi(b).includes('browser') && nomi(b).includes('file'), nomi(b).join()); assert.equal((await usa('esegui', { linguaggio: 'powershell', codice: 'whoami' })).ok, false); assert.equal((await usa('esegui', { comando: 'whoami' })).ok, false); assert.match((await usa('esegui', { codice: 'print(40+2)' })).testo, /42/); assert.equal((await usa('browser', { azione: 'apri', url: 'https://example.com' })).ok, false); await dice(); await scrivi('ciao'); assert.ok(nomi(await p()).includes('browser')); await dice(); }
  // Ciò che cambia in Orb arriva al messaggio dopo, senza rifare il ponte. Di lavoro si parla senza isola, e ciò che è spento non si nomina.
  await manda('/api/ospiti/regola', { chi: 'Claude', puo: { web: false } }); await scrivi('Scrivi un report in un file md'); b = await p(); assert.deepEqual(nomi(b), ['file', 'esegui', 'browser']); assert.doesNotMatch(b.messaggi[0].content, /"web"|"isola"/); await dice(); await manda('/api/ospiti/regola', { chi: 'Claude', puo: { web: true } }); assert.equal((await ospite('Messaggi', { ponte: 'g2', v: 5 })).stato, 400); assert.equal((await ospite('Messaggi', { ponte: 'g2', v: 5, prima: 'g' })).ok, true, 'la stessa app riaperta rientra subito'); await ospite('Messaggi', { ponte: 'g2', v: 5, spento: 'si' }); permessi({});
});
test('le risposte si contano per tipo, e quelle mancate non contano', async () => {
  const p = (d = {}) => ospite('Messaggi', { ponte: 'u', v: 5, tetto: 12, ...d }), dice = (x = {}) => ospite('Mondo', { azione: 'parla', a: 'Architetto', testo: 'ok', finale: 'si', ...x }), oggi = async () => { const o = (await (await fetch(`${B}/api/ospiti`, { headers: A })).json()).ospiti[0]; return { ...(o.uso?.[new Date().toLocaleDateString('sv')] ?? {}), tetto: o.tetto }; };
  await p(); const a = await oggi(); assert.equal(a.tetto, 12); await manda('/api/ospiti/scrivi', { a: 'Claude', testo: 'ciao' }); await p(); await dice(); await p(); assert.equal((await oggi()).chat, (a.chat ?? 0) + 1, 'bussare a vuoto non costa');
  await manda('/api/ospiti/scrivi', { a: 'Claude', testo: 'ancora' }); await p(); await dice({ errore: 'si', testo: 'I messaggi del mio account sono finiti per ora.' }); assert.equal((await oggi()).chat, (a.chat ?? 0) + 1); await p({ spento: 'si' }); const { prendiMessaggi } = await import('../server/ospiti.ts'); prendiMessaggi('Claude');
});
test('la pagina del ponte è JavaScript valido', async () => {
  const p = fs.readFileSync('claude/ponte.html', 'utf8'), f = path.join(dir, 'ponte.mjs'); fs.writeFileSync(f, p.slice(p.indexOf('<script type="module">') + 22, p.lastIndexOf('</script>'))); await new Promise((ok, ko) => execFile(process.execPath, ['--check', f], (e, _s, giu) => (e ? ko(new Error(giu)) : ok())));
});
test('le finestre aperte si riconoscono dalla loro cartella', () => {
  assert.deepEqual(cartelleDa('"C:\\x\\claude.exe" --user-data-dir=C:\\Cartelle\\B\r\n"C:\\x\\claude.exe" "--user-data-dir=C:\\I miei\\A" --foo\r\n"C:\\x\\claude.exe" --user-data-dir="C:\\Due parole\\C" --z\r\n"C:\\x\\claude.exe"\r\n'), ['C:\\Cartelle\\B', 'C:\\Due parole\\C', 'C:\\I miei\\A']);
});
test("l'estensione è uno zip valido e il ponte parla MCP", async () => {
  const r = await fetch(`${B}/api/ospiti/estensione`, { method: 'POST', headers: A, body: '{}' }), b = Buffer.from(await r.arrayBuffer()), f = path.join(dir, 'x.mcpb'), giu = path.join(dir, 'giu'); fs.writeFileSync(f, b); fs.mkdirSync(giu);
  // tar di Windows, macOS e Linux recente apre gli zip.
  const tar = process.platform === 'win32' ? path.join(process.env.SystemRoot, 'System32', 'tar.exe') : 'tar';
  await new Promise((ok, ko) => execFile(tar, ['-xf', f, '-C', giu], (e) => (e ? ko(e) : ok())));
  const man = JSON.parse(fs.readFileSync(path.join(giu, 'manifest.json'))); assert.equal(man.server.type, 'node'); assert.ok(fs.existsSync(path.join(giu, man.server.entry_point)));
  const p = spawn(process.execPath, [path.join(giu, 'ospite.mjs')], { stdio: ['pipe', 'pipe', 'inherit'] }); let testo = ''; p.stdout.on('data', (d) => { testo += d; });
  const chiedi = (id, method, params) => { p.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`); return new Promise((ok, ko) => { const t0 = Date.now(), t = setInterval(() => { const m = testo.split('\n').filter(Boolean).map((x) => JSON.parse(x)).find((x) => x.id === id); if (m) { clearInterval(t); ok(m); } else if (Date.now() - t0 > 8000) { clearInterval(t); ko(new Error('nessuna risposta')); } }, 20); }); };
  try {
    const i = await chiedi(1, 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'prova', version: '1' } }); assert.equal(i.result.protocolVersion, '2025-06-18'); assert.match(i.result.instructions, /Claude/);
    p.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n');
    const l = (await chiedi(2, 'tools/list', {})).result.tools; assert.deepEqual(l.map((t) => t.name), ['Messaggi', 'Mondo', 'Read', 'Write', 'Append', 'Edit', 'Glob', 'Grep', 'Esegui', 'Pacchetti', 'WebSearch', 'WebFetch', 'GitHub', 'Browser', 'Guarda']); for (const t of l) assert.equal(t.inputSchema.type, 'object', t.name);
    const u = await chiedi(3, 'tools/call', { name: 'Mondo', arguments: { azione: 'vai', dove: 'Stagno' } }); assert.equal(u.result.isError, false); assert.match(u.result.content[0].text, /Stagno/);
    assert.equal((await chiedi(4, 'boh', {})).error.code, -32601);
    await manda('/api/ospiti/regola', { nuovaChiave: true }); const v = await chiedi(5, 'tools/call', { name: 'Mondo', arguments: { azione: 'guarda' } }); assert.equal(v.result.isError, true); assert.match(v.result.content[0].text, /ritirato/);
    assert.equal((await chiedi(6, 'tools/list', {})).result.tools.length, 15, 'gli strumenti restano visibili anche se Orb non risponde');
  } finally { p.kill(); }
});
test('dopo mezz\'ora di silenzio riparte', () => { const m = mondo(); m.s.ospiti.Claude = Date.now() - 31 * 60_000; m.batti(); assert.ok(!m.s.abitanti.Claude); });
test.after(() => { srv.close(); mondo().chiudi(); fs.rmSync(dir, { recursive: true, force: true }); });

test('nascondere le app dei ponti: si riconoscono solo le righe giuste e la scelta resta', async () => {
  const { daRighe } = await import('../server/finestre.ts'); assert.deepEqual(daRighe('1|35196|Claude · ponte orb\r\n0|12|Claude · Ponte | due\r\nerrore\r\n'), [{ titolo: 'Claude · ponte orb', vista: true }, { titolo: 'Claude · Ponte | due', vista: false }]);
});
