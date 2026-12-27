import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { fileInventory, runPythonFile } from '../server/python.ts';

// Tutto avviene in una cartella temporanea: la memoria vera di orb non viene toccata.
const original = process.cwd();
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-test-'));
process.chdir(tmp);
// Un database del vecchio schema, come quello di chi aggiorna.
fs.mkdirSync('libreria/memoria', { recursive: true });
const vecchio = new Database('libreria/memoria/orb-memory.db');
vecchio.exec("CREATE TABLE memories(id INTEGER PRIMARY KEY, kind TEXT, content TEXT, source TEXT, confidence REAL, created_at TEXT, embedding TEXT, status TEXT); CREATE TABLE claims(id INTEGER); CREATE VIRTUAL TABLE memory_search USING fts5(kind, content, source, status, content=memories, content_rowid=id); INSERT INTO memories VALUES(1,'turno','registro','x',0,'2026-01-01',NULL,'x'),(2,'preferenza','ama il tè','Orb',1,'2026-01-01',NULL,'x')");
vecchio.close();
const memory = await import('../server/sharedMemory.ts');
after(() => {
  process.chdir(original);
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* il db resta aperto su Windows */ }
});

test('dal vecchio schema restano solo i ricordi veri, e una copia intera va in archivio', () => {
  assert.deepEqual(memory.elencoRicordi().map((r) => [r.argomento, r.contenuto]), [['preferenza', 'ama il tè']]);
  assert.equal(fs.readdirSync('archivio/copie-memoria').length, 1);
  assert.deepEqual(memory.elencoCopie(), []); // quella copia non è ripristinabile, quindi non si propone
});

test('i file creati e modificati da Python vengono rilevati', async () => {
  const room = path.join(tmp, 'stanza');
  fs.mkdirSync(room);
  fs.writeFileSync(path.join(room, 'vecchio.txt'), 'a');
  const script = path.join(room, 'crea.py');
  fs.writeFileSync(script, "open('nuovo.txt','w').write('x')\nopen('vecchio.txt','w').write('b')\n");
  const before = fileInventory(room);
  const output = await runPythonFile(script, room, 30_000);
  const changed = [...fileInventory(room)].filter(([name, hash]) => before.get(name) !== hash).map(([name]) => name);
  assert.match(output, /^exit=0/);
  assert.deepEqual(changed.sort(), ['nuovo.txt', 'vecchio.txt']);
});

test('uno script Python troppo lento va in timeout', async () => {
  const script = path.join(tmp, 'lento.py');
  fs.writeFileSync(script, 'import time\ntime.sleep(20)\n');
  assert.match(await runPythonFile(script, tmp, 1000), /^timeout dopo 1s/);
});
