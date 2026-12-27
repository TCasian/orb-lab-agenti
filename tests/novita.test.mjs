import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-nov-'));
process.env.ORB_VITA_FILE = path.join(T, 'vita.json');
process.env.ORB_ACCESSI_FILE = path.join(T, 'accessi.json');
process.env.ORB_EMBEDDING_URL = 'http://127.0.0.1:1';
import test from 'node:test';
import assert from 'node:assert/strict';
const { eseguiProgramma, linguaggiPresenti } = await import('../server/programmi.ts');
const { runPythonFile, temporanea } = await import('../server/python.ts');
const { elencoApprovazioni, decidiApprovazione } = await import('../server/approvazioni.ts');
const { __setSicurezza } = await import('../server/sicurezza.ts');
const { versionedWrite, versioniDi, ripristinaVersione } = await import('../server/stanzaFs.ts');
const M = await import('../server/sharedMemory.ts');
const A = await import('../server/accessi.ts');
const { navigatore, hostDiProva } = await import('../server/navigatore.ts');
const { Vita, siRipete } = await import('../server/vita.ts');
const { TurnoAnnullato } = await import('../server/annulla.ts');
const dormi = (ms) => new Promise((k) => setTimeout(k, ms));
const libero = { approvaPython: false };
const prossima = async () => { for (let i = 0; i < 100; i++) { const v = elencoApprovazioni()[0]; if (v) return v; await dormi(50); } throw new Error('nessuna richiesta'); };
fs.mkdirSync('stanza/_nov', { recursive: true });
test.after(() => { navigatore.chiudi(); fs.rmSync('stanza/_nov', { recursive: true, force: true }); fs.rmSync('stanza/progetti/prove', { recursive: true, force: true }); fs.rmSync('libreria/versioni-file/_nov', { recursive: true, force: true }); });

test('node: gira nel recinto, senza vedere il PC né la rete di casa', { timeout: 60_000 }, async (t) => {
  const srv = http.createServer((q, r) => r.end('ORB')); await new Promise((k) => srv.listen(0, '127.0.0.1', k)); t.after(() => srv.close());
  const p = srv.address().port;
  const prova = (code) => eseguiProgramma({ code, linguaggio: 'node' }, libero);
  const ok = await prova("import fs from 'node:fs'; const x: number = 2; fs.writeFileSync('_nov/a.txt', 'ciao'); console.log(x + 1)".replace(': number', ''));
  assert.match(ok.output, /exit=0[\s\S]*3/); assert.ok(ok.cambiati.includes('_nov/a.txt'));
  assert.match((await prova(`import fs from 'node:fs'; console.log(fs.readFileSync(${JSON.stringify(path.resolve('package.json'))}, 'utf8'))`)).output, /ERR_ACCESS_DENIED/);
  assert.match((await prova("import { execSync } from 'node:child_process'; execSync('whoami')")).output, /ERR_ACCESS_DENIED/);
  for (const c of [`await fetch('http://127.0.0.1:${p}/').then(async (r) => console.log(await r.text()))`, `await fetch('http://localhost:${p}/').then(async (r) => console.log(await r.text()))`, `import http from 'node:http'; http.get('http://[::1]:${p}/', (r) => r.on('data', (d) => console.log(String(d))))`, `import net from 'node:net'; net.connect(${p}, '127.0.0.1').on('data', (d) => console.log(String(d))).write('GET / HTTP/1.0\\r\\n\\r\\n')`]) {
    const r = await prova(c); assert.equal(r.ok, false, c); assert.doesNotMatch(r.output, /ORB\s/, c); assert.match(r.output, /GUARDIA|fetch failed/, c);
  }
  fs.writeFileSync('stanza/_nov/t.ts', 'const saluto: string = "ts va"; console.log(saluto, process.argv[2]);');
  assert.match((await eseguiProgramma({ file_path: '_nov/t.ts', args: ['bene'] }, libero)).output, /ts va bene/);
});

test('gli altri linguaggi chiedono sempre, anche con la conferma di Python spenta', { timeout: 90_000 }, async (t) => {
  t.after(() => __setSicurezza({}));
  __setSicurezza({ approvaProgrammi: true });
  let p = eseguiProgramma({ comando: 'echo ciao; pwd', cartella: '_nov' }, libero);
  let v = await prossima(); assert.match(v.codice, /SENZA RECINTO/); assert.equal(v.tipo, 'programma'); decidiApprovazione(v.id, false);
  assert.match((await p).output, /NON ESEGUITO/);
  __setSicurezza({ approvaProgrammi: false });
  const r = await eseguiProgramma({ comando: 'echo ciao; pwd', cartella: '_nov' }, libero);
  assert.match(r.output, /ciao[\s\S]*_nov/); assert.equal(r.ok, true);
  for (const [nome, code, atteso] of [['go', 'package main\nimport "fmt"\nfunc main(){fmt.Println("go va")}', /go va/], ['rust', 'fn main(){println!("rust va");}', /rust va/], ['java', 'void main(){ IO.println("java va"); }', /java va/], ['powershell', 'Write-Output "ps va"', /ps va/]]) {
    if (!linguaggiPresenti().includes(nome)) continue;
    const e = await eseguiProgramma({ code, linguaggio: nome }, libero); assert.match(e.output, atteso, nome);
  }
  assert.match((await eseguiProgramma({ code: 'x', linguaggio: 'cobol' }, libero)).output, /non riconosciuto/);
  assert.match((await eseguiProgramma({ comando: 'ls', cartella: '../server' }, libero)).output, /non esiste nella stanza/);
});

