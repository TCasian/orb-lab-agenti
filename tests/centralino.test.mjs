import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-cen-')); process.env.ORB_MODELLI_FILE = path.join(T, 'modelli.json');
for (const k of ['ORB_FREELLM_KEY', 'GROQ_API_KEY', 'NVIDIA_API_KEY', 'GEMINI_API_KEY', 'MISTRAL_API_KEY', 'OPENROUTER_API_KEY']) delete process.env[k];
/** Tre finti servizi in uno: il percorso dice quale, `fa` decide come rispondono. */
let fa = {}; const chieste = [];
const bene = (testo, x = {}) => ({ corpo: { choices: [{ message: { role: 'assistant', content: testo, ...x } }], usage: { total_tokens: 10 } } });
const finto = http.createServer((q, r) => { let b = ''; q.on('data', (c) => { b += c; }); q.on('end', () => {
  const chi = q.url.split('/')[1], d = b ? JSON.parse(b) : {}; if (q.url.endsWith('/models')) { r.statusCode = /buona/.test(q.headers.authorization) ? 200 : 401; r.end('{}'); return; }
  chieste.push({ chi, ...d, chiave: q.headers.authorization }); const x = (fa[chi] ?? (() => bene(chi)))(d);
  if (x.muto) return; r.writeHead(x.stato ?? 200, { 'content-type': 'application/json', ...x.testate }); if (x.pezzi) { for (const p of x.pezzi) r.write(p); r.end(); } else r.end(JSON.stringify(x.corpo ?? { error: { message: x.testo } }));
}); });
await new Promise((k) => finto.listen(0, '127.0.0.1', k)); const U = `http://127.0.0.1:${finto.address().port}`;
const { FORNITORI } = await import('../server/fornitori.ts'), veri = FORNITORI.splice(0), M = (nome, forza, x = {}) => ({ nome, id: nome, forza, contesto: 100_000, ...x });
const metti = (...l) => { FORNITORI.splice(0, 99, ...l.map((x) => ({ nome: x.id, url: `${U}/${x.id}`, chiave: 'no', nota: '', ...x }))); fs.rmSync(process.env.ORB_MODELLI_FILE, { force: true }); C.__azzera(); chieste.length = 0; fa = {}; for (const x of l) if (x.chiave !== 'serve') C.accendi(x.id, true); };
const C = await import('../server/centralino.ts'), R = await import('../server/mastra/models.ts'), CB = await import('../cloudBrain.ts');
const chiedi = async (d = {}, via = '/v1/chat/completions') => { const { url, key } = await C.centralino(); return fetch(url + via, { method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: JSON.stringify({ model: 'auto', messages: [{ role: 'user', content: 'ciao' }], ...d }) }); };
const testo = async (r) => (await r.json()).choices[0].message.content;
test.after(() => { finto.close(); finto.closeAllConnections(); fs.rmSync(T, { recursive: true, force: true }); });

