// La registrazione: scrive solo ciò che cambia, non perde segreti, e si rimonta senza tempi morti.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'fs'; import os from 'os'; import path from 'path';
const D = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-reg-')); process.env.ORB_MONDO_FILE = path.join(D, 'mondo.json'); process.env.ORB_STANZA_DIR = path.join(D, 'stanza'); fs.mkdirSync(process.env.ORB_STANZA_DIR);
const R = await import('../server/registro.ts'), F = await import('../src/lab/film.ts'), A = await import('../src/lab/azioni.ts');
const m = { s: { vStanze: 1, stanze: [{ id: 'a', gridX: 0, gridZ: 0, furniture: [], builtObjects: [{ id: 'o', code: 'SEGRETO' }] }], modelli: {}, abitanti: { Orb: { id: 'Orb', stanza: 'a', x: 0, z: 0, fa: 'pensa', prossima: 9 } }, gatto: { stanza: 'a', x: 1, z: 1, fa: 'dorme', prossima: 3 }, meteo: 'sereno', ora: 'vera' } }; R.accendiRegistro({ mondo: () => m, lavoro: () => undefined }); clearInterval(globalThis.__orbRegistro);
test.after(() => fs.rmSync(D, { recursive: true, force: true }));
test('registra, chiude, rilegge a pezzi, elimina', () => {
  R.registraUso('Orb', 'Write', { file_path: 'prima.txt' }, { ok: true }, 1); assert.equal(R.elenco().registrazioni.length, 0, 'spenta non scrive niente');
  R.avvia('Prova'); assert.throws(() => R.avvia('Due'), /già registrando/); const id = R.elenco().attiva; R.fotografa(); R.fotografa();
  R.registraUso('Ada', 'Write', { file_path: 'ada/video.py', content: 'api_key = "abcdef123456789"\nsk-abcdefghijklmnopqrstuv\n' + 'a'.repeat(64) }, { ok: true, message: 'scritto' }, 12);
  R.registraUso('Ada', 'Accessi', { azione: 'usa', servizio: 'YouTube', corpo: 'password' }, { risultato: 'dato segreto' }, 5); R.registraUso('Ada', 'Esegui', { file_path: 'ada/video.py' }, { ok: false, output: 'ERRORE: manca ffmpeg' }, 5);
  let l = R.righe(id); assert.deepEqual(l.righe.map((r) => r.k), ['inizio', 'stanze', 'mondo', 'azione', 'azione', 'azione'], 'chi non cambia non si riscrive'); const testo = JSON.stringify(l.righe); for (const x of ['abcdef123456789', 'sk-abcdef', 'a'.repeat(64), 'dato segreto', 'SEGRETO', 'password']) assert.ok(!testo.includes(x), x);
  m.s.abitanti.Orb.x = 40; R.fotografa(); const dopo = R.righe(id, l.fino); assert.equal(dopo.righe.length, 1); assert.equal(dopo.righe[0].gente[0].x, 40); assert.equal(dopo.righe[0].gatto, undefined);
  assert.throws(() => R.elimina(id), /in corso/); R.ferma(); const r = R.elenco().registrazioni[0]; assert.equal(r.azioni, 3); assert.ok(r.fine >= r.inizio); assert.deepEqual(r.chi, ['Ada']); assert.throws(() => R.righe('../mondo'), /non valida/); R.elimina(id); assert.equal(R.elenco().registrazioni.length, 0); assert.equal(fs.readdirSync(path.join(D, 'registro')).filter((f) => f.endsWith('.jsonl')).length, 0);
});
test('il film salta i tempi morti e sa com\'era l\'isola a ogni istante', () => {
  const g = (x) => [{ id: 'Orb', x }], righe = [{ k: 'inizio', t: 0 }, { k: 'stanze', t: 10, rooms: [{ id: 'a' }] }, { k: 'mondo', t: 20, gente: g(0), gatto: {}, meteo: 'sereno', ora: 'vera' }, { k: 'azione', t: 1000, chi: 'Ada', cosa: 'Write', su: ['ada/x.py'] }, { k: 'azione', t: 1500, chi: 'Ada', cosa: 'Write', su: ['ada/x.py'] }, { k: 'mondo', t: 3_600_000, gente: g(90) }, { k: 'stanze', t: 3_600_100, rooms: [{ id: 'a' }, { id: 'b' }] }, { k: 'parola', t: 3_601_000, chi: 'Ada', a: 'Bea', testo: 'fatto' }, { k: 'azione', t: 3_602_000, chi: 'Ada', cosa: 'Esegui', su: ['ada/x.py'], ok: false }];
  const f = F.monta(righe); assert.ok(f.dura < 7, `dura ${f.dura}`); assert.ok(F.monta(righe, true).dura > 3500); assert.deepEqual(f.eventi.map((e) => [e.frase, e.quante, e.ok]), [['scrive ada/x.py', 2, true], ['a Bea: fatto', 1, true], ['lancia ada/x.py', 1, false]]);
  assert.equal(F.quadroA(f, 1).q.gente.get('Orb').x, 0); assert.equal(F.quadroA(f, 1).q.rooms.length, 1); assert.equal(F.quadroA(f, f.dura).q.gente.get('Orb').x, 90); assert.equal(F.quadroA(f, f.dura).q.rooms.length, 2); assert.equal(F.eventoA(f, 0), -1); assert.equal(F.eventoA(f, f.dura), 2); assert.equal(F.oraA(f, f.dura), 3_602_000);
  assert.equal(A.VOCI_AZIONI({ cosa: 'Agenti', azione: 'crea', su: ['Bea'] }).frase, "crea l'agente Bea"); assert.equal(F.monta([]).eventi.length, 0);
});
test('un video si giudica aprendolo, non leggendolo come testo', async (t) => {
  const { execFileSync } = await import('child_process'); try { execFileSync('ffprobe', ['-version'], { stdio: 'ignore' }); } catch { t.skip('manca ffmpeg'); return; }
  const { STANZA_DIR } = await import('../server/config.ts'), { descriviMedia, eMedia } = await import('../server/media.ts'), d = fs.mkdtempSync(path.join(STANZA_DIR, 'prova-media-')), rel = (f) => `${path.basename(d)}/${f}`;
  try {
    execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc=d=3:s=160x120', '-f', 'lavfi', '-i', 'sine=d=3', path.join(d, 'a.mp4')]); execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=black:d=4:s=160x120', path.join(d, 'b.mp4')]); fs.writeFileSync(path.join(d, 'c.mp4'), 'non sono un video');
    assert.match(await descriviMedia(rel('a.mp4')), /dura 3\.\d secondi, immagine 160x120 h264, audio aac/); assert.match(await descriviMedia(rel('b.mp4')), /SENZA AUDIO, schermo nero/); assert.match(await descriviMedia(rel('c.mp4')), /NON SI APRE/); assert.match(await descriviMedia('../../fuori.mp4'), /NON ESISTE/); assert.ok(eMedia('x/y.MP4') && !eMedia('a.py'));
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});
test('ciò che crea uno script conta come lavoro, i pezzi di lavorazione no', async () => {
  const { daScript } = await import('../server/agenti.ts'); assert.deepEqual(daScript([{ creati: ['agenti/ada/copertina.png', 'agenti/ada/video.mp4', 'agenti/ada/frames/0001.png', 'agenti/bea/suo.mp4', 'agenti/ada/tmp/x.wav', 'agenti\\ada\\voce.mp3'] }, {}], 'agenti/ada'), ['agenti/ada/video.mp4', 'agenti/ada/voce.mp3', 'agenti/ada/copertina.png']); assert.deepEqual(daScript([{ creati: ['output/v.mp4', 'vault/x.md', 'agenti/bea/z.mp4'] }], 'agenti/ada'), ['output/v.mp4'], 'anche nella cartella comune, mai in quella di un altro');
});
test('a chi prova con moviepy arriva lo strumento che funziona nel recinto', async () => {
  const { consiglio } = await import('../server/esecuzioni.ts'), { STANZA_DIR } = await import('../server/config.ts'), e = 'exit=1\nPermissionError: GUARDIA: non puoi avviare altri programmi'; assert.match(consiglio(e, 'import moviepy'), /strumenti\/monta\.py/); assert.ok(fs.existsSync(path.join(STANZA_DIR, 'strumenti/monta.py'))); assert.match(consiglio(e, 'import subprocess'), /non sono permessi/);
});

