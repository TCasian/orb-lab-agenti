import fs from 'fs';
import path from 'path';
import { execFile, spawn, spawnSync } from 'child_process';
import { randomUUID } from 'crypto';
import { STANZA_DIR } from './config.ts';
import { safeStanzaPath } from './stanzaFs.ts';
import { ambientePulito, fileInventory, temporanea } from './python.ts';
import { canExecute, serveApprovazione, type CapabilitySet } from './permissions.ts';
import { chiediApprovazione } from './approvazioni.ts';
import { sicurezza } from './sicurezza.ts';
import { eseguiPython } from './esecuzioni.ts';

/**
 * Tutti i linguaggi, non solo Python.
 *
 * Python e Node girano in un recinto: vedono solo la stanza e non raggiungono la rete di casa.
 * Gli altri (Bash, Go, Rust, Java, C#, PowerShell…) su Windows non si possono chiudere allo
 * stesso modo: girano con i poteri dell'Architetto. Per questo mostrano sempre cosa stanno per
 * fare e aspettano il suo sì, finché lui non toglie l'interruttore "approvaProgrammi".
 */
const TEMPO_MS = Math.max(60_000, Number(process.env.ORB_PYTHON_TIMEOUT_MS) || 600_000);
const GUARDIA = path.resolve('server', 'guardia-node.mjs');
const GIT = ['C:\\Program Files\\Git', 'C:\\Program Files (x86)\\Git'].find((p) => fs.existsSync(p)) ?? '';

type Linguaggio = { nome: string; est: string[]; recinto?: boolean; programma: () => string | null; comandi: (file: string, uscita: string) => string[][] };
const cercato = new Map<string, string | null>();
let sdk: string | undefined;
/** Dov'è un programma, o null se sul PC non c'è. */
function dove(nome: string): string | null {
  if (path.isAbsolute(nome)) return fs.existsSync(nome) ? nome : null;
  if (!cercato.has(nome)) {
    const r = spawnSync(process.platform === 'win32' ? 'where.exe' : 'which', [nome], { encoding: 'utf8', windowsHide: true });
    // Il bash di System32 è quello di WSL, che qui può non essere acceso.
    cercato.set(nome, r.status === 0 ? r.stdout.split(/\r?\n/).find((x) => x.trim() && !/\\system32\\bash/i.test(x))?.trim() ?? null : null);
  }
  return cercato.get(nome)!;
}
const semplice = (nome: string, est: string[], programma: string, args: (f: string) => string[] = (f) => [f]): Linguaggio => ({ nome, est, programma: () => dove(programma), comandi: (f) => [[dove(programma)!, ...args(f)]] });
const nodo = (f: string) => ['--permission', `--allow-fs-read=${path.join(STANZA_DIR, '*')}`, `--allow-fs-read=${path.join(temporanea(), '*')}`, `--allow-fs-read=${GUARDIA}`, `--allow-fs-write=${path.join(STANZA_DIR, '*')}`, `--allow-fs-write=${path.join(temporanea(), '*')}`, '--no-warnings', '--import', `file:///${GUARDIA.replace(/\\/g, '/')}`, ...(/\.m?ts$/.test(f) ? ['--experimental-strip-types'] : []), f];

