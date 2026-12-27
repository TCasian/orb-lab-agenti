import fs from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
import { STANZA_DIR } from './config.ts';
import { safeStanzaPath } from './stanzaFs.ts';
import { fileInventory, runPythonFile } from './python.ts';
import { canExecute, serveApprovazione, type CapabilitySet } from './permissions.ts';
import { chiediApprovazione } from './approvazioni.ts';
import { nomePacchetto } from './pacchetti.ts';

const PYTHON_TIMEOUT_MS = Math.max(60_000, Number(process.env.ORB_PYTHON_TIMEOUT_MS) || 600_000);

export type EsitoPython = { ok: boolean; script?: string; changedFiles: string[]; output: string };
const no = (output: string): EsitoPython => ({ ok: false, changedFiles: [], output });

/** Cosa fare davanti agli errori più comuni: detto subito, invece di lasciarlo indovinare. */
/** Lo strumento per i video, pronto in stanza: monta mp4 da dentro il recinto. */
function portaMonta(): string {
  const da = path.resolve('server', 'strumenti', 'monta.py'), a = path.resolve(STANZA_DIR, 'strumenti', 'monta.py');
  try { fs.mkdirSync(path.dirname(a), { recursive: true }); if (!fs.existsSync(a)) fs.copyFileSync(da, a); } catch { return 'Usa la libreria av (PyAV), che scrive mp4 senza avviare programmi.'; }
  return "È già pronto strumenti/monta.py, che monta mp4 con voce, musica, zoom e dissolvenze senza avviare niente. Leggi le prime righe, poi: import sys; sys.path.append('strumenti'); from monta import durata, monta; monta([('scena1.png', 4), ('scena2.png', 6)], 'agenti/tuo/video.mp4', voce='voce.mp3'). Una scena può anche essere una funzione f(t) che dà un'immagine Pillow: così animi. I sottotitoli disegnali con Pillow sulle immagini. Togli moviepy, subprocess, ffmpeg e ffprobe dallo script.";
}
export function consiglio(output: string, codice = ''): string {
  const manca = output.match(/ModuleNotFoundError: No module named '([\w.]+)'/)?.[1]?.split('.')[0];
  if (manca && /^(strumenti|monta)$/.test(manca)) return `\nCOSA FARE: non è una libreria da installare, è il file strumenti/monta.py. In cima allo script scrivi: import sys; sys.path.append('strumenti'); from monta import durata, monta`;
  if (manca) return `\nCOSA FARE: manca una libreria. Usa Pacchetti con nomi ["${nomePacchetto(manca)}"], oppure riscrivi lo script con la libreria standard.`;
  if (/GUARDIA: (non puoi avviare altri programmi|libreria di sistema)/.test(output) && /moviepy|ffmpeg|ffprobe|imageio|pydub/i.test(codice)) return `\nCOSA FARE: qui gli script non avviano ffmpeg, e moviepy lo fa da sé. ${portaMonta()}`;
  if (/GUARDIA: non puoi avviare altri programmi/.test(output)) return '\nCOSA FARE: subprocess e os.system non sono permessi. Per le librerie usa Pacchetti, per GitHub usa GitHub.';
  if (/GUARDIA: (scrittura|lettura) fuori/.test(output)) return '\nCOSA FARE: usa solo percorsi relativi dentro la stanza.';
  if (/^timeout/.test(output)) return '\nCOSA FARE: lo script non finiva. Limita i cicli e metti un timeout alle richieste di rete.';
  const riga = /^exit=(?!0\b)/.test(output) && output.trim().split('\n').filter((l) => /^\w*(Error|Exception)\b|^\w+Error:/.test(l.trim())).at(-1);
  return riga ? `\nCOSA FARE: l'errore è "${riga.trim().slice(0, 200)}". Correggi quel punto con Edit e rilancia.` : '';
}

/**
 * L'unico posto da cui parte il Python scritto da Orb, per tutti i cervelli.
 * Accetta codice nuovo oppure un file .py che esiste già nella stanza.
 */