test('sul maxischermo va il contenuto detto a parole, mai un file grezzo tagliato', async () => {
  const { raccontato } = await import('../server/vetrina.ts'), { primaFrase } = await import('../src/mondo/regole.ts'); assert.deepEqual(raccontato('a.json', '{"nome_canale":"Misteri","video":[{"titolo":"Uno"},{"titolo":"Due"}],"vuoto":null,"ok":true}'), [['Nome canale', 'Misteri'], ['Video', 'Uno, Due'], ['Ok', 'sì']]); assert.deepEqual(raccontato('a.json', '{rotto'), []);
  assert.deepEqual(raccontato('a.md', '---\nx: 1\n---\n# Piano\n\nPrima **cosa**.\n- [Link](http://a.it) utile'), [['Piano', 'Prima cosa.'], ['', 'Link utile']]); assert.deepEqual(raccontato('a.csv', 'nome,eta\nAda,3'), [['nome', 'eta'], ['Ada', '3']]); assert.equal(primaFrase('Fare un gioco. Poi venderlo.\nRegole'), 'Fare un gioco'); assert.equal(primaFrase(''), '');
});

test('video e audio si servono a pezzi, col tipo giusto, e niente esce dalla stanza', async () => {
  const http = await import('node:http'), { pagineStanza } = await import('../server/rotte/file.ts'), { STANZA_DIR } = await import('../server/config.ts'), { tipoMedia } = await import('../src/lab/media.ts'); fs.writeFileSync(path.join(STANZA_DIR, 'v.mp4'), Buffer.from(Array.from({ length: 100 }, (_, i) => i))); fs.writeFileSync(path.join(STANZA_DIR, 'a.pdf'), 'x');
  const s = http.createServer((q, r) => pagineStanza(q, r, () => { r.statusCode = 418; r.end(); })); await new Promise((f) => s.listen(0, f)); const u = `http://localhost:${s.address().port}/stanza/`, p = (f, range) => fetch(u + f, range ? { headers: { Range: range } } : {});
  try {
    let r = await p('v.mp4'); assert.equal(r.status, 200); assert.equal(r.headers.get('content-type'), 'video/mp4'); assert.equal((await r.arrayBuffer()).byteLength, 100); r = await p('v.mp4', 'bytes=10-19'); assert.equal(r.status, 206); assert.equal(r.headers.get('content-range'), 'bytes 10-19/100'); assert.deepEqual([...new Uint8Array(await r.arrayBuffer())], [10, 11, 12, 13, 14, 15, 16, 17, 18, 19]);
    r = await p('v.mp4', 'bytes=-5'); assert.deepEqual([...new Uint8Array(await r.arrayBuffer())], [95, 96, 97, 98, 99]); assert.equal((await p('v.mp4', 'bytes=200-')).status, 416); assert.equal((await p('..%2f..%2fregistro%2findice.json')).status, 404); assert.equal((await p('a.pdf')).headers.get('content-security-policy'), null); assert.match((await p('v.mp4')).headers.get('content-security-policy'), /sandbox/);
  } finally { s.close(); }
  assert.deepEqual(['a/B.MP4', 'x.jpeg', 'y.mp3', 'z.pdf', 'q.py'].map(tipoMedia), ['video', 'foto', 'audio', 'pdf', null]);
});
