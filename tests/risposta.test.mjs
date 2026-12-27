import test from 'node:test';
import assert from 'node:assert/strict';
import { leggiRisposta } from '../server/mastra/leggiRisposta.ts';
import { compattaStato, contestoTurno } from '../server/mastra/contesto.ts';
import { catenaCloud, OPENROUTER_PREFERITI, resolveModel, riservaPer } from '../server/mastra/models.ts';

test('il JSON si legge anche con testo attorno, think e umore inventato', () => {
  const r = leggiRisposta('<think>boh {</think>Ecco:\n```json\n{"say":"ciao","mood":"feroce","actions":[{"type":"build","name":"cubo","parts":[1]}]}\n```');
  assert.equal(r.say, 'ciao');
  assert.equal(r.mood, undefined);
  assert.deepEqual(r.actions[0].parts, [1]);
});
test("un'azione nuda diventa una risposta completa", () => {
  const r = leggiRisposta('{"type":"write","name":"vault/a.md","content":"x"}');
  assert.equal(r.actions[0].name, 'vault/a.md');
  assert.match(r.say, /write/);
});
test('testo senza JSON o JSON rotto danno null', () => {
  assert.equal(leggiRisposta('ciao Architetto'), null);
  assert.equal(leggiRisposta('{"say":"cia'), null);
});
test('lo stato compatto tiene i fatti e toglie il vuoto', () => {
  const s = compattaStato({ stanzaAttiva: { nome: 'Studio' }, mobili: [{ tipo: 'desk', x: 86.4, z: -116 }], oggetti3D: [{ nome: 'Totem', x: 40, z: 9, tuo: true }], vault: [{ nota: 'vault/diario.md', contenuto: `${'a'.repeat(900)}FINE` }], fileRealiNellaStanza: ['vault/diario.md', 'progetti/python-runs/a.py'], funzioni: { pythonERete: 'BLOCCATA dall’Architetto', rifiutate: ['Terminale'], regolaRichieste: 'non riproporre' }, novita: ['nuovo'] });
  assert.equal(s.mobili, undefined);
  assert.deepEqual(s.oggetti3D, ['Totem']); // niente coordinate: la stanza è solo lo sfondo
  assert.match(s.vault[0].contenuto, /FINE$/);
  assert.deepEqual(s.file, ['vault/diario.md']);
  assert.equal(s.permessi.codice, 'bloccato');
  assert.equal(s.regolaRichieste, 'non riproporre');
  assert.ok(contestoTurno({}, '').length < 3600);
});
test('OpenRouter: gratis di default e ripiego solo quando serve', async () => {
  process.env.OPENROUTER_API_KEY ||= 'finta';
  const nomi = [];
  let ora = await resolveModel('openrouter');
  while (ora) { nomi.push(ora.model.id.replace(/^openrouter\//, '')); ora = await riservaPer(ora, new Error('429')); }
  assert.deepEqual(nomi, OPENROUTER_PREFERITI);
  assert.equal(nomi.at(-1), 'openrouter/free');
  const mano = await resolveModel('openrouter', { openRouterModel: 'recursive/flint-v1.1:free' });
  assert.equal(await riservaPer(mano, new Error('risposta strana')), null);
  assert.equal(await riservaPer(mano, new Error('Rate limit exceeded: free-models-per-day')), null);
  // Tutti occupati: si va dritti al router invece di riprovarli.
  assert.equal((await resolveModel('openrouter')).model.id, 'openrouter/openrouter/free');
});
test('FreeLLM: i lite per i risvegli, i forti per chi scrive, auto in fondo', async () => {
  process.env.ORB_FREELLM_KEY ||= 'finta';
  assert.match(catenaCloud(true)[0], /super/); // il migliore sempre davanti
  assert.doesNotMatch(catenaCloud(false)[0], /lite/);
  assert.equal(new Set(catenaCloud(false)).size, catenaCloud(true).length);
  assert.equal(catenaCloud(true).at(-1), 'auto');
});