export const LINGUAGGI: Linguaggio[] = [
  { nome: 'python', est: ['py'], recinto: true, programma: () => dove('python'), comandi: () => [] },
  { nome: 'node', est: ['js', 'mjs', 'cjs', 'ts', 'mts'], recinto: true, programma: () => process.execPath, comandi: (f) => [[process.execPath, ...nodo(f)]] },
  { nome: 'bash', est: ['sh', 'bash'], programma: () => dove(GIT ? path.join(GIT, 'bin', 'bash.exe') : 'bash'), comandi: (f) => [[dove(GIT ? path.join(GIT, 'bin', 'bash.exe') : 'bash')!, f.replace(/\\/g, '/')]] },
  semplice('powershell', ['ps1'], 'powershell', (f) => ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', f]),
  semplice('go', ['go'], 'go', (f) => ['run', f]),
  { nome: 'rust', est: ['rs'], programma: () => dove('rustc'), comandi: (f, u) => [[dove('rustc')!, f, '-o', `${u}.exe`], [`${u}.exe`]] },
  semplice('java', ['java'], 'java'),
  { nome: 'c#', est: ['cs'], programma: () => (dove('dotnet') && (sdk ??= spawnSync('dotnet', ['--list-sdks'], { encoding: 'utf8', windowsHide: true }).stdout?.trim() ?? '') ? dove('dotnet') : null), comandi: (f) => [[dove('dotnet')!, 'run', f]] },
  { nome: 'c', est: ['c'], programma: () => dove('gcc') ?? dove('clang'), comandi: (f, u) => [[(dove('gcc') ?? dove('clang'))!, f, '-o', `${u}.exe`], [`${u}.exe`]] },
  { nome: 'c++', est: ['cpp', 'cc', 'cxx'], programma: () => dove('g++') ?? dove('clang++'), comandi: (f, u) => [[(dove('g++') ?? dove('clang++'))!, f, '-o', `${u}.exe`], [`${u}.exe`]] },
  semplice('ruby', ['rb'], 'ruby'), semplice('php', ['php'], 'php'), semplice('lua', ['lua'], 'lua'), semplice('r', ['r'], 'Rscript'), semplice('julia', ['jl'], 'julia'), semplice('kotlin', ['kts'], 'kotlinc', (f) => ['-script', f]),
  semplice('perl', ['pl'], GIT ? path.join(GIT, 'usr', 'bin', 'perl.exe') : 'perl'),
];
const ALIAS: Record<string, string> = { javascript: 'node', js: 'node', typescript: 'node', ts: 'node', nodejs: 'node', py: 'python', python3: 'python', sh: 'bash', shell: 'bash', ps1: 'powershell', csharp: 'c#', cs: 'c#', dotnet: 'c#', cpp: 'c++', rs: 'rust', golang: 'go', rb: 'ruby', pl: 'perl' };
export const linguaggioDi = (nome?: string, file?: string): Linguaggio | undefined => {
  const n = String(nome ?? '').trim().toLowerCase();
  if (n) return LINGUAGGI.find((l) => l.nome === (ALIAS[n] ?? n));
  const e = path.extname(String(file ?? '')).slice(1).toLowerCase();
  return LINGUAGGI.find((l) => l.est.includes(e));
};
/**
 * Cercare i programmi uno per uno ferma il server per un paio di secondi, e con lui l'isola.
 * All'avvio si fa di lato, senza fermare niente: quando servirà la risposta sarà già pronta.
 */
export async function cercaLinguaggi(): Promise<void> {
  const chiedi = (p: string, a: string[]) => new Promise<string | null>((r) => { try { execFile(p, a, { encoding: 'utf8', windowsHide: true, timeout: 15_000 }, (e, su) => r(e ? null : String(su))); } catch { r(null); /* Windows a volte rifiuta di avviare un programma: non deve cadere tutto il server */ } });
  for (const nome of ['python', 'powershell', 'go', 'rustc', 'java', 'dotnet', 'gcc', 'clang', 'g++', 'clang++', 'ruby', 'php', 'lua', 'Rscript', 'julia', 'kotlinc', ...(GIT ? [] : ['bash', 'perl'])]) {
    if (cercato.has(nome)) continue; const su = await chiedi(process.platform === 'win32' ? 'where.exe' : 'which', [nome]);
    if (!cercato.has(nome)) cercato.set(nome, su?.split(/\r?\n/).find((x) => x.trim() && !/\\system32\\bash/i.test(x))?.trim() ?? null);
  }
  if (cercato.get('dotnet')) sdk ??= (await chiedi('dotnet', ['--list-sdks']))?.trim() ?? '';
}
let presenti: string | undefined;
/** I linguaggi che su questo PC funzionano davvero: si dicono a Orb, così non prova quelli che mancano. */
export const linguaggiPresenti = () => presenti ??= LINGUAGGI.filter((l) => l.programma()).map((l) => l.nome).join(', ');

export type EsitoProgramma = { ok: boolean; output: string; file?: string; cambiati: string[] };
/** Chiedere a un programma che versione è, o dove sta, non tocca niente: per questo non si disturba nessuno. Un comando solo, senza altro attaccato. */
export const innocuo = (comando: string) => /^(ffmpeg|ffprobe|node|npm|python3?|pip3?|git|go|rustc|cargo|java|dotnet|gcc|g\+\+|clang|ruby|php|lua|perl|magick)(\.exe)? +(-version|--version|version)$/.test(comando.trim()) && !/^(node|npm|python3?|pip3?|git|perl|ruby|lua)(\.exe)? +(-version|version)$/.test(comando.trim()) || /^(which|command -v) +[\w.+-]+$/.test(comando.trim());
const no = (output: string): EsitoProgramma => ({ ok: false, output, cambiati: [] });

function lancia([programma, ...args]: string[], cwd: string, signal?: AbortSignal): Promise<{ ok: boolean; testo: string }> {
  return new Promise((fine) => {
    if (signal?.aborted) { fine({ ok: false, testo: 'annullato prima di partire' }); return; }
    const p = spawn(programma, args, { cwd, windowsHide: true, env: ambientePulito() });
    let out = '', err = '', motivo = '';
    // Con i figli compresi: "go run" e bash ne lanciano altri, che altrimenti resterebbero accesi.
    const ferma = (perche: string) => { motivo = perche; if (process.platform === 'win32' && p.pid) spawn('taskkill', ['/pid', String(p.pid), '/t', '/f'], { windowsHide: true }); else p.kill('SIGKILL'); };
    const stop = () => ferma("fermato dall'Architetto");
    const t = setTimeout(() => ferma(`timeout dopo ${TEMPO_MS / 1000}s`), TEMPO_MS);
    signal?.addEventListener('abort', stop, { once: true });
    const metti = (a: string, c: Buffer) => (a.length > 200_000 ? a : a + c.toString());
    p.stdout.on('data', (c) => { out = metti(out, c); });
    p.stderr.on('data', (c) => { err = metti(err, c); });
    const chiudi = (ok: boolean, testa: string) => { clearTimeout(t); signal?.removeEventListener('abort', stop); fine({ ok, testo: `${testa}\nstdout:\n${out.slice(0, 15_000)}\nstderr:\n${err.slice(0, 6000)}` }); };
    p.on('error', (e) => chiudi(false, `errore=${e.message}`));
    p.on('close', (c) => chiudi(!motivo && c === 0, motivo || `exit=${c ?? 'interrotto'}`));
  });
}

function consiglio(testo: string): string {
  const manca = testo.match(/Cannot find (?:package|module) '([^'./][^']*)'/)?.[1];
  if (manca) return `\nCOSA FARE: manca una libreria. Usa Pacchetti con linguaggio "node" e nomi ["${manca.split('/').slice(0, manca.startsWith('@') ? 2 : 1).join('/')}"].`;
  if (/ERR_ACCESS_DENIED/.test(testo)) return '\nCOSA FARE: Node qui vede solo la stanza e non può avviare altri programmi. Usa percorsi dentro la stanza.';
  if (/require is not defined/.test(testo)) return '\nCOSA FARE: usa import, oppure salva il file come .cjs.';
  return '';
}

/** Esegue un file, del codice nuovo o un comando della shell, nel recinto giusto. */
export async function eseguiProgramma(cosa: { file_path?: string; linguaggio?: string; code?: string; comando?: string; cartella?: string; args?: string[] }, caps: CapabilitySet, signal?: AbortSignal, suRiuscito?: () => void): Promise<EsitoProgramma> {
  if (!canExecute('run_python', caps)) return no("AZIONE BLOCCATA: l'Architetto non permette di eseguire codice.");
  // Accesso completo: l'Architetto l'ha acceso per questo Claude. Niente recinto, niente conferme, percorsi di tutto il PC.
  const libero = caps.senzaRecinto === true, trova = (p: string) => (libero ? path.resolve(STANZA_DIR, p) : safeStanzaPath(STANZA_DIR, p));
  const cwd = cosa.cartella ? trova(cosa.cartella) : STANZA_DIR;
  if (!cwd || !fs.existsSync(cwd) || !fs.statSync(cwd).isDirectory()) return no(`NON ESEGUITO: la cartella ${cosa.cartella} non esiste${libero ? '' : ' nella stanza'}.`);

  const comando = String(cosa.comando ?? '').trim();
  const lingua = comando ? linguaggioDi('bash') : linguaggioDi(cosa.linguaggio, cosa.file_path);
  if (!lingua) return no(`NON ESEGUITO: linguaggio non riconosciuto. Qui ci sono: ${linguaggiPresenti()}.`);
  if (caps.soloRecinto && !lingua.recinto) return no(`NON ESEGUITO: stai lavorando per un ospite, qui si usano solo Python e Node dentro la cartella del progetto. Fallo con uno di quelli, o di' che non si può.`);
  if (!lingua.programma()) return no(`NON ESEGUITO: ${lingua.nome} non è installato su questo PC. Ci sono: ${linguaggiPresenti()}. Usa uno di questi, oppure chiedi all'Architetto di installarlo.`);
  if (lingua.nome === 'python' && !libero) {
    const e = await eseguiPython({ code: cosa.code, file_path: cosa.file_path, args: cosa.args }, caps, signal, undefined, suRiuscito);
    return { ok: e.ok, output: e.output, file: e.script, cambiati: e.changedFiles };
  }

  let rel = '', codice = '', esistente = false;
  if (!comando) {
    if (cosa.code?.trim()) {
      codice = cosa.code;
      rel = `progetti/prove/prova-${new Date().toISOString().replace(/[:.]/g, '-')}-${randomUUID().slice(0, 4)}.${lingua.nome === 'node' && !/^\s*import\s|\bawait\b/m.test(codice) && /\brequire\(/.test(codice) ? 'cjs' : lingua.nome === 'node' ? 'mjs' : lingua.est[0]}`;
    } else {
      const f = cosa.file_path ? trova(cosa.file_path) : null;
      if (!cosa.file_path || !f || !fs.existsSync(f) || !fs.statSync(f).isFile()) return no(`NON ESEGUITO: ${cosa.file_path ?? 'manca "file_path", "code" o "comando"'}${cosa.file_path ? ' non esiste nella stanza' : ''}.`);
      rel = path.relative(STANZA_DIR, f).replace(/\\/g, '/'); codice = fs.readFileSync(f, 'utf8'); esistente = true;
    }
  }
  const nome = comando ? 'comando' : rel;
  const full = path.resolve(STANZA_DIR, rel);
  const args = (cosa.args ?? []).map(String).slice(0, 20);

  const parti = async (s?: AbortSignal): Promise<EsitoProgramma> => {
    // Si esegue ciò che è stato mostrato: se il file è cambiato nel frattempo, il sì non vale più.
    if (esistente && (!fs.existsSync(full) || fs.readFileSync(full, 'utf8') !== codice)) return no(`NON ESEGUITO: ${rel} è cambiato dopo la richiesta.`);
    if (rel && !esistente) { fs.mkdirSync(path.dirname(full), { recursive: true }); fs.writeFileSync(full, codice, 'utf8'); }
    const prima = fileInventory(STANZA_DIR);
    const passi = comando ? [[lingua.programma()!, '-c', comando]] : (libero && lingua.recinto ? [[lingua.programma()!, full]] : lingua.comandi(full, path.join(temporanea(), `orb-${randomUUID().slice(0, 8)}`))).map((x, i, t) => (i === t.length - 1 ? [...x, ...args] : x));
    let r = { ok: false, testo: '' };
    for (const x of passi) { r = await lancia(x, cwd, s); if (!r.ok) break; }
    const dopo = fileInventory(STANZA_DIR);
    const cambiati = [...dopo.keys()].filter((n) => prima.get(n) !== dopo.get(n) && n !== rel);
    if (r.ok) suRiuscito?.();
    return { ok: r.ok, file: rel || undefined, cambiati, output: `eseguito davvero (${lingua.nome}): ${comando || rel}\nfile cambiati: ${cambiati.slice(0, 20).join(', ') || 'nessuno'}\n${r.testo}${consiglio(r.testo)}` };
  };

  if (libero || (comando && !caps.soloRecinto && innocuo(comando)) ? false : lingua.recinto ? serveApprovazione(caps) : sicurezza().approvaProgrammi) {
    const avviso = lingua.recinto ? '' : `SENZA RECINTO: ${lingua.nome} può leggere e cambiare qualunque file di questo PC, non solo la stanza. Leggilo prima di dire sì.\n\n`;
    const e = await chiediApprovazione(`${avviso}${comando ? `Cartella: ${path.relative(STANZA_DIR, cwd) || 'stanza'}\n\n${comando}` : `${codice}${args.length ? `\n\nArgomenti: ${args.join(' ')}` : ''}`}`, signal, undefined, async () => (await parti()).output, nome, { tipo: 'programma' });
    if (e.rinviata) return no(`IN LISTA, NON ANCORA ESEGUITO: ${e.motivo}. Non riproporlo: fai altro, l'esito ti arriva in un prossimo turno.${/\b(python|ffmpeg|ffprobe|moviepy)\b/i.test(comando || codice) ? ' Ma puoi farlo subito senza aspettare: Python lancialo con Esegui e file_path, e i video montali con strumenti/monta.py (from monta import monta, durata).' : ''}`);
    if (!e.ok) return no(`NON ESEGUITO: ${e.motivo}. Non riproporlo uguale.`);
  }
  return parti(signal);
}
