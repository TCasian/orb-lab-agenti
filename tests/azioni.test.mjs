import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizzaAzione, difettoScrittura } from '../server/azioni.ts';
import { compattaStato } from '../server/mastra/contesto.ts';

test('una scrittura vale anche con file_path al posto di name', () => {
  const a = normalizzaAzione({ type: 'append', content: 'x', file_path: 'vault/diario.md' });
  assert.equal(a.name, 'vault/diario.md');
  assert.equal(difettoScrittura(a), null);
  assert.equal(normalizzaAzione({ type: 'Write', path: 'a.md', text: 'b' }).content, 'b');
});
test('una scrittura senza file o vuota viene segnalata, il resto no', () => {
  assert.match(difettoScrittura(normalizzaAzione({ type: 'append', content: 'x' })), /quale file/);
  assert.match(difettoScrittura(normalizzaAzione({ type: 'write', name: 'a.md' })), /vuota/);
  assert.equal(difettoScrittura({ type: 'request', name: 'x' }), null);
});
test('Orb sa che giorno è', () => { assert.match(compattaStato({}).adesso, new RegExp(String(new Date().getFullYear()))); });
test('gli a capo scritti come testo tornano a capo veri, ma non nel codice', async () => {
  const { aCapoVeri } = await import('../server/stanzaFs.ts');
  assert.equal(aCapoVeri('vault/a.md', '# Titolo\\n\\nTesto\\n'), '# Titolo\n\nTesto\n');
  assert.equal(aCapoVeri('vault/a.md', 'riga\nusa \\n così'), 'riga\nusa \\n così');
  assert.equal(aCapoVeri('a.py', 'print("a\\nb")'), 'print("a\\nb")');
});
test('"stanza/" davanti a un percorso non crea una stanza nella stanza', async () => {
  const { safeStanzaPath } = await import('../server/stanzaFs.ts'); const path = await import('node:path');
  const r = path.resolve('stanza');
  assert.equal(safeStanzaPath(r, 'stanza/vault/a.md'), path.join(r, 'vault', 'a.md'));
  assert.equal(safeStanzaPath(r, './progetti/a.py'), path.join(r, 'progetti', 'a.py'));
  assert.equal(safeStanzaPath(r, '../fuori.txt'), null);
  assert.equal(safeStanzaPath(r, 'stanza/../../fuori.txt'), null);
});
