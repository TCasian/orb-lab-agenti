/**
 * Turni completi attraverso /api/orb con un modello finto: niente quote, niente rete.
 * Va lanciato in una COPIA del progetto (tocca stanza, memoria e sessione):
 *   node tests/turno-finto-check.mjs
 */
import http from 'node:http';
import fs from 'node:fs';
import { spawn } from 'node:child_process';

if (!process.cwd().includes('orb-prova')) { console.error('Solo in una copia chiamata orb-prova.'); process.exit(1); }
const PORTA = 3055, FINTO = 3999, B = `http://localhost:${PORTA}`;
const ricevute = []; let scenario = 'normale'; let chiuse = 0; let cadute = 0;
const JSON_OK = (say, extra = {}) => JSON.stringify({ say, thought: 'x', mood: 'calm', mouth: 'talk', handPose: 'auto', actions: [], wake_in_sec: 60, wake_reason: 'y', ...extra });

http.createServer((req, res) => {
  let body = ''; req.on('data', (c) => { body += c; }); req.on('end', () => {
    if (!req.url.includes('chat/completions')) { res.setHeader('content-type', 'application/json'); res.end('{"data":[{"id":"auto"}]}'); return; }
    const d = JSON.parse(body); ricevute.push(d);
    res.on('close', () => { if (!res.writableEnded) chiuse++; });
    if (scenario === 'lento') return;
    if (scenario === 'cade' && !cadute++) { res.statusCode = 503; res.end('{"error":{"message":"503 fetch failed"}}'); return; }
    if (scenario === 'cade-dopo-tool' && d.messages.at(-1).role === 'tool') { res.statusCode = 503; res.end('{"error":{"message":"503 fetch failed"}}'); return; }
    const ultimo = d.messages.at(-1); const formato = !d.tools; const fineTool = ultimo.role === 'tool';
    let msg = { role: 'assistant', content: JSON_OK(`Risposta ${ricevute.length}`) }; let fine = 'stop';
    if (scenario === 'python' && !formato && ultimo.role !== 'tool') { msg = { role: 'assistant', content: null, tool_calls: [{ id: `c${ricevute.length}`, type: 'function', function: { name: 'Esegui', arguments: JSON.stringify({ code: "print('ciao dalla stanza')" }) } }] }; fine = 'tool_calls'; }
    if (scenario === 'dip') msg.content = JSON_OK('Chiedo il terminale', { actions: [{ type: 'request', name: 'Terminale', dependencies: ['progetti/c-e.py'] }, { type: 'request', name: 'Fantasma', dependencies: ['progetti/manca.py'] }] });
    if (scenario === 'rotto-dopo-tool') { if (formato || fineTool) msg.content = '{non sono json}'; else if (ultimo.role !== 'tool') { msg = { role: 'assistant', content: null, tool_calls: [{ id: `c${ricevute.length}`, type: 'function', function: { name: 'Append', arguments: JSON.stringify({ file_path: 'vault/una-volta.md', content: 'riga\n' }) } }] }; fine = 'tool_calls'; } }
    if (scenario === 'cade-dopo-tool') { msg = { role: 'assistant', content: null, tool_calls: [{ id: `c${ricevute.length}`, type: 'function', function: { name: 'Append', arguments: JSON.stringify({ file_path: 'vault/cade.md', content: 'riga\n' }) } }] }; fine = 'tool_calls'; }
    if (d.stream) {
      res.setHeader('content-type', 'text/event-stream');
      const delta = msg.tool_calls ? { role: 'assistant', tool_calls: msg.tool_calls.map((t, index) => ({ index, ...t })) } : msg;
      res.write(`data: ${JSON.stringify({ id: 'x', object: 'chat.completion.chunk', created: 1, model: 'auto', choices: [{ index: 0, delta, finish_reason: null }] })}\n\n`);
      res.write(`data: ${JSON.stringify({ id: 'x', object: 'chat.completion.chunk', created: 1, model: 'auto', choices: [{ index: 0, delta: {}, finish_reason: fine }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } })}\n\ndata: [DONE]\n\n`); res.end();
    } else { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ id: 'x', object: 'chat.completion', created: 1, model: 'auto', choices: [{ index: 0, message: msg, finish_reason: fine }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } })); }
  });
}).listen(FINTO);

