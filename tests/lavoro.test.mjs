import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-lavoro-'));
process.env.ORB_LAVORO_FILE = path.join(tmp, 'lavoro.json');
const L = await import('../server/lavoro.ts');
const { makeOrbTools } = await import('../server/mastra/tools.ts');
const { senzaRipetizioni } = await import('../server/mastra/ripetizioni.ts');
const { modifica, versionedWrite } = await import('../server/stanzaFs.ts');
const { erroreSintassi, difettoCsv } = await import('../server/controlloCodice.ts');
const { estrai, nomeRepo } = await import('../server/github.ts');
const { consiglio } = await import('../server/esecuzioni.ts');
const { installaPacchetti, cartellaPacchetti } = await import('../server/pacchetti.ts');
const { elencoApprovazioni, decidiApprovazione } = await import('../server/approvazioni.ts');
const { telemetria } = await import('../server/navigatore.ts');
const { runPythonFile } = await import('../server/python.ts');
test.after(() => { fs.rmSync(tmp, { recursive: true, force: true }); fs.rmSync('stanza/_lavoro', { recursive: true, force: true }); });

test('un passo si chiude solo con la prova, e lo script va eseguito dopo l\'ultima modifica', () => {
  assert.match(L.inizia('A', 'Meteo', [{ testo: 'Scrivi lo script', tipo: 'codice' }, { testo: 'Cerca una fonte', tipo: 'ricerca' }]), /Fai adesso il passo 1/);
  assert.match(L.inizia('A', 'Altro', [{ testo: 'x' }]), /NON INIZIATO/);
  assert.match(L.chiudiPasso('A', 'fatto!'), /NON ANCORA FATTO/);
  L.segnaProva('A', 'scritto progetti/m.py');
  assert.match(L.chiudiPasso('A', ''), /mai stato eseguito/);
  L.segnaProva('A', 'eseguito ok'); L.segnaProva('A', 'scritto progetti/m.py');
  assert.match(L.chiudiPasso('A', ''), /mai stato eseguito/);
  L.segnaProva('A', 'eseguito ok');
  assert.match(L.chiudiPasso('A', 'stampa 12 gradi'), /Prossimo passo \(2 di 2\)/);
  assert.match(L.contestoLavoro('A'), /stampa 12 gradi[\s\S]*PASSO ATTUALE \(2 di 2, ricerca\)/);
  L.segnaProva('A', 'web pagina');
  assert.match(L.chiudiPasso('A', ''), /non hai salvato/);
  assert.match(L.chiudiPasso('A', '', true), /NON SALTATO/);
  assert.match(L.chiudiPasso('A', 'nessuna fonte', true), /LAVORO FINITO/);
  assert.equal(L.contestoLavoro('A'), '');
});

test('strumenti ridotti al passo, e avviso a chi gira a vuoto', () => {
  assert.equal(L.strumentiPer('B', ['Read']), null);
  L.inizia('B', 'Sito', [{ testo: 'Apri la pagina', tipo: 'web' }]);
  assert.deepEqual(L.strumentiPer('B', ['Read', 'Browser', 'Esegui', 'Agenti']), ['Read', 'Browser']);
  for (let i = 0; i < 4; i++) L.contaTurno('B');
  assert.match(L.contestoLavoro('B'), /cambia strada/);
});

test('la stessa chiamata non riparte, nemmeno se lanciata otto volte insieme', async () => {
  let n = 0;
  const t = senzaRipetizioni({ Esegui: { execute: async () => { n++; return { ok: true, output: 'ciao' }; } }, Edit: { execute: async () => ({ ok: true, message: 'x' }) }, Read: { execute: async () => { n += 10; return { ok: false, content: 'no' }; } } });
  const r = await Promise.all(Array.from({ length: 8 }, () => t.Esegui.execute({ code: 'a' })));
  assert.equal(n, 1); assert.equal(r[0].output, 'ciao'); assert.match(r[1].output, /GIÀ FATTO/); assert.match(r[7].output, /Smetti/);
  await t.Edit.execute({ a: 1 }); await t.Esegui.execute({ code: 'a' }); assert.equal(n, 2);
  await t.Read.execute({}); await t.Read.execute({}); assert.equal(n, 22);
});