test('python: niente file temporanei di altri, niente elenchi fuori, e fermato non è riuscito', { timeout: 40_000 }, async () => {
  const altro = path.join(T, 'Cookies'); fs.writeFileSync(altro, 'segreto');
  fs.writeFileSync('stanza/_nov/p.py', `import os,tempfile\nfor f in (lambda: open(${JSON.stringify(altro)}).read(), lambda: os.listdir(${JSON.stringify(path.resolve('.'))}), lambda: list(os.scandir(os.path.expanduser('~')))):\n  try: print('SI', f())\n  except PermissionError as e: print('no')\nopen(os.path.join(tempfile.gettempdir(),'z.txt'),'w').write('ok'); print(len(os.listdir('.'))>0, 'fine')`);
  const r = await runPythonFile(path.resolve('stanza/_nov/p.py'), path.resolve('stanza'), 30_000);
  assert.match(r, /exit=0/); assert.doesNotMatch(r, /SI /); assert.match(r, /True fine/); assert.ok(fs.existsSync(path.join(temporanea(), 'z.txt')));
  fs.writeFileSync('stanza/_nov/d.py', 'import time; time.sleep(20)');
  const c = new AbortController(); setTimeout(() => c.abort(), 900);
  assert.match(await runPythonFile(path.resolve('stanza/_nov/d.py'), path.resolve('stanza'), 30_000, c.signal), /^fermato/);
});

test('versioni: le ultime tre, e si torna indietro', async () => {
  const f = path.resolve('stanza/_nov/v.txt');
  for (let i = 1; i <= 6; i++) { versionedWrite(f, '_nov/v.txt', `v${i}`); await dormi(4); }
  const v = versioniDi('_nov/v.txt'); assert.equal(v.length, 3);
  assert.ok(ripristinaVersione(f, '_nov/v.txt', v[0].nome)); assert.equal(fs.readFileSync(f, 'utf8'), 'v5');
  assert.equal(ripristinaVersione(f, '_nov/v.txt', '../../x'), false); assert.deepEqual(versioniDi('../..'), []);
});

test('memoria: si ricorda, si cerca, si copia e si ripristina', async () => {
  const tema = `prova ${Date.now()}`;
  assert.equal((await M.ricorda("L'Architetto preferisce Firefox", 'Orb', tema)).sostituito, false);
  assert.equal((await M.ricorda("L'Architetto preferisce Chrome", 'Orb', tema)).sostituito, true);
  assert.match((await M.cercaRicordi('quale browser preferisce'))[0].contenuto, /Chrome/);
  assert.deepEqual(await M.cercaRicordi('zzzz qqqq'), []);
  const copia = M.copiaMemoria('test');
  const id = M.elencoRicordi().find((r) => r.argomento === tema).id;
  assert.ok(await M.modificaRicordo(id, 'altro')); assert.ok(M.eliminaRicordo(id));
  const r = M.ripristinaCopia(copia); assert.ok(M.elencoRicordi().some((x) => x.argomento === tema && /Chrome/.test(x.contenuto)));
  assert.throws(() => M.ripristinaCopia('../x'), /non esiste/);
  M.eliminaRicordo(M.elencoRicordi().find((x) => x.argomento === tema).id);
  for (const n of [copia, r.prima]) fs.rmSync(`archivio/copie-memoria/${n}.db`, { force: true });
});