export async function eseguiPython(cosa: { code?: string; file_path?: string; args?: string[] }, caps: CapabilitySet, signal?: AbortSignal, attesaMs?: number, suRiuscito?: () => void): Promise<EsitoPython> {
  if (!canExecute('run_python', caps)) return no(`AZIONE BLOCCATA: "run_python" non autorizzata dall'Architetto.`);
  let rel: string;
  let codice: string;
  let esistente: string | null = null;
  if (cosa.file_path && !cosa.code?.trim()) {
    esistente = safeStanzaPath(STANZA_DIR, cosa.file_path);
    if (!esistente || !esistente.endsWith('.py') || !fs.existsSync(esistente)) return no(`PYTHON FALLITO: ${cosa.file_path} non è un file .py della stanza.`);
    rel = path.relative(STANZA_DIR, esistente).replace(/\\/g, '/');
    codice = fs.readFileSync(esistente, 'utf8');
  } else {
    codice = String(cosa.code ?? '');
    rel = `progetti/python-runs/run-${new Date().toISOString().replace(/[:.]/g, '-')}-${randomUUID().slice(0, 6)}.py`;
  }
  if (!codice.trim()) return no('PYTHON FALLITO: codice vuoto.');
  const args = (cosa.args ?? []).map(String).slice(0, 20);

  // Codice preso da internet: se si chiede, l'Architetto deve sapere che non l'ha scritto Orb.
  const scaricato = /(^|\/)scaricati\//.test(rel) || /scaricati/.test(codice);

  const parti = async (s?: AbortSignal): Promise<EsitoPython> => {
    // Si esegue ciò che è stato mostrato: se il file è cambiato nel frattempo, l'approvazione non vale più.
    if (esistente && (!fs.existsSync(esistente) || fs.readFileSync(esistente, 'utf8') !== codice)) return no(`SCRIPT NON ESEGUITO: ${rel} è cambiato dopo la richiesta.`);
    const file = esistente ?? path.resolve(STANZA_DIR, rel);
    if (!esistente) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, codice, 'utf8'); }
    const prima = fileInventory(STANZA_DIR);
    const output = await runPythonFile(file, STANZA_DIR, PYTHON_TIMEOUT_MS, s, args);
    const dopo = fileInventory(STANZA_DIR);
    const changedFiles = [...dopo.keys()].filter((n) => prima.get(n) !== dopo.get(n));
    // Uno script che non legge niente non può misurare niente: i suoi numeri li ha scritti Orb.
    const senzaFonti = !/\b(open|urlopen|requests|urllib|http|socket|sqlite3|listdir|scandir|walk|glob|stat|getsize|exists|iterdir|read_text|read_csv|input)\b/.test(codice.replace(/open\([^)]*,\s*['"][aw]b?\+?['"][^)]*\)/g, ''));
    const nota = senzaFonti ? '\nATTENZIONE: questo script non legge nessuna fonte. I valori che stampa sono scritti nel codice: non sono misure e non provano nulla.' : '';
    const ok = /^exit=0\b/.test(output);
    // Anche quando il sì arriva a turno finito: il passo del lavoro deve saperlo.
    if (ok) suRiuscito?.();
    return { ok, script: rel, changedFiles, output: `eseguito davvero: ${rel}\nfile cambiati: ${changedFiles.join(', ') || 'nessuno'}\n${output}${nota}${consiglio(output, codice)}` };
  };

  if (serveApprovazione(caps)) {
    const conArgomenti = args.length ? `\n\n# Argomenti: ${args.join(' ')}` : '';
    const esito = await chiediApprovazione(scaricato ? `# ATTENZIONE: usa codice scaricato da GitHub (cartella scaricati/), non scritto da Orb.\n\n${codice}${conArgomenti}` : codice + conArgomenti, signal, attesaMs, async () => (await parti()).output, esistente ? rel : undefined);
    if (esito.rinviata) return no(`SCRIPT IN LISTA, NON ANCORA ESEGUITO: ${esito.motivo}. Non è un rifiuto né un blocco. Non aspettarlo e non riproporlo: fai altro. Se lo approva, l'esito ti arriva in un prossimo turno.`);
    if (!esito.ok) return no(`SCRIPT NON ESEGUITO: ${esito.motivo}. Non riproporlo uguale.`);
  }
  return parti(signal);
}
