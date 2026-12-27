process.env.ORB_SWARM_FILE = `${process.env.TMPDIR || process.env.TEMP || '/tmp'}/orb-swarm-${process.pid}.json`.replace(/\\/g, '/');
process.env.ORB_BROWSER_NASCOSTO = '1';
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import { __setSicurezza } from '../server/sicurezza.ts';
const { navigatore, hostDiProva, leggibile, fileStanza } = await import('../server/navigatore.ts');
import { elencoApprovazioni, decidiApprovazione } from '../server/approvazioni.ts';
import { makeOrbTools } from '../server/mastra/tools.ts';
import { creaAgente, istruzioniAgente, spegni, elimina } from '../server/agenti.ts';
import { listAgents } from '../agentSwarm.ts';

const numero = (t, x) => Number(t.match(new RegExp(`\\[(\\d+)\\][^\\n]*${x}`))?.[1]);
const decidi = (ok) => new Promise((fatto) => { const i = setInterval(() => { const v = elencoApprovazioni().find((x) => x.tipo === 'browser'); if (v) { clearInterval(i); decidiApprovazione(v.id, ok); fatto(v); } }, 100); });

test('il corpo di un invio si legge', () => {
  assert.equal(leggibile('a=1&b=ciao+a+tutti', 'application/x-www-form-urlencoded'), 'a: 1\nb: ciao a tutti');
  assert.match(leggibile('{"x":1}'), /"x": 1/);
});

test('gli interruttori tolgono browser e agenti, e un agente scrive solo in casa sua', async (t) => {
  t.after(() => fs.rmSync('stanza/agenti/x', { recursive: true, force: true }));
  const spenti = makeOrbTools({ navigatore: false, agenti: false });
  assert.equal(spenti.Browser, undefined); assert.equal(spenti.Agenti, undefined);
  const suoi = makeOrbTools({ agenti: false }, [], undefined, { chi: 'X', scriviSolo: 'agenti/x' });
  assert.ok(suoi.Browser); assert.equal(suoi.Agenti, undefined);
  // Quello che l'agente scrive finisce nella sua cartella, senza doverla nominare.
  const w = await suoi.Write.execute({ file_path: 'report.md', content: 'ciao' }, {});
  assert.equal(w.ok, true); assert.equal(w.path, 'agenti/x/report.md');
  assert.ok(fs.existsSync('stanza/agenti/x/report.md'));
  // Anche un percorso che nomina un altro posto viene riportato dentro la sua cartella.
  assert.equal((await suoi.Write.execute({ file_path: 'vault/diario.md', content: 'x' }, {})).path, 'agenti/x/vault/diario.md');
  // Ma i trucchi con ../ per uscire sono bloccati.
  assert.match((await suoi.Write.execute({ file_path: '../../vault/diario.md', content: 'x' }, {})).message, /esce dalla tua cartella/);
  assert.match(creaAgente({ nome: 'Orb', ruolo: 'a', carattere: 'b', cervello: 'veloce' }, 's'), /NON CREATO/);
});

