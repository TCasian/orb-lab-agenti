/**
 * npm run sito: dalla demo a pagine sole, che si aprono ovunque senza server. Con "-- fiocchi" fa quella del fiocco di neve, con "-- aula" la stanza di Python, con "-- oggetti" quella degli oggetti.
 * Fa girare la demo da capo, aspetta che finisca, e mette nella pagina la registrazione.
 */
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync, spawn } from 'node:child_process';
import { copri } from '../server/condivisione.ts';
const QUALE = ['fiocchi', 'aula', 'oggetti'].find((x) => process.argv.includes(x)) ?? 'auto', PAGINE = {
  auto: { esce: 'index.html', file: 'agenti/mira/pagina.html', titolo: 'Una squadra di agenti AI fa un lavoro insieme, e controlla ogni pezzo.', racconto: 'Verso metà Leo prova a leggere un file che non gli spetta, poi sbaglia un totale. Nessuno dei due errori arriva in fondo.' },
  fiocchi: { esce: 'fiocchi.html', file: 'agenti/mira/fiocco.html', titolo: 'Tre agenti fanno crescere un fiocco di neve, cella per cella.', racconto: 'La simulazione gira davvero. Al primo tentativo due bracci su sei non crescono: il controllo li misura, se ne accorge e rimanda il lavoro.' },
  aula: { esce: 'aula.html', file: 'agenti/elio/lezione.md', titolo: 'Gli agenti costruiscono una stanza per studiare Python.', racconto: 'La stanza, il professore e gli oggetti li hanno fatti loro. Toccando un oggetto parte uno script Python vero.' },
}, P = PAGINE[QUALE];
const radice = path.resolve(import.meta.dirname, '..'), D = path.join(radice, '.demo'), dormi = (ms) => new Promise((r) => setTimeout(r, ms)), PORTA = '3190';
fs.rmSync(D, { recursive: true, force: true, maxRetries: 3 }); // un giro vecchio non deve sembrare quello nuovo
if (QUALE === 'oggetti') { const f = path.join(radice, 'sito/oggetti.html'); execFileSync(process.execPath, [path.join(radice, 'server/condivisa-build.mjs'), f, 'src/oggetti.tsx'], { cwd: radice, stdio: 'inherit', env: { ...process.env, NODE_ENV: 'production' } }); fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('<meta name="robots" content="noindex" />', '').replace('%TITOLO%', 'Orb Lab: gli oggetti dell\'isola').replace('%DATI%', '{}')); console.log(`Fatto: oggetti.html, ${Math.round(fs.statSync(f).size / 1024)} KB`); process.exit(0); }
const demo = spawn(process.execPath, [path.join(radice, 'demo/avvia.mjs'), '--subito', ...(['fiocchi', 'aula'].includes(QUALE) ? [QUALE] : [])], { cwd: radice, env: { ...process.env, PORT: PORTA }, stdio: 'inherit' });
try {
  const inizio = Date.now(), leggi = () => { try { return JSON.parse(fs.readFileSync(path.join(D, 'obiettivo.json'), 'utf8')); } catch { return null; } };
  while (leggi()?.stato !== 'finito') { if (Date.now() - inizio > 240_000) throw new Error('la demo non è arrivata in fondo'); await dormi(1000); }
  await dormi(4000);
  const o = leggi(), f = fs.readdirSync(path.join(D, 'registro')).find((x) => x.endsWith('.jsonl')), righe = fs.readFileSync(path.join(D, 'registro', f), 'utf8').split('\n').filter(Boolean).map((r) => JSON.parse(r));
  // Nessun percorso di chi l'ha registrata finisce nella pagina.
  const senza = (t) => t.split(JSON.stringify(radice).slice(1, -1)).join('orb-lab').split(radice.replace(/\\/g, '/')).join('orb-lab'), { pulito } = copri(JSON.parse(senza(JSON.stringify({ titolo: P.titolo, racconto: P.racconto, file: P.file, traguardo: o.traguardo, compiti: o.compiti.map(({ titolo, chi, cosa }) => ({ titolo, chi, cosa })), righe: righe.map((r) => (typeof r.testo === 'string' && r.k === 'parola' ? { ...r, testo: r.testo.replace(/\*\*/g, '') } : r)), codice: process.env.ORB_CODICE || undefined }))));
  const uscita = path.join(radice, 'sito', P.esce); execFileSync(process.execPath, [path.join(radice, 'server/condivisa-build.mjs'), uscita, 'src/vetrina.tsx'], { cwd: radice, stdio: 'inherit', env: { ...process.env, NODE_ENV: 'production' } });
  const dati = JSON.stringify({ ...pulito, pagina: fs.readFileSync(path.join(D, 'stanza', P.file), 'utf8') }).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  fs.writeFileSync(uscita, fs.readFileSync(uscita, 'utf8').replace('<meta name="robots" content="noindex" />', '').replace('%TITOLO%', () => 'Orb Lab: agenti AI che si controllano il lavoro').replace('%DATI%', () => dati)); console.log(`Fatto: ${path.relative(radice, uscita)}, ${Math.round(fs.statSync(uscita).size / 1024)} KB`);
} finally { demo.kill(); if (process.platform === 'win32' && demo.pid) try { execFileSync('taskkill', ['/pid', String(demo.pid), '/t', '/f'], { stdio: 'ignore' }); } catch { /* era già chiusa */ } }
process.exit(0);
