/**
 * npm run demo: Orb Lab senza chiavi e senza account.
 * Accende un modello recitato (demo/copione.mjs) e un'isola nuova dentro .demo/, che si rifà a ogni avvio.
 */
import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path'; import { spawn } from 'node:child_process';
import { risposta, TRAGUARDO } from './copione.mjs';
import { TRAGUARDO as FIOCCO } from './fiocchi.mjs';
import { TRAGUARDO as AULA } from './aula.mjs';
import { TRAGUARDO as VITA } from './decidono.mjs';
const fiocchi = process.argv.includes('fiocchi');
const radice = path.resolve(import.meta.dirname, '..'), D = path.join(radice, '.demo'), PORTA = Number(process.env.PORT) || 3100, PENSA_MS = Number(process.env.ORB_DEMO_PENSA_MS) || 2600, dormi = (ms) => new Promise((r) => setTimeout(r, ms));
try { fs.rmSync(D, { recursive: true, force: true, maxRetries: 3 }); } catch { console.error('La cartella .demo è in uso: chiudi l\'altra demo e riprova.'); process.exit(1); }
fs.mkdirSync(path.join(D, 'stanza'), { recursive: true });

let n = 0; const modello = http.createServer((req, res) => {
  let corpo = ''; req.on('data', (c) => { corpo += c; }); req.on('end', async () => {
    const manda = (x, stato = 200) => { res.statusCode = stato; res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(x)); };
    if (!req.url.includes('chat/completions')) return manda({ data: [{ id: 'auto' }] });
    try {
      const d = JSON.parse(corpo), r = risposta(d), base = { id: `demo-${++n}`, created: 1, model: 'demo' }, usage = { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 }, fine = r.strumento ? 'tool_calls' : 'stop'; await dormi(PENSA_MS);
      const msg = r.strumento ? { role: 'assistant', content: null, tool_calls: [{ id: `uso-${n}`, type: 'function', function: { name: r.strumento, arguments: JSON.stringify(r.dati) } }] } : { role: 'assistant', content: r.testo };
      if (!d.stream) return manda({ ...base, object: 'chat.completion', choices: [{ index: 0, message: msg, finish_reason: fine }], usage });
      res.setHeader('content-type', 'text/event-stream'); const pezzo = (delta, finish_reason, altro = {}) => res.write(`data: ${JSON.stringify({ ...base, object: 'chat.completion.chunk', choices: [{ index: 0, delta, finish_reason }], ...altro })}\n\n`);
      pezzo(msg.tool_calls ? { role: 'assistant', tool_calls: msg.tool_calls.map((t, index) => ({ index, ...t })) } : msg, null); pezzo({}, fine, { usage }); res.write('data: [DONE]\n\n'); res.end();
    } catch (e) { console.error('modello recitato:', e.message); manda({ error: { message: `400 ${e.message}` } }, 400); }
  });
});
await new Promise((r) => modello.listen(0, '127.0.0.1', r)); const M = `http://127.0.0.1:${modello.address().port}`;

const caps = { files: true, web: false, python: true, build: true, oggettiLiberi: true, agenti: true, navigatore: false, approvaPython: false };
fs.writeFileSync(path.join(D, 'vita.json'), JSON.stringify({ versione: 1, richiesta: { capabilities: caps }, istantanea: { caps, voiceOn: false, chats: [{ id: 'prima', titolo: 'Benvenuto', conChi: 'Orb', t: new Date().toISOString(), nuovi: 0, messaggi: [{ role: 'assistant', agentName: 'Orb', content: '', shown: `Questa è la demo. ${fiocchi ? 'C\'è un workflow già pronto, che fa crescere fiocchi di neve: apri **Workflow** nel menu, premi **Avvia** e scegli l\'umidità, da 0 a 100.' : 'Ho già diviso un obiettivo in tre compiti: apri **Obiettivo** nel menu e premi **Dai il via**.'}\n\nLe parole dei modelli sono scritte prima, così funziona senza chiavi. Tutto il resto è vero: gli strumenti, i file, il recinto degli script e chi controlla il lavoro.` }] }] } }));
const env = { ...process.env, ORB_DEMO: '1', ORB_FREELLM_URL: M, ORB_FREELLM_KEY: 'demo', ORB_OLLAMA_URL: 'http://127.0.0.1:9', ORB_EMBEDDING_URL: 'http://127.0.0.1:9', ANTHROPIC_API_KEY: '', OPENROUTER_API_KEY: '', GEMINI_API_KEY: '', ORB_AGENTE_PAUSA_MIN_MS: '2000', ORB_STANZA_DIR: path.join(D, 'stanza'), ORB_ISOLE_DIR: path.join(D, 'isole'), ORB_MEMORIA_DIR: path.join(D, 'memoria'), ORB_VERSIONI_DIR: path.join(D, 'versioni'), ORB_LOG_DIR: path.join(D, 'logs'), ORB_SCOPERTE_FILE: path.join(D, 'scoperte.json') };
for (const k of ['MONDO', 'VITA', 'SWARM', 'LAVORO', 'OSPITI', 'MISSIONI', 'PROGETTI', 'OBIETTIVO', 'GRUPPO', 'WORKFLOW']) env[`ORB_${k}_FILE`] = path.join(D, `${k.toLowerCase()}.json`);
const vite = spawn(process.execPath, [path.join(radice, 'node_modules/vite/bin/vite.js'), '--port', String(PORTA), '--strictPort', '--mode', 'demo'], { cwd: radice, env, stdio: ['ignore', 'ignore', 'inherit'] });
const chiudi = () => { vite.kill(); modello.close(); process.exit(0); }; process.on('SIGINT', chiudi); process.on('SIGTERM', chiudi); vite.on('exit', (c) => { console.error(`Il server si è fermato (${c}). Se la porta ${PORTA} è occupata: PORT=3200 npm run demo`); process.exit(c ?? 1); });

const B = `http://localhost:${PORTA}`, chiama = async (via, corpo) => { const r = await fetch(B + via, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Orb-Architetto': '1', Origin: B }, body: JSON.stringify(corpo) }), x = await r.json().catch(() => ({})); if (!r.ok) throw new Error(x.error ?? `errore ${r.status}`); return x; };
for (let i = 0; ; i++) { try { await fetch(B); break; } catch (e) { if (i > 240) throw e; await dormi(250); } }
const flusso = fiocchi ? await chiama('/api/workflow', { azione: 'crea', nome: 'Fiocco di neve', testo: FIOCCO }) : null; if (!fiocchi) await chiama('/api/obiettivo', { azione: 'dividi', testo: process.argv.includes('aula') ? AULA : process.argv.includes('decidono') ? VITA : TRAGUARDO });
await chiama('/api/registrazioni', { azione: 'avvia', nome: 'La demo' });
console.log(`\n  Orb Lab, demo: ${B}\n  ${fiocchi ? 'Apri "Workflow", premi "Avvia" e scegli l\'umidità.' : 'Apri "Obiettivo" e premi "Dai il via".'} Ctrl+C per fermare.\n`);
if (process.argv.includes('--subito')) await (fiocchi ? chiama('/api/workflow', { azione: 'avvia', id: flusso.id, valori: { umidità: process.env.ORB_DEMO_UMIDITA ?? '35' } }) : chiama('/api/obiettivo', { azione: 'avvia' }));