test('browser: si gira liberi, si invia solo col sì', { timeout: 90_000 }, async (t) => {
  const arrivi = [];
  const srv = http.createServer((q, r) => { let b = ''; q.on('data', (c) => { b += c; }); q.on('end', () => {
    if (q.method === 'POST') arrivi.push(b);
    r.setHeader('content-type', 'text/html');
    if (q.url === '/entra') r.end('<form method=post><input type=password placeholder=chiave><button>Vai</button></form>');
    else if (q.method === 'POST') r.end('GRAZIE');
    else r.end('<title>Casa</title>Ciao<form method=post action=/c><textarea name=m placeholder=Messaggio></textarea><button>Manda</button></form><button onclick="navigator.sendBeacon(\'/b\',\'x\');fetch(\'/f\',{method:\'POST\',body:\'y\'})">Furbo</button>');
  }); });
  await new Promise((k) => srv.listen(0, '127.0.0.1', k));
  t.after(() => { navigatore.chiudi(); srv.close(); srv.closeAllConnections?.(); });
  const casa = `127.0.0.1:${srv.address().port}`;
  __setSicurezza({ approvaInvii: true, segreti: false });
  const usa = (azione, altro = {}) => navigatore.usa('Prova', { azione, ...altro });
  assert.match(await usa('apri', { url: `http://${casa}/` }), /NON APERTO/);
  hostDiProva.add(casa);
  let p = await usa('apri', { url: `http://${casa}/` });
  assert.match(p, /Ciao/);
  assert.match(await usa('clicca', { elemento: numero(p, 'Furbo') }), /FERMATO/);
  await usa('scrivi', { elemento: numero(p, 'Messaggio'), testo: 'prima prova' });
  // Cliccare il pulsante di un modulo è un invio: chiede il sì, e col no la pagina resta com'era.
  const [negato] = await Promise.all([usa('clicca', { elemento: numero(p, 'Manda') }), decidi(false)]);
  assert.match(negato, /NON INVIATO/);
  assert.equal(arrivi.length, 0);
  assert.match(await usa('leggi'), /Messaggio" = prima prova/);
  for (const ok of [false, true]) {
    p = await usa('apri', { url: `http://${casa}/` });
    await usa('scrivi', { elemento: numero(p, 'Messaggio'), testo: 'ciao vero' });
    const [esito, voce] = await Promise.all([usa('invia', { elemento: numero(p, 'Manda') }), decidi(ok)]);
    assert.match(voce.codice, /m: ciao vero/);
    assert.match(esito, ok ? /^INVIATO[\s\S]*GRAZIE/ : /NON INVIATO/);
    assert.deepEqual(arrivi, ok ? ['m=ciao+vero'] : []);
  }
  await usa('apri', { url: `http://${casa}/entra` });
  assert.match(await usa('scrivi', { elemento: 1, testo: 'x' }), /NON SCRITTO/);
  assert.match(await usa('invia', { elemento: 2 }), /NON INVIATO/);
});

test('browser: le pagine di Orb si aprono dal percorso, con gli errori, e il modulo si compila in una mossa', { timeout: 90_000 }, async (t) => {
  const dir = 'stanza/progetti/_prova sito'; fs.mkdirSync(dir, { recursive: true });
  t.after(() => { navigatore.chiudi(); fs.rmSync(dir, { recursive: true, force: true }); });
  fs.writeFileSync(`${dir}/index.html`, '<link rel=stylesheet href=s.css><h1>Sito</h1><form method=post><label>Nome <input name=n></label><label>Ora <input type=time></label><fieldset>Misura <label><input type=radio name=m>Piccola</label><label><input type=radio name=m>Grande</label></fieldset><label><input type=checkbox>Cipolla</label><button>Ordina</button></form><div id=x></div><script src="a.js"></script>');
  fs.writeFileSync(`${dir}/s.css`, 'h1{color:red}'); fs.writeFileSync(`${dir}/a.js`, "document.getElementById('x').textContent='FATTO DA JS'");
  const usa = (azione, altro = {}) => navigatore.usa('Sito', { azione, ...altro });
  let p = await usa('apri', { url: 'progetti/_prova sito/index.html' });
  assert.match(p, /FATTO DA JS/); assert.doesNotMatch(p, /ERRORI/);
  p = await usa('compila', { campi: [{ etichetta: 'Nome', testo: 'Mario' }, { etichetta: 'Ora', testo: '18:30' }, { etichetta: 'Misura', testo: 'Grande' }, { etichetta: 'Cipolla' }, { etichetta: 'Boh', testo: 'zz' }] });
  assert.match(p, /Compilati 4 campi su 5/); assert.match(p, /Nome" = Mario/); assert.match(p, /= 18:30/); assert.match(p, /Grande" \(scelto\)/); assert.match(p, /Cipolla" \(scelto\)/); assert.doesNotMatch(p, /Piccola" \(scelto\)/);
  assert.match(navigatore.inBreve('Sito'), /progetti\/_prova%20sito/);
  // L'Architetto clicca e scrive dal riquadro, ma solo dopo aver preso il controllo.
  assert.equal((await navigatore.tocca({ tipo: 'testo', testo: 'x' })).ok, false);
  await navigatore.controllo(true, 'Sito');
  assert.match(await usa('leggi'), /GUIDANDO/);
  const { punto } = (await navigatore.live('Sito', false)).azioni.find((m) => /Mario/.test(m.dettaglio ?? ''));
  for (const tipo of ['giu', 'su']) assert.equal((await navigatore.tocca({ tipo, ...punto })).ok, true);
  await navigatore.tocca({ tipo: 'tasto', tasto: 'End' }); await navigatore.tocca({ tipo: 'testo', testo: ' Rossi' });
  await navigatore.controllo(false, 'Sito');
  p = await usa('leggi'); assert.match(p, /Nome" = Mario Rossi/);
  fs.writeFileSync(`${dir}/a.js`, 'nonEsiste()'); fs.rmSync(`${dir}/s.css`);
  p = await usa('apri', { url: 'progetti/_prova sito/index.html' });
  assert.match(p, /ERRORI NELLA PAGINA/); assert.match(p, /nonEsiste is not defined/); assert.match(p, /s\.css non esiste/);
  assert.match(await usa('apri', { url: 'progetti/manca/index.html' }), /non esiste nella stanza/);
  for (const via of ['../.env', '.pacchetti/x.py', '../package.json', 'C:/Windows/win.ini']) assert.equal(fileStanza(via), null, via);
});

test('creaAgente: cervello sbagliato ripiega su veloce, e non si duplica', () => {
  const r1 = creaAgente({ nome: 'TestPignolo', ruolo: 'verifica', carattere: 'scettico', cervello: 'inesistente' }, 'prova');
  assert.match(r1, /Creato TestPignolo/);
  assert.match(creaAgente({ nome: 'TestPignolo', ruolo: 'x', carattere: 'y', cervello: 'veloce' }, 'prova'), /esiste già/);
  // spegni = pausa: l'agente resta; elimina = via del tutto.
  assert.match(spegni('TestPignolo'), /in pausa/);
  assert.ok(listAgents('prova').some((a) => a.name === 'TestPignolo'));
  assert.match(elimina('TestPignolo'), /eliminato/);
  assert.equal(listAgents('prova').some((a) => a.name === 'TestPignolo'), false);
});

test('toggle invio spento: i moduli normali partono da soli, login e pagamenti no', { timeout: 60_000 }, async (t) => {
  const arrivi = [];
  const srv = http.createServer((q, r) => { let b = ''; q.on('data', (c) => { b += c; }); q.on('end', () => {
    if (q.method === 'POST') arrivi.push(q.url + ' ' + b);
    r.setHeader('content-type', 'text/html');
    if (q.url === '/entra') r.end('<form method=post action=/login><input type=password placeholder=chiave><button>Entra</button></form>');
    else if (q.method === 'POST') r.end('FATTO');
    else r.end('<title>Z</title><form method=post action=/c><textarea name=m placeholder=Testo></textarea><button>Pubblica</button></form>');
  }); });
  await new Promise((k) => srv.listen(0, '127.0.0.1', k));
  t.after(() => { navigatore.chiudi(); srv.close(); srv.closeAllConnections?.(); });
  const casa = `127.0.0.1:${srv.address().port}`; hostDiProva.add(casa);
  __setSicurezza({ approvaInvii: false, segreti: false, accessi: false });
  const auto = (azione, altro = {}) => navigatore.usa('Watch', { azione, ...altro }, undefined, false);
  let p = await auto('apri', { url: `http://${casa}/` });
  await auto('scrivi', { elemento: numero(p, 'Testo'), testo: 'post automatico' });
  const r = await auto('invia', { elemento: numero(p, 'Pubblica') });
  assert.match(r, /^INVIATO\./);
  assert.deepEqual(arrivi, ['/c m=post+automatico']);
  // anche col toggle spento, il login resta bloccato senza mai chiedere né inviare
  await auto('apri', { url: `http://${casa}/entra` });
  assert.match(await auto('invia', { elemento: 2 }), /NON INVIATO/);
  assert.equal(arrivi.length, 1);
  // la finestra live risponde
  const v = await navigatore.live('Watch');
  assert.equal(v.attivo, true); assert.ok(v.img.length > 100); assert.ok(v.azioni.some((a) => a.azione === 'inviato'));
  assert.equal((await navigatore.live('Watch', false)).img, undefined);
  // Guida l'Architetto: Orb resta ferma e ciò che lui preme parte; poi riprende lei.
  p = await auto('apri', { url: `http://${casa}/` });
  assert.equal((await navigatore.controllo(true, 'Watch')).manuale, true);
  assert.match(await auto('leggi'), /STA GUIDANDO L'ARCHITETTO/);
  const s = navigatore.schede.get('Watch');
  await navigatore.js(s, "document.querySelector('textarea').value = 'a mano'; document.querySelector('button').click()");
  for (let i = 0; i < 30 && arrivi.length < 2; i++) await new Promise((k) => setTimeout(k, 100));
  assert.equal(arrivi[1], '/c m=a+mano');
  await navigatore.controllo(false, 'Watch');
  assert.match(await auto('leggi'), /FATTO/);
});
