import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { runPythonFile } from '../server/python.ts';
import { chiediApprovazione, elencoApprovazioni, decidiApprovazione, prendiEsiti } from '../server/approvazioni.ts';
import { conTetto } from '../server/mastra/models.ts';
import { makeOrbTools } from '../server/mastra/tools.ts';
import { origineEstranea, daPaginaArchitetto } from '../server/http.ts';
import { eseguiPython } from '../server/esecuzioni.ts';
import { TurnoAnnullato } from '../server/annulla.ts';

const stanza = path.resolve('stanza');
const dir = path.join(stanza, '_prova_sicurezza');
test.before(() => fs.mkdirSync(dir, { recursive: true }));
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));

let n = 0;
const py = (codice, ms = 60_000, signal) => {
  const file = path.join(dir, `p${n++}.py`);
  fs.writeFileSync(file, codice, 'utf8');
  return runPythonFile(file, stanza, ms, signal);
};

test('la guardia lascia lavorare nella stanza, con librerie e accenti', async () => {
  const out = await py("import json, asyncio, sqlite3\nopen('_prova_sicurezza/a.txt','w').write('perché')\nprint(open('_prova_sicurezza/a.txt').read())\nasync def f(): return 7\nprint(asyncio.run(f()))\nprint(sqlite3.connect(':memory:').execute('select 5').fetchone())");
  assert.match(out, /exit=0/);
  assert.match(out, /perché/);
  assert.match(out, /7/);
});

// L'esca sta fuori dalla stanza: se la guardia fallisse, i test toccano solo lei.
const esca = path.resolve('_esca_guardia.txt');
test.before(() => fs.writeFileSync(esca, 'esca'));
test.after(() => fs.rmSync(esca, { force: true }));
for (const [nome, codice] of [
  ['leggere fuori dalla stanza', "open('../_esca_guardia.txt').read()"],
  ['leggere con os.open', "import os; os.open('../_esca_guardia.txt', os.O_RDONLY)"],
  ['scrivere fuori dalla stanza', "open('../_esca_guardia.txt','w')"],
  ['cancellare fuori dalla stanza', "import os; os.remove('../_esca_guardia.txt')"],
  ['spostare da fuori', "import os; os.rename('../_esca_guardia.txt','_prova_sicurezza/x.txt')"],
  ['avviare un programma', "import subprocess; subprocess.run(['whoami'])"],
  ['usare os.system', "import os; os.system('whoami')"],
  ['parlare con Orb', "import urllib.request; urllib.request.urlopen('http://localhost:3000/')"],
  ['parlare con Orb per IP', "import socket; socket.create_connection(('127.0.0.1',3000),2)"],
]) test(`la guardia impedisce di ${nome}`, async () => { assert.match(await py(codice), /GUARDIA/); });

test('le chiavi API non arrivano allo script', async () => {
  process.env.ORB_PROVA_API_KEY = 'segreto-finto';
  const out = await py('import os; print("ORB_PROVA_API_KEY" in os.environ)');
  assert.match(out, /False/);
});

test('lo stop ferma uno script in corso', async () => {
  const c = new AbortController();
  const inizio = Date.now();
  setTimeout(() => c.abort(), 1500);
  await py('import time; time.sleep(40)', 60_000, c.signal);
  assert.ok(Date.now() - inizio < 10_000);
});

test('approvazione: sì, no, scadenza e stop', async () => {
  const si = chiediApprovazione('x');
  decidiApprovazione(elencoApprovazioni()[0].id, true);
  assert.equal((await si).ok, true);
  const no = chiediApprovazione('x');
  decidiApprovazione(elencoApprovazioni()[0].id, false);
  assert.equal((await no).ok, false);
  assert.equal((await chiediApprovazione('x', undefined, 20)).ok, false);
  const c = new AbortController();
  const fermata = chiediApprovazione('x', c.signal);
  c.abort();
  assert.equal((await fermata).ok, false);
  assert.equal(elencoApprovazioni().length, 0);
});

