import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawn } from 'child_process';

// Risolto all'avvio: non cambia se poi cambia la cartella di lavoro.
const GUARDIA = path.resolve('server', 'guardia.py');

/** Percorso relativo -> impronta (peso e data) di ogni file: rileggere tutto a ogni script era lento. */
export function fileInventory(root: string) {
  const result = new Map<string, string>();
  const walk = (dir: string) => {
    if (!fs.existsSync(dir)) return;
    for (const name of fs.readdirSync(dir)) {
      if (name === 'node_modules' || name === '.git' || name === '.pacchetti' || name === 'scaricati') continue;
      const full = path.join(dir, name);
      // Un file può sparire fra l'elenco e la lettura: un agente lavora nello stesso momento.
      const s = fs.statSync(full, { throwIfNoEntry: false });
      if (!s) continue;
      if (s.isDirectory()) walk(full);
      else { result.set(path.relative(root, full).replace(/\\/g, '/'), `${s.size}-${s.mtimeMs}`); }
    }
  };
  walk(root);
  return result;
}

/** Una cartella temporanea solo sua: in quella di Windows ci sono il profilo del browser di Orb e i file di altri programmi. */
export function temporanea(): string { const t = path.join(os.tmpdir(), 'orb-script'); fs.mkdirSync(t, { recursive: true }); return t; }

/** Allo script passa solo ciò che serve a Python: le chiavi API del server restano nel server. */
export function ambientePulito(): NodeJS.ProcessEnv {
  const tieni = ['PATH', 'PATHEXT', 'SYSTEMROOT', 'SYSTEMDRIVE', 'WINDIR', 'HOME', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'LANG', 'NUMBER_OF_PROCESSORS', 'PROCESSOR_ARCHITECTURE'];
  const env: NodeJS.ProcessEnv = {};
  for (const [k, v] of Object.entries(process.env)) if (tieni.includes(k.toUpperCase())) env[k] = v;
  return { ...env, TEMP: temporanea(), TMP: temporanea(), TMPDIR: temporanea(), PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1', PYTHONDONTWRITEBYTECODE: '1', MPLBACKEND: 'Agg', MPLCONFIGDIR: path.join(temporanea(), 'matplotlib') };
}

/** Esegue uno script della stanza dietro server/guardia.py. Con `signal` si può fermare. */
export function runPythonFile(file: string, cwd: string, timeoutMs: number, signal?: AbortSignal, args: string[] = []): Promise<string> {
  return new Promise((resolve) => {
    if (signal?.aborted) { resolve('annullato prima di partire'); return; }
    const child = spawn(process.platform === 'win32' ? 'python' : 'python3', [GUARDIA, file, ...args], { cwd, windowsHide: true, env: ambientePulito() });
    const ferma = () => child.kill();
    signal?.addEventListener('abort', ferma, { once: true });
    let stdout = '';
    let stderr = '';
    // Uno script che stampa all'infinito non deve riempire la memoria del server.
    const aggiungi = (prima: string, c: Buffer) => (prima.length > 200_000 ? prima : prima + c.toString());
    const timer = setTimeout(() => { child.kill(); resolve(`timeout dopo ${Math.round(timeoutMs / 1000)}s\nstdout:\n${stdout}\nstderr:\n${stderr}`); }, timeoutMs);
    child.stdout.on('data', (chunk) => { stdout = aggiungi(stdout, chunk); });
    child.stderr.on('data', (chunk) => { stderr = aggiungi(stderr, chunk); });
    child.on('close', (code) => { clearTimeout(timer); signal?.removeEventListener('abort', ferma); resolve(`${signal?.aborted ? 'fermato dall\'Architetto' : `exit=${code ?? 'interrotto'}`}\nstdout:\n${stdout.slice(0, 15000)}\nstderr:\n${stderr.slice(0, 6000)}`); });
    child.on('error', (error) => { clearTimeout(timer); resolve(`errore=${error.message}`); });
  });
}
