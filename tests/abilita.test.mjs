// Le abilità: una cartella trascinata diventa qualcosa che gli agenti sanno fare, se è accesa.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'fs'; import os from 'os'; import path from 'path';
const D = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-ab-')); process.env.ORB_ABILITA_FILE = path.join(D, 'abilita.json'); process.env.ORB_STANZA_DIR = path.join(D, 'stanza'); fs.mkdirSync(process.env.ORB_STANZA_DIR);
const A = await import('../server/abilita.ts'), C = await import('../src/lab/cartelle.ts'), b = (t) => Buffer.from(t).toString('base64'), S = process.env.ORB_STANZA_DIR; test.after(() => fs.rmSync(D, { recursive: true, force: true }));
const MD = '---\nname: Grafica Animata\ndescription: >\n  Video e animazioni\n  come codice.\nmetadata:\n  author: x\n---\n\n# Titolo\n\nCorpo';
test('si mette, si legge, si spegne, si toglie', () => {
  const a = A.metti({ nome: 'cartella', file: [{ p: 'SKILL.md', d: b(MD) }, { p: 'references/colori.md', d: b('blu') }] }); assert.deepEqual([a.id, a.nome, a.descrizione, a.accesa, a.file], ['grafica-animata', 'Grafica Animata', 'Video e animazioni come codice.', true, 2]); assert.equal(fs.readFileSync(path.join(S, 'abilita/grafica-animata/references/colori.md'), 'utf8'), 'blu');
  assert.match(A.abilitaInBreve(), /Grafica Animata: .*abilita\/grafica-animata\/SKILL\.md/); assert.match(A.abilitaPer('Architetto: usa grafica animata per il lancio'), /SKILL\.md/); assert.equal(A.abilitaPer('ciao, come va?'), ''); A.accendi(a.id, false); assert.equal(A.abilitaInBreve(), ''); assert.equal(A.abilitaPer('usa grafica animata'), '');
  A.metti({ nome: 'x', file: [{ p: 'SKILL.md', d: b(MD.replace('Corpo', 'Nuovo')) }] }); assert.equal(A.abilita().length, 1); assert.equal(A.abilita()[0].accesa, false, 'aggiornarla non la riaccende'); assert.ok(!fs.existsSync(path.join(S, 'abilita/grafica-animata/references')), 'i file vecchi non restano'); A.togli(a.id); assert.equal(A.abilita().length, 0); assert.ok(!fs.existsSync(path.join(S, 'abilita/grafica-animata')));
});
test('niente esce dalla sua cartella, e senza istruzioni non è un\'abilità', () => {
  for (const p of ['../fuori.md', 'a/../../b.md', 'C:/x.md', 'a//b.md']) assert.throws(() => A.metti({ nome: 'x', file: [{ p: 'SKILL.md', d: b(MD) }, { p, d: b('x') }] }), /non valido/, p); assert.throws(() => A.metti({ nome: 'x', file: [{ p: 'a.py', d: b('x') }] }), /SKILL\.md/); assert.throws(() => A.metti({ file: [] }), /vuota/); assert.equal(fs.readdirSync(D).sort().join(), 'abilita.json,stanza');
  const r = A.metti({ nome: 'Note', file: [{ p: 'README.md', d: b('# Le mie note\n\nCome scrivo.') }] }); assert.deepEqual([r.nome, r.descrizione], ['Le mie note', 'Come scrivo.']); A.togli(r.id);
});
test('di un repository si prendono solo le abilità', () => {
  const v = (l) => l.map((p) => ({ p, f: async () => null })), g = C.dividi(v(['repo/README.md', 'repo/skills/uno/SKILL.md', 'repo/skills/uno/ref/a.md', 'repo/skills/due/SKILL.md', 'repo/site/x.js'])); assert.deepEqual(g.map((x) => [x.nome, x.voci.map((y) => y.p)]), [['uno', ['SKILL.md', 'ref/a.md']], ['due', ['SKILL.md']]]);
  assert.deepEqual(C.dividi(v(['mia/guida.md', 'mia/x/b.txt'])).map((x) => [x.nome, x.voci.length]), [['mia', 2]]); assert.equal(C.dividi(v(['solo.md'])).length, 0); assert.equal(C.dividi(v(['s/SKILL.md', 's/esempi/altro/SKILL.md'])).length, 1);
});