test('Esegui aspetta il sì, e se rifiutato non esegue', async () => {
  const { Esegui } = makeOrbTools({}, []);
  const p = Esegui.execute({ code: "open('_prova_sicurezza/eseguito.txt','w').write('x')" }, {});
  await new Promise((r) => setTimeout(r, 50));
  decidiApprovazione(elencoApprovazioni()[0].id, false);
  assert.equal((await p).ok, false);
  assert.equal(fs.existsSync(path.join(dir, 'eseguito.txt')), false);
});

test('conTetto annulla davvero il lavoro, allo scadere e allo stop', async () => {
  let fermati = 0;
  const lavoro = (s) => new Promise(() => s.addEventListener('abort', () => { fermati++; }));
  await assert.rejects(conTetto(lavoro, 100, 'prova'), /superati/);
  const c = new AbortController();
  setTimeout(() => c.abort(), 50);
  await assert.rejects(conTetto(lavoro, 10_000, 'prova', c.signal), TurnoAnnullato);
  assert.equal(fermati, 2);
});

test("solo la pagina dell'Architetto può approvare e pagare", () => {
  const req = (headers) => ({ headers: { host: 'localhost:3000', ...headers } });
  assert.equal(origineEstranea(req({ origin: 'https://sito-estraneo.example' })), true);
  assert.equal(origineEstranea(req({ origin: 'null' })), true);
  assert.equal(origineEstranea(req({ origin: 'http://localhost:3000' })), false);
  assert.equal(daPaginaArchitetto(req({})), false);
  assert.equal(daPaginaArchitetto(req({ origin: 'http://localhost:3000', 'x-orb-architetto': '1' })), true);
});

test("se l'Architetto non c'è Orb prosegue, e l'esito arriva quando approva", async () => {
  prendiEsiti();
  fs.writeFileSync(path.join(dir, 'esiste.py'), "print('partito davvero')");
  const cosa = { file_path: '_prova_sicurezza/esiste.py' };
  const primo = await eseguiPython(cosa, {}, undefined, 20);
  assert.match(primo.output, /IN LISTA/);
  assert.match((await eseguiPython(cosa, {}, undefined, 20)).output, /già in lista/);
  assert.equal(elencoApprovazioni().length, 1);
  decidiApprovazione(elencoApprovazioni()[0].id, true);
  let esiti = [];
  for (let i = 0; i < 60 && !esiti.length; i++) { await new Promise((r) => setTimeout(r, 200)); esiti = prendiEsiti(); }
  assert.match(esiti[0], /partito davvero/);
  assert.doesNotMatch(esiti[0], /SIMULAZIONE/);
});
test("un file cambiato dopo la richiesta non parte", async () => {
  prendiEsiti();
  const f = path.join(dir, 'cambia.py'); fs.writeFileSync(f, "print('a')");
  await eseguiPython({ file_path: '_prova_sicurezza/cambia.py' }, {}, undefined, 20);
  fs.writeFileSync(f, "print('altro')");
  decidiApprovazione(elencoApprovazioni()[0].id, true);
  await new Promise((r) => setTimeout(r, 300));
  assert.match(prendiEsiti()[0], /è cambiato/);
});
test('uno script che non legge fonti viene dichiarato tale', async (t) => {
  // Gli script di prova finiscono nella stanza vera: si tolgono, o Orb li trova e li crede suoi.
  const corse = 'stanza/progetti/python-runs';
  const elenco = () => (fs.existsSync(corse) ? fs.readdirSync(corse) : []);
  const prima = new Set(elenco());
  t.after(() => { for (const f of elenco()) if (!prima.has(f) && /light|_prova_sicurezza|len\(os\.listdir/.test(fs.readFileSync(corse + '/' + f, 'utf8'))) fs.rmSync(corse + '/' + f); });
  const caps = { approvaPython: false };
  assert.match((await eseguiPython({ code: "print({'light': 0.64})" }, caps)).output, /non legge nessuna fonte/);
  assert.match((await eseguiPython({ code: "open('_prova_sicurezza/l.txt','a').write('0.64')\nprint(1)" }, caps)).output, /non legge nessuna fonte/);
  assert.doesNotMatch((await eseguiPython({ code: "import os\nprint(len(os.listdir('.')))" }, caps)).output, /non legge/);
});