test('Edit perdona i rientri ma non indovina, e "$&" resta testo', () => {
  assert.equal(modifica('a X b', 'X', '$& $1').testo, 'a $& $1 b');
  const f = modifica('def f():\r\n    a = 1\r\n    b = 2\r\n', 'a = 1\nb = 2', 'a = 3\nb = 4');
  assert.equal(f.testo, 'def f():\r\n    a = 3\r\n    b = 4\r\n');
  assert.match(modifica('x\nx\n', 'x', 'y').motivo, /più volte/);
  assert.match(modifica('uno due tre\nquattro', 'uno due tre\ncinque', 'y').motivo, /testo vero[\s\S]*quattro/);
});

test('Write dice subito se il codice è rotto', async () => {
  const f = (n, t) => { const p = path.join(tmp, n); fs.writeFileSync(p, t); return p; };
  assert.match(await erroreSintassi(f('a.py', 'def f(:\n  pass')), /riga 1/);
  assert.equal(await erroreSintassi(f('b.py', 'print("perché")')), '');
  assert.match(await erroreSintassi(f('c.json', '{a}')), /JSON/);
  assert.match(await erroreSintassi(f('d.mjs', 'const = 1')), /JavaScript/);
  assert.equal(await erroreSintassi(f('e.mjs', 'export const a = 1')), '');
  const t = makeOrbTools({}, [], undefined, { chi: 'C' });
  L.inizia('C', 'x', [{ testo: 'scrivi', tipo: 'scrittura' }]);
  const r = await t.Write.execute({ file_path: '_lavoro/rotto.py', content: 'def f(:' }, {});
  assert.match(r.message, /MA NON FUNZIONA/); assert.match(r.message, /usa adesso Lavoro/);
  assert.match(L.contestoLavoro('C'), /PRIMA cosa da fare/);
  assert.match((await t.Lavoro.execute({ azione: 'fatto', nota: 'ok' }, {})).risultato, /LAVORO FINITO/);
});

const tar = (voci) => gzipSync(Buffer.concat([...voci.flatMap(([nome, testo, tipo = '0']) => {
  const h = Buffer.alloc(512); h.write(nome, 0); h.write('0000644\0', 100); h.write(Buffer.byteLength(testo).toString(8).padStart(11, '0') + '\0', 124); h.write(tipo, 156); h.write('ustar\0', 257);
  const d = Buffer.alloc(Math.ceil(Buffer.byteLength(testo) / 512) * 512); d.write(testo); return [h, d];
}), Buffer.alloc(1024)]));
test('un archivio non può scrivere fuori dalla sua cartella', () => {
  const dest = path.join(tmp, 'repo');
  const r = estrai(tar([['r-1/README.md', 'ciao'], ['r-1/../../fuori.txt', 'no'], ['r-1/C:/x.txt', 'no'], ['r-1/a/con.txt', 'no'], ['r-1/.git/config', 'no'], ['r-1/link', '', '2'], ['r-1/a/b.py', 'x=1']]), dest);
  assert.deepEqual(r.file, ['README.md', 'a/b.py']); assert.equal(r.saltati, 4);
  assert.equal(fs.existsSync(path.join(tmp, 'fuori.txt')), false);
});
test('nomi dei progetti', () => {
  assert.equal(nomeRepo('https://github.com/pallets/flask.git'), 'pallets/flask');
  assert.equal(nomeRepo('pallets/flask/tree/main'), 'pallets/flask');
  for (const x of ['', 'flask', 'a/..', '../x/y', 'a b/c']) assert.throws(() => nomeRepo(x));
});