test('centralino: il catalogo è in ordine', () => {
  for (const f of veri) { assert.match(f.url, /^https:\/\/[^/]+.*[^/]$/); if (f.chiave === 'serve') assert.match(f.dove, /^https:/); assert.ok(f.modelli.length && f.modelli.every((m) => m.forza > 0 && m.forza <= 100)); }
  assert.equal(new Set(veri.map((f) => f.id)).size, veri.length); assert.equal(veri.find((f) => f.id === 'kilo').spento, true, 'chi conserva ciò che scrivi non si accende da solo');
});
test('centralino: senza parola d\'ordine non risponde', async () => {
  metti({ id: 'a', modelli: [M('x', 90)] }); const { url } = await C.centralino(); assert.match(url, /^http:\/\/127\.0\.0\.1:/); assert.equal((await fetch(`${url}/v1/models`)).status, 401); assert.equal(chieste.length, 0);
});
test('centralino: sceglie il più bravo; se rifiuta passa al prossimo e per un po\' non lo richiede', async () => {
  metti({ id: 'a', modelli: [M('forte', 95)] }, { id: 'b', modelli: [M('medio', 60)] }); assert.equal(await testo(await chiedi()), 'a');
  fa.a = () => ({ stato: 500, testo: 'rotto' }); const r = await chiedi(); assert.equal(r.headers.get('x-orb-modello'), 'b/medio'); assert.equal(await testo(r), 'b');
  chieste.length = 0; await chiedi(); assert.deepEqual(chieste.map((x) => x.chi), ['b']);
});
test('centralino: per nome risponde solo chi ha quel modello, anche da due servizi', async () => {
  metti({ id: 'a', modelli: [M('uno', 90), M('due', 50)] }, { id: 'b', modelli: [M('due', 40)] }); fa.a = () => ({ stato: 429, testo: 'per minute' });
  assert.equal(await testo(await chiedi({ model: 'due' })), 'b'); assert.ok(chieste.every((x) => x.model === 'due')); assert.equal((await chiedi({ model: 'tre' })).status, 404);
});
test('centralino: i limiti si contano prima, non dopo il rifiuto', async () => {
  metti({ id: 'a', modelli: [M('corto', 95, { rpm: 2, tpm: 1000 })] }, { id: 'b', rpg: 3, modelli: [M('largo', 50)] });
  await chiedi({ messages: [{ role: 'user', content: 'x'.repeat(5000) }] }); assert.equal(chieste.at(-1).chi, 'b', 'troppo lungo per a'); await chiedi(); await chiedi(); assert.deepEqual(chieste.slice(-2).map((x) => x.chi), ['a', 'a']);
  await chiedi(); await chiedi(); assert.equal(chieste.at(-1).chi, 'b'); const n = chieste.length, r = await chiedi(); assert.equal(r.status, 429); assert.match((await r.json()).error.message, /rate limit/); assert.equal(chieste.length, n, 'nessuno è stato disturbato');
});
test('centralino: dieci richieste insieme non sfondano il limite', async () => {
  metti({ id: 'a', modelli: [M('x', 95, { rpm: 3 })] }, { id: 'b', modelli: [M('y', 50)] }); await Promise.all(Array.from({ length: 10 }, () => chiedi())); assert.equal(chieste.filter((x) => x.chi === 'a').length, 3);
});
test('centralino: immagini a chi vede, strumenti a chi li sa usare', async () => {
  metti({ id: 'a', modelli: [M('cieco', 70), M('parla', 99, { soloParole: true })] }, { id: 'b', modelli: [M('occhi', 40, { vede: true })] });
  await chiedi({ messages: [{ role: 'user', content: [{ type: 'image_url', image_url: { url: 'data:x' } }] }] }); assert.equal(chieste.at(-1).model, 'occhi'); await chiedi({ tools: [{ type: 'function' }] }); assert.equal(chieste.at(-1).model, 'cieco'); await chiedi(); assert.equal(chieste.at(-1).model, 'parla');
});
test('centralino: le pause', () => {
  const ora = Date.UTC(2026, 11, 28, 12), m = M('x', 50), pausa = (id, stato, t, dopo = null) => { const f = { id, chiave: 'serve', modelli: [m] }; C.__azzera(); C.pausaPer(f, m, stato, t, dopo, ora); const q = JSON.parse(JSON.stringify(globalThis.__orbCentralino.conti)); return (q[`${id}|x`].fino - ora) / 60_000; };
  assert.equal(pausa('a', 429, 'x', '30'), 0.5); assert.equal(pausa('a', 429, 'per minute. Upgrade to Dev Tier today at'), 1.5); assert.equal(pausa('a', 429, 'requests per day'), 360); assert.equal(pausa('google', 429, 'PerDay'), 20 * 60 + 1); assert.equal(pausa('a', 404, 'not found'), 1440); assert.equal(pausa('a', 402, 'credits'), 1440);
  const f = { id: 'a', chiave: 'serve', modelli: [m] }; C.__azzera(); assert.deepEqual([0, 1, 2, 3, 4].map(() => { C.pausaPer(f, m, 500, 'x', null, ora); return (globalThis.__orbCentralino.conti['a|x'].fino - ora) / 60_000; }), [2, 10, 60, 1440, 1440]);
});
test('centralino: una richiesta sbagliata non mette in castigo nessuno, una vuota sì', async () => {
  metti({ id: 'a', modelli: [M('x', 95)] }, { id: 'b', modelli: [M('y', 50)] }); fa.a = fa.b = () => ({ stato: 400, testo: 'messages non valido' }); const r = await chiedi(); assert.equal(r.status, 400); assert.match((await r.json()).error.message, /non valido/); fa = {}; assert.equal(await testo(await chiedi()), 'a');
  fa.a = () => bene(''); assert.equal(await testo(await chiedi()), 'b'); fa = {}; assert.equal(await testo(await chiedi()), 'b');
});
test('centralino: a pezzi; se il primo è un errore si cambia, se si ferma chi chiede nessuno ha colpa', async () => {
  metti({ id: 'a', modelli: [M('x', 95)] }, { id: 'b', modelli: [M('y', 50)] }); fa.a = () => ({ pezzi: ['data: {"error":{"message":"pieno"}}\n\n'] }); fa.b = () => ({ pezzi: ['data: {"choices":[{"delta":{"content":"ci"}}]}\n\n', 'data: [DONE]\n\n'] });
  const r = await chiedi({ stream: true }); assert.equal(r.headers.get('x-orb-modello'), 'b/y'); assert.match(await r.text(), /"ci"[\s\S]*DONE/);
  metti({ id: 'a', modelli: [M('x', 95)] }); fa.a = () => ({ muto: true }); const { url, key } = await C.centralino(); await assert.rejects(fetch(`${url}/v1/chat/completions`, { method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: JSON.stringify({ messages: [] }), signal: AbortSignal.timeout(200) })); await new Promise((k) => setTimeout(k, 100)); assert.equal(C.candidati({}).length, 1);
});
test('centralino: la firma di Gemini torna indietro', async () => {
  metti({ id: 'google', modelli: [M('g', 95)] }); fa.google = () => bene('', { tool_calls: [{ id: 'c1', type: 'function', function: { name: 'Read', arguments: '{}' }, extra_content: { google: { thought_signature: 'FIRMA' } } }] }); await chiedi(); fa = {};
  await chiedi({ messages: ['c1', 'c2'].map((id) => ({ role: 'assistant', tool_calls: [{ id, type: 'function', function: { name: 'Read', arguments: '{}' } }] })) }); assert.deepEqual(chieste.at(-1).messages.map((m) => m.tool_calls[0].extra_content.google.thought_signature), ['FIRMA', 'skip_thought_signature_validator']);
});
test('centralino: le chiavi si provano, si custodiscono cifrate e non tornano alla pagina', { skip: process.platform !== 'win32', timeout: 60_000 }, async () => {
  metti({ id: 's', chiave: 'serve', prova: '/models', modelli: [M('x', 95)] }); assert.equal((await chiedi()).status, 424);
  await assert.rejects(C.mettiChiave('s', 'chiave-sbagliata-123'), /non accetta/); await assert.rejects(C.mettiChiave('s', 'corta'), /non sembra/); await C.mettiChiave('s', ' chiave-buona-12345 '); assert.equal(await testo(await chiedi()), 's'); assert.equal(chieste.at(-1).chiave, 'Bearer chiave-buona-12345');
  assert.doesNotMatch(fs.readFileSync(process.env.ORB_MODELLI_FILE, 'utf8') + JSON.stringify(C.quadro()), /chiave-buona/); C.__azzera(); assert.equal(await testo(await chiedi()), 's', 'dopo un riavvio la ritrova');
  fa.s = () => ({ stato: 401, testo: 'invalid key' }); await chiedi(); assert.equal(C.quadro().fornitori[0].rifiutata, true); C.togliChiave('s'); assert.equal(C.quadro().fornitori[0].haChiave, false);
});
test('Orb usa il centralino, a meno che ci sia un FreeLLMAPI a parte', async () => {
  metti({ id: 'a', modelli: [M('qwen3.8-27b', 80)] }); assert.equal(C.dentro(), true); const { url } = await C.centralino(); assert.deepEqual(R.catenaCloud(false), ['qwen3.8-27b', 'auto']); const m = await R.resolveModel('cloud'); assert.equal(m.model.url, `${url}/v1`); assert.equal(m.model.id, 'custom/qwen3.8-27b');
  assert.deepEqual(await CB.listCloudModels(), ['qwen3.8-27b']); C.usaDentro(false); assert.ok(R.catenaCloud(false).length > 5); await assert.rejects(R.resolveModel('cloud'), /ORB_FREELLM_KEY/); C.usaDentro(true);
});