test('accessi: entra l\'Architetto, la password non passa da Orb, la sessione torna e si revoca', { timeout: 90_000 }, async (t) => {
  const srv = http.createServer((q, r) => { let b = ''; q.on('data', (c) => { b += c; }); q.on('end', () => {
    if (q.method === 'POST') { r.setHeader('set-cookie', 'sid=DENTRO; Path=/; HttpOnly'); r.statusCode = 302; r.setHeader('location', '/'); r.end(); return; }
    r.setHeader('content-type', 'text/html'); r.end(/sid=DENTRO/.test(q.headers.cookie ?? '') ? 'BENTORNATO' : '<form method=post><input name=u autofocus><button>Entra</button></form>');
  }); });
  await new Promise((k) => srv.listen(0, '127.0.0.1', k));
  const casa = `127.0.0.1:${srv.address().port}`; hostDiProva.add(casa);
  t.after(() => { navigatore.chiudi(); srv.close(); srv.closeAllConnections?.(); });
  const scrivi = (x) => fs.writeFileSync(process.env.ORB_ACCESSI_FILE, JSON.stringify(x));
  scrivi([{ id: 'a', servizio: 'Prova', indirizzo: `http://${casa}/`, tipo: 'account', motivo: 'x', stato: 'chiesto', t: 'x' }]);
  await A.entra('a');
  await assert.rejects(A.concedi('a'), /nessun accesso/);
  assert.match(await navigatore.usa('Orb', { azione: 'leggi' }), /GUIDANDO/);
  await dormi(1200); await navigatore.tocca({ tipo: 'testo', testo: 'io' }); await navigatore.tocca({ tipo: 'tasto', tasto: 'Enter' }); await dormi(1500);
  await A.concedi('a');
  const su = fs.readFileSync(process.env.ORB_ACCESSI_FILE, 'utf8'); assert.doesNotMatch(su, /DENTRO/); assert.equal(A.elencoAccessi()[0].stato, 'concesso'); assert.equal(A.elencoAccessi()[0].segreto, undefined);
  navigatore.chiudi(); await dormi(1200);
  assert.match(await navigatore.usa('Orb', { azione: 'apri', url: `http://${casa}/` }), /BENTORNATO/);
  assert.doesNotMatch(await navigatore.usa('Tizio', { azione: 'apri', url: `http://${casa}/` }), /BENTORNATO/);
  await A.revoca('a');
  assert.doesNotMatch(await navigatore.usa('Orb', { azione: 'apri', url: `http://${casa}/` }), /BENTORNATO/);
  assert.match(await A.chiediAccesso('X', 'http://localhost:3000', 'account', 'm'), /NON CHIESTO/);
  assert.match(await A.chiamaServizio('X', 'GET', '/', ''), /non hai una chiave/);
});