test('pacchetti: solo nomi puliti, e mai senza il sì', async () => {
  for (const x of ['--index-url=http://x', 'https://x/y.whl', '../x', 'a b', 'git+https://x']) assert.match((await installaPacchetti([x])).output, /nome valido/);
  assert.match(consiglio("ModuleNotFoundError: No module named 'bs4'"), /beautifulsoup4/);
});
test('conferma spenta: non chiede mai, e l\'interruttore vale anche a turno già partito', async () => {
  const { impostaConferma } = await import('../server/permissions.ts');
  const t = makeOrbTools({ approvaPython: false }, [], undefined, { chi: 'D' });
  assert.match((await t.Esegui.execute({ code: "x = 'scaricati/x'; print('via')" }, {})).output, /via/);
  assert.equal(elencoApprovazioni().length, 0);
  // Il turno è partito con la conferma accesa, l'Architetto la spegne: lo script successivo non chiede.
  const vecchio = makeOrbTools({ approvaPython: true }, [], undefined, { chi: 'D' });
  impostaConferma(false);
  assert.match((await vecchio.Esegui.execute({ code: "print('subito')" }, {})).output, /subito/);
  impostaConferma(true);
  const p = t.Esegui.execute({ code: "print('scaricati/')" }, {});
  let v; for (let i = 0; i < 40 && !v; i++) { await new Promise((k) => setTimeout(k, 50)); v = elencoApprovazioni()[0]; }
  assert.match(v.codice, /scaricato da GitHub/); decidiApprovazione(v.id, false); await p; impostaConferma(undefined);
});
test('un sito non si chiude senza averlo aperto', () => {
  L.inizia('S', 'Sito', [{ testo: 'Scrivi index', tipo: 'scrittura' }, { testo: 'Scrivi script', tipo: 'codice' }]);
  L.segnaProva('S', 'scritto a/index.html'); assert.match(L.chiudiPasso('S', 'ok', false, { browser: true }), /Prossimo passo/);
  L.segnaProva('S', 'scritto a/script.js'); assert.match(L.chiudiPasso('S', 'ok', false, { browser: true }), /mai aperto la pagina[\s\S]*a\/index|a\/index\.html/);
  L.segnaProva('S', 'browser apri'); assert.match(L.chiudiPasso('S', 'ok', false, { browser: true }), /LAVORO FINITO/);
});
test('le librerie installate non le tocca nessuno script né strumento', async () => {
  assert.throws(() => versionedWrite(path.resolve('stanza/.pacchetti/x.py'), '.pacchetti/x.py', 'x'), /pacchetti/);
  fs.mkdirSync('stanza/_lavoro', { recursive: true }); fs.mkdirSync(cartellaPacchetti(), { recursive: true });
  fs.writeFileSync('stanza/_lavoro/s.py', "open('.pacchetti/x.py','w')");
  assert.match(await runPythonFile(path.resolve('stanza/_lavoro/s.py'), path.resolve('stanza'), 30_000), /GUARDIA/);
  fs.writeFileSync('stanza/_lavoro/falso.pyd', 'x'); fs.writeFileSync('stanza/_lavoro/i.py', 'import falso');
  assert.match(await runPythonFile(path.resolve('stanza/_lavoro/i.py'), path.resolve('stanza'), 30_000), /GUARDIA: modulo compilato/);
});
test('la telemetria non è un blocco da raccontare', () => {
  for (const u of ['https://sentry.jumptask.io/api/16/envelope/?a=1', 'https://jumptask.io/metrics/td?id=GTM', 'https://jumptask.io/cdn-cgi/rum?']) assert.ok(telemetria(u), u);
  for (const u of ['https://jumptask.io/api/login', 'https://example.com/commenti']) assert.equal(telemetria(u), false);
});
test('coach: spento non lascia traccia, acceso dice di chi sono i compiti', async () => {
  const { loadSystem } = await import('../server/orb/prompt.ts');
  const { contestoTurno } = await import('../server/mastra/contesto.ts');
  assert.match(loadSystem(true), /MODALITÀ COACH/);
  assert.doesNotMatch(loadSystem(false), /MODALITÀ COACH/); assert.match(loadSystem(false), /PRIMO RISVEGLIO/);
  assert.doesNotMatch(contestoTurno({}, ''), /Coach/);
  assert.match(contestoTurno({ coachMode: true }, ''), /Chiedigli qual è/);
  assert.match(contestoTurno({ coachMode: true, coachObiettivo: 'Python', taskBoard: [1, 2, 3] }, ''), /li fa LUI[\s\S]*non aggiungerne/);
});