const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--port', String(PORTA), '--strictPort'], { env: { ...process.env, ORB_ATTESA_RIPROVA_MS: '300', ORB_FREELLM_URL: `http://127.0.0.1:${FINTO}`, FREELLM_API_KEY: 'finta', ORB_FREELLM_KEY: 'finta', ORB_OLLAMA_URL: 'http://127.0.0.1:1', ORB_EMBEDDING_URL: 'http://127.0.0.1:1' } });
let log = ''; vite.stdout.on('data', (c) => { log += c; }); vite.stderr.on('data', (c) => { log += c; });
const stato = { fileRealiNellaStanza: [], vault: [{ nota: 'vault/chi-sono.md', contenuto: 'x'.repeat(1500) }, { nota: 'vault/diario.md', contenuto: 'y'.repeat(1500) }], stanzaAttiva: { nome: 'prova' }, oggetti3D: [], pausaMassimaSec: 30, riempitivo: 'STATO-ENORME '.repeat(900) };
const turno = (testo, capabilities = { python: true, files: true, approvaPython: false }, signal) => fetch(`${B}/api/orb`, { method: 'POST', signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: [{ role: 'user', content: testo }], roomState: stato, experiment: '', capabilities, model: 'mastra:cloud', cloudModel: 'auto' }) }).then(async (r) => ({ status: r.status, ...(await r.json()) }));
const dormi = (ms) => new Promise((r) => setTimeout(r, ms));
const peso = (d) => JSON.stringify(d.messages).length;
let falliti = 0;
const ok = (nome, cond, info = '') => { if (!cond) falliti++; console.log(`${cond ? 'OK ' : 'NO '} ${nome} ${info}`); };

