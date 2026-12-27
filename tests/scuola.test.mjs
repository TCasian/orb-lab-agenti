import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import test from 'node:test';
const d = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-scuola-')); process.env.ORB_MONDO_FILE = path.join(d, 'm.json'); process.env.ORB_STANZA_DIR = path.join(d, 'stanza');
const { SCUOLA } = await import('../src/mondo/scuola.ts'), { leggiModello, misure } = await import('../src/mondo/modelli.ts'), { Mondo } = await import('../server/mondo.ts'), { usa } = await import('../server/mondoUsi.ts');
test('gli oggetti di scuola rispettano le regole degli oggetti inventati', () => {
  assert.equal(Object.keys(SCUOLA).length, 13);
  for (const m of Object.values(SCUOLA)) { const { bozza, avvisi } = leggiModello(JSON.stringify(m)); assert.deepEqual(avvisi, [], m.nome); assert.equal(bozza.pezzi.length, m.pezzi.length, m.nome); assert.equal(bozza.anima.length, m.anima.length); assert.equal(bozza.usi.length, m.usi.length); assert.ok(misure(m.pezzi).alto < 2.2, m.nome); }
});
test('si costruiscono, si usano, e restano fuori dai modelli di chi gioca', async (t) => {
  const m = new Mondo({ batti: false }); t.after(() => m.chiudi()); const e = m.costruisci('Architetto', 'Macchina delle risposte', m.s.stanze[0].name, { x: 0, z: 0 }); assert.equal(e.ok, true, e.testo); assert.equal(Object.keys(m.s.modelli).length, 0);
  const c = m.s.stanze.flatMap((s) => s.furniture).find((f) => f.kind === 'scuola:macchina'); assert.match((await usa(m, 'Architetto', c.instanceId, 'chiedi')).testo, /54/); assert.equal(c.active, true); assert.match((await usa(m, 'Architetto', c.instanceId, 'correggi')).testo, /56/); assert.equal(c.active, false);
});