test('vita: i turni li tiene il server, una pagina guida, le novità non si perdono', { timeout: 30_000 }, async (t) => {
  const visti = []; let come = async () => ({ reply: { say: 'ok', wake_in_sec: 60 } });
  const v = new Vita(async (r, s, tr) => { visti.push(r); return come(r, s, tr); }); t.after(() => v.chiudi());
  v.prendi('A'); v.salvaStato('A', { chat: 1 }, { roomState: { novita: ['uno'] } });
  assert.throws(() => v.salvaStato('B', {}, {}), /altra pagina/);
  assert.deepEqual(v.stato('B', 0).istantanea, { chat: 1 }); assert.equal(v.stato('B', 1).istantanea, undefined);
  let libera; come = async (r, s, tr) => { tr.push({ tool: 'Write', input: 'x', path: 'a.md' }); await new Promise((k) => { libera = k; }); return { reply: { say: 'fatto', wake_in_sec: 60 } }; };
  v.scriviOrb('ciao'); await dormi(20);
  assert.equal(v.stato('A', 1).occupata.passi[0].cosa, 'a.md');
  v.salvaStato('A', { chat: 2 }, { roomState: { novita: ['due'] } }); // arriva mentre pensa
  assert.deepEqual(v.scriviOrb('e poi'), { inCoda: true });
  libera(); await dormi(20); libera(); await dormi(20);
  assert.deepEqual(visti.map((r) => r.roomState.novita), [['uno'], ['due']]);
  assert.equal(visti[1].messages[0].content, 'e poi');
  const c = v.stato('A', 2).consegne; assert.deepEqual(c.map((x) => x.utente), ['ciao', 'e poi']); assert.deepEqual(v.stato('B', 2).consegne, []);
  v.ricevute('A', c[0].id); assert.equal(v.stato('A', 2).consegne.length, 1);
  // Un piano aperto prosegue da solo anche a vita autonoma spenta, poi si ferma.
  come = async () => ({ reply: { say: 'passo' }, continua: true }); v.scriviOrb('fai il sito'); await dormi(30);
  let s = v.stato('A', 2); assert.equal(s.autonoma, false); assert.ok(s.prossimo - Date.now() < 3500);
  come = async (_r, sg) => new Promise((_, ko) => sg.addEventListener('abort', () => ko(new TurnoAnnullato()))); await dormi(3300);
  assert.ok(v.stato('A', 2).occupata); v.ferma(); await dormi(30);
  s = v.stato('A', 2); assert.equal(s.occupata, null); assert.equal(s.prossimo, null); assert.equal(s.consegne.at(-1).annullata, true);
  // Dopo un errore le novità tornano per il turno dopo.
  v.salvaStato('A', {}, { roomState: { novita: ['tre'] } }); come = async () => { throw new Error('503'); }; v.scriviOrb('x'); await dormi(20);
  come = async () => ({ reply: { say: 'y' } }); v.scriviOrb('z'); await dormi(20); assert.deepEqual(visti.at(-1).roomState.novita, ['tre']);
  assert.ok(siRipete('Il prezzo di ETH oggi è $1516, tutto tranquillo', ['Il prezzo di ETH oggi è $1522, tutto tranquillo']));
});
test('ogni chat ha la sua memoria e la risposta torna dove è nata la domanda', { timeout: 20_000 }, async (t) => {
  const viste = []; let come = async () => ({ reply: { say: 'ok' } });
  const v = new Vita(async (r) => { viste.push(r.chat); await dormi(5); return come(); }); t.after(() => v.chiudi()); v.prendi('P');
  v.scriviOrb('uno', 'c-a'); assert.equal(v.stato('P', 0).occupata.chat, 'c-a'); v.scriviOrb('due', 'c-b'); await dormi(80);
  assert.deepEqual(viste, ['c-a', 'c-b'], 'anche quelle in coda'); assert.deepEqual(v.stato('P', 0).consegne.slice(-2).map((c) => [c.utente, c.chat]), [['uno', 'c-a'], ['due', 'c-b']]);
  // Un lavoro cominciato in una chat resta suo anche se intanto si parla in un'altra.
  come = async () => ({ reply: { say: 'passo' }, continua: true }); v.scriviOrb('fai il sito', 'c-a'); await dormi(40); v.scriviOrb('che ore sono?', 'c-b'); await dormi(40);
  v.regola({ sveglia: true }); await dormi(80); assert.equal(viste.at(-1), 'c-a'); v.ferma();
});
test('in una chat comune ognuno sa cosa hanno detto gli altri', (t) => {
  const v = new Vita(async () => ({ reply: { say: 'ok' } })); t.after(() => v.chiudi()); v.prendi('P');
  v.salvaStato('P', { chats: [{ id: 'c-1', conChi: 'tutti', messaggi: [{ role: 'user', shown: 'cercate' }, { role: 'assistant', shown: 'prima io' }, { role: 'assistant', agentName: 'Pisellino', shown: 'trovato ffmpeg' }] }, { id: 'c-2', conChi: 'Orb', messaggi: [{ role: 'assistant', shown: 'ciao' }] }] }, {});
  assert.match(v.altriIn('c-1', 'Orb'), /a tutti[\s\S]*Pisellino: trovato ffmpeg/); assert.doesNotMatch(v.altriIn('c-1', 'Pisellino'), /ffmpeg|hanno detto/); assert.equal(v.altriIn('c-2', 'Orb'), ''); assert.equal(v.altriIn('gruppo', 'Orb'), '');
});

test('chiedere la versione di un programma non disturba, tutto il resto sì', async () => {
  const { innocuo } = await import('../server/programmi.ts');
  for (const c of ['ffmpeg -version', 'python --version', 'which ffmpeg', 'go version']) assert.equal(innocuo(c), true, c);
  for (const c of ['ffmpeg -version; rm -rf x', 'ffmpeg -version && del a', 'ffmpeg -i a.mp4 b.mp4', 'which $(rm a)', 'ffmpeg -version > a', 'ffmpeg -version\nrm a', './ffmpeg -version', 'npm version', 'python version']) assert.equal(innocuo(c), false, c);
});

test('la pausa scelta vale sempre, e svegliarla a mano funziona anche ad autonomia spenta', async (t) => {
  let turni = 0; const v = new Vita(async () => { turni++; return { reply: { say: 'Leggo i diari e aspetto novità dal gruppo di lavoro.', wake_in_sec: 5000 } }; }); t.after(() => v.chiudi()); v.prendi('P'); v.ferma(); v.regola({ pausaMassima: 300 });
  const fra = () => (v.stato('P', 0).prossimo - Date.now()) / 1000, consegne = () => v.stato('P', 0).consegne;
  v.regola({ sveglia: true }); await dormi(20); assert.equal(turni, 1); assert.equal(v.stato('P', 0).prossimo, null, 'uno solo, poi torna spenta');
  v.regola({ sveglia: true }); await dormi(20); assert.equal(turni, 2); assert.ok(!consegne().at(-1).ripete, 'chiesto a mano, si vede anche se si ripete');
  v.scriviOrb('ciao'); await dormi(20); v.regola({ autonoma: true }); await dormi(1100); assert.equal(consegne().at(-1).ripete, true); assert.ok(fra() > 200 && fra() <= 300, `riparte entro la pausa scelta: ${fra()}`);
  v.regola({ pausaMassima: 60 }); assert.ok(fra() <= 60, 'accorciandola vale subito');
});