try {
  for (let i = 0; i < 80; i++) { try { await fetch(B); break; } catch { await dormi(250); } }
  const primo = await turno('ciao');
  ok('un turno risponde', primo.status === 200 && /Risposta/.test(primo.reply?.say), JSON.stringify(primo.error ?? primo.reply?.say));
  const agente = () => ricevute.at(-1);
  ok('per due chiacchiere niente strumenti', !agente().tools);
  ok('un turno semplice costa una sola richiesta', ricevute.length === 1, `${ricevute.length}`);
  const pesoPrimo = peso(agente());
  for (let i = 0; i < 7; i++) await turno(`messaggio ${i}`);
  ok('la cronologia non si gonfia', peso(agente()) < pesoPrimo + 8000, `primo ${pesoPrimo}, ottavo ${peso(agente())}`);
  ok('lo stato della stanza compare una volta sola', (JSON.stringify(agente().messages).match(/\[Stato attuale/g) ?? []).length === 1);
  ok('la conversazione precedente c\'è', /messaggio 5/.test(JSON.stringify(agente().messages)));

  fs.mkdirSync('stanza/progetti', { recursive: true }); fs.writeFileSync('stanza/progetti/c-e.py', '1');
  scenario = 'dip'; const dip = await turno('chiedi');
  ok('dipendenza presente passa, assente bloccata e segnalata', dip.reply?.actions?.[0]?.type === 'request' && dip.reply?.actions?.[1]?.type === 'none' && dip.avvisi?.length === 1, JSON.stringify(dip.avvisi));

  scenario = 'rotto-dopo-tool'; const rotto = await turno('scrivi');
  ok('formato rotto dopo un tool: la scrittura avviene una volta', fs.existsSync('stanza/vault/una-volta.md') && fs.readFileSync('stanza/vault/una-volta.md', 'utf8') === 'riga\n', rotto.reply?.say);

  for (const [si, atteso] of [[true, /ciao dalla stanza/], [false, /NON ESEGUITO/]]) {
    scenario = 'python'; const p = turno('usa python', { python: true, files: true });
    let voce; for (let i = 0; i < 60 && !voce; i++) { await dormi(200); voce = (await fetch(`${B}/api/approvazioni`).then((r) => r.json())).inAttesa[0]; }
    const senza = await fetch(`${B}/api/approvazioni`, { method: 'POST', body: JSON.stringify({ id: voce?.id, ok: true }) });
    await fetch(`${B}/api/approvazioni`, { method: 'POST', headers: { Origin: B, 'X-Orb-Architetto': '1' }, body: JSON.stringify({ id: voce?.id, ok: si }) });
    const r = await p; ok(`script ${si ? 'approvato: parte' : 'rifiutato: non parte'}`, senza.status === 403 && atteso.test(JSON.stringify(r.steps)));
  }

  scenario = 'lento'; const c = new AbortController(); const appeso = turno('aspetta', undefined, c.signal).catch((e) => e.name);
  await dormi(1500); c.abort(); await appeso; scenario = 'normale';
  const t0 = Date.now(); const dopo = await turno('ci sei?');
  ok('dopo lo stop il turno seguente parte subito', dopo.status === 200 && Date.now() - t0 < 8000, `${Date.now() - t0} ms`);
  ok('lo stop chiude la richiesta al modello', chiuse > 0);

  scenario = 'cade'; const primaCade = ricevute.length; const caduto = await turno('riprova');
  ok('rete caduta: si ritenta la chiamata, non il turno', caduto.status === 200 && ricevute.length === primaCade + 2, `${ricevute.length - primaCade} richieste, ${JSON.stringify(caduto.error ?? caduto.reply?.say)}`);
  scenario = 'cade-dopo-tool'; cadute = 0; const primaTool = ricevute.length; const dopoTool = await turno('scrivi e cadi');
  ok('caduta dopo una scrittura: il turno NON si ripete', fs.readFileSync('stanza/vault/cade.md', 'utf8') === 'riga\n', `stato ${dopoTool.status}, ${ricevute.length - primaTool} richieste`);
  scenario = 'normale';

  const estraneo = await fetch(`${B}/api/reset`, { method: 'POST', headers: { Origin: 'https://sito-estraneo.example' } });
  ok('un altro sito non può comandare Orb', estraneo.status === 403);
  const paga = await fetch(`${B}/api/wallet/send`, { method: 'POST', body: '{}' });
  ok('pagamento senza la pagina: rifiutato', paga.status === 403);

  await fetch(`${B}/api/memory`, { method: 'POST', headers: { Origin: B, 'X-Orb-Architetto': '1' }, body: JSON.stringify({ contenuto: 'un ricordo vecchio' }) });
  const prima = await fetch(`${B}/api/memory`).then((r) => r.text());
  const nuova = await fetch(`${B}/api/sessione/nuova`, { method: 'POST', headers: { Origin: B, 'X-Orb-Architetto': '1' } }).then((r) => r.json());
  const poi = await fetch(`${B}/api/memory`).then((r) => r.text());
  ok('nuova vita svuota la memoria e la archivia', !nuova.error && /ricordo vecchio/.test(prima) && !/ricordo vecchio/.test(poi) && fs.readdirSync('archivio').some((d) => d.endsWith('-mente') && fs.existsSync(`archivio/${d}/orb-memory.db`)), `${prima.length} -> ${poi.length}`);
} catch (e) { falliti++; console.log('ERRORE', e); }
if (falliti) console.log(log.slice(-2500));
console.log(falliti ? `FALLITI: ${falliti}` : 'TUTTO OK');
vite.kill(); process.exit(falliti ? 1 : 0);