test('un CSV con le colonne sballate si riconosce', () => {
  assert.match(difettoCsv('titolo,prezzo\n1,000 Places,26\n'), /riga 2 ha 3 colonne/);
  assert.equal(difettoCsv('titolo,prezzo\n"1,000 ""Places""",26\nAltro,3\n\n'), '');
  assert.equal(difettoCsv('a;b\n1,5;2,5\n'), '');
});

test('ultimo passo: prima si rilegge l\'obiettivo; "completato" a parole chiude solo se le prove ci sono', () => {
  L.inizia('R', 'Sito con ricerca', [{ testo: 'uno', tipo: 'scrittura' }, { testo: 'due', tipo: 'scrittura' }]);
  const p = L.passoAttuale('R');
  assert.equal(L.chiudiSeDetto('R', p, 'Il passo è completato.'), false);
  L.segnaProva('R', 'scritto a.txt');
  assert.equal(L.chiudiSeDetto('R', p, 'Il passo non è ancora completato.'), false);
  assert.equal(L.chiudiSeDetto('R', p, 'Lo script è già presente. Il passo è completato.'), true);
  L.segnaProva('R', 'scritto b.txt');
  assert.equal(L.chiudiSeDetto('R', L.passoAttuale('R'), 'Il passo è completato.'), false);
  assert.match(L.contestoLavoro('R'), /ULTIMO CONTROLLO[\s\S]*Sito con ricerca/);
  assert.equal(L.chiudiSeDetto('R', L.passoAttuale('R'), 'Il passo è completato.'), true);
  assert.equal(L.passoAttuale('R'), null);
  L.inizia('R', 'Sito con ricerca', [{ testo: 'uno', tipo: 'scrittura' }, { testo: 'due', tipo: 'scrittura' }]);
  for (const f of ['a', 'b']) { L.segnaProva('R', `scritto ${f}`); if (f === 'a') L.chiudiPasso('R', 'ok'); }
  assert.match(L.chiudiPasso('R', 'ok', false, { obiettivo: true }), /Sito con ricerca/);
  assert.match(L.chiudiPasso('R', 'ok', false, { obiettivo: true }), /LAVORO FINITO/);
});

test('un modello di riserva non rifà ciò che il primo ha già fatto nel turno', async () => {
  const fatte = new Map(); let volte = 0;
  const nuovo = () => senzaRipetizioni({ Append: { execute: async () => { volte++; return { ok: true, message: 'scritto' }; } } }, fatte);
  await nuovo().Append.execute({ a: 1 });
  assert.match((await nuovo().Append.execute({ a: 1 })).message, /GIÀ FATTO/);
  assert.equal(volte, 1);
});

test('il piano conserva le parole dell\'Architetto e le rimette davanti alla fine', () => {
  assert.match(L.inizia('W', 'Sito viaggi', [{ testo: 'a', tipo: 'scrittura' }, { testo: 'b', tipo: 'scrittura' }], 'fai il sito e chiedimi Reddit'), /chiedimi Reddit/);
  for (const f of ['a', 'b']) { L.segnaProva('W', `scritto ${f}`); if (f === 'a') L.chiudiPasso('W', 'ok'); }
  assert.match(L.chiudiPasso('W', 'ok', false, { obiettivo: true }), /ULTIMO CONTROLLO[\s\S]*chiedimi Reddit/); L.togliLavoro('W');
});
test('chi inventa un oggetto dell\'isola tiene lo strumento per costruirlo a ogni passo del piano', () => {
  L.inizia('Inventa', 'Un distributore di esercizi: una macchina da costruire nella Stanza di Orb', [{ testo: 'Scrivere lo script degli esercizi', tipo: 'codice' }, { testo: 'Costruire la macchina', tipo: 'codice' }], 'x'); assert.ok(L.strumentiPer('Inventa', ['Mondo', 'Esegui']).includes('Mondo'));
  L.inizia('Conta', 'Un sito per lo studio', [{ testo: 'Scrivere la pagina', tipo: 'codice' }, { testo: 'Provarla', tipo: 'web' }], 'x'); assert.ok(!L.strumentiPer('Conta', ['Mondo', 'Esegui']).includes('Mondo'));
});
