import path from 'path';
import os from 'os';
import fs from 'fs';
import { execFile, spawn } from 'child_process';
import { ambientePulito } from './python.ts';
import { safeStanzaPath } from './stanzaFs.ts';
import { STANZA_DIR } from './config.ts';
import { chiediApprovazione } from './approvazioni.ts';
import { serveApprovazione, type CapabilitySet } from './permissions.ts';

/**
 * Librerie Python per gli script di Orb, in stanza/.pacchetti: non toccano il Python del PC.
 * Il nome deve esistere davvero su PyPI, e l'Architetto dice sì finché tiene acceso "Chiedi prima di
 * eseguire Python". Solo pacchetti già compilati: installarli non esegue niente.
 */
export const cartellaPacchetti = () => path.join(STANZA_DIR, '.pacchetti');
const NOME = /^[A-Za-z0-9](?:[A-Za-z0-9._-]{0,80}[A-Za-z0-9])?(?:==[A-Za-z0-9.]{1,30})?$/;
/** Nomi che nell'import sono diversi dal pacchetto: i modelli li sbagliano sempre. */
const VERI: Record<string, string> = { cv2: 'opencv-python', bs4: 'beautifulsoup4', pil: 'pillow', sklearn: 'scikit-learn', yaml: 'pyyaml', dotenv: 'python-dotenv', dateutil: 'python-dateutil', fitz: 'pymupdf', docx: 'python-docx', pptx: 'python-pptx', serial: 'pyserial' };
export const nomePacchetto = (n: string) => VERI[n.toLowerCase()] ?? n;

export type EsitoPacchetti = { ok: boolean; output: string };

async function scheda(nome: string, signal?: AbortSignal): Promise<string> {
  const [base] = nome.split('==');
  const r = await fetch(`https://pypi.org/pypi/${base}/json`, { headers: { 'User-Agent': 'OrbLab/1.0' }, signal: AbortSignal.any([AbortSignal.timeout(15_000), ...(signal ? [signal] : [])]) });
  if (r.status === 404) throw new Error(`il pacchetto "${base}" non esiste su PyPI`);
  if (!r.ok) throw new Error(`PyPI ha risposto ${r.status}`);
  const { info } = await r.json() as any;
  return `${nome} (ultima versione ${info.version})\n  ${String(info.summary ?? 'senza descrizione').slice(0, 200)}\n  https://pypi.org/project/${base}/`;
}

function pip(nomi: string[], signal?: AbortSignal): Promise<EsitoPacchetti> {
  return new Promise((risolvi) => {
    // -I e una cartella neutra: un file della stanza chiamato "pip.py" non deve poter prendere il posto di pip.
    const p = spawn(process.platform === 'win32' ? 'python' : 'python3', ['-I', '-m', 'pip', '--isolated', 'install', '--only-binary=:all:', '--no-input', '--disable-pip-version-check', '--upgrade', '--target', cartellaPacchetti(), ...nomi], { cwd: os.tmpdir(), windowsHide: true });
    let out = '';
    const ferma = () => { p.kill(); };
    const timer = setTimeout(ferma, 300_000);
    signal?.addEventListener('abort', ferma, { once: true });
    const fine = (ok: boolean, extra = '') => { clearTimeout(timer); signal?.removeEventListener('abort', ferma); risolvi({ ok, output: `${ok ? `INSTALLATI: ${nomi.join(', ')}. Ora puoi importarli negli script.` : 'INSTALLAZIONE FALLITA'}${ok ? '' : `\n${(extra || out).slice(-1200)}`}` }); };
    p.stdout.on('data', (c) => { out += c; });
    p.stderr.on('data', (c) => { out += c; });
    p.on('error', (e) => fine(false, e.message));
    p.on('close', (codice) => fine(codice === 0));
  });
}

const NOME_NPM = /^(@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]{0,100}(@[\w.^~-]{1,30})?$/;
/** Librerie Node, dentro il progetto che le usa. Senza i loro script di installazione: scaricarle non esegue niente. */
export async function installaNode(richiesti: string[], cartella: string, signal?: AbortSignal, caps: CapabilitySet = {}): Promise<EsitoPacchetti> {
  const nomi = [...new Set(richiesti.map((n) => String(n).trim()).filter(Boolean))];
  if (!nomi.length || nomi.length > 10) return { ok: false, output: 'NON INSTALLATO: scrivi da 1 a 10 nomi in "nomi".' };
  const male = nomi.find((n) => !NOME_NPM.test(n));
  if (male) return { ok: false, output: `NON INSTALLATO: "${male}" non è un nome valido.` };
  const dir = safeStanzaPath(STANZA_DIR, cartella);
  if (!dir || dir === STANZA_DIR) return { ok: false, output: 'NON INSTALLATO: indica in "cartella" il progetto che le usa, per esempio "progetti/sito".' };
  let schede: string[];
  try {
    schede = await Promise.all(nomi.map(async (n) => {
      const base = n.replace(/(.)@[^/@]*$/, '$1');
      const r = await fetch(`https://registry.npmjs.org/${base.replace('/', '%2f')}/latest`, { signal: AbortSignal.any([AbortSignal.timeout(15_000), ...(signal ? [signal] : [])]) });
      if (!r.ok) throw new Error(r.status === 404 ? `il pacchetto "${base}" non esiste su npm` : `npm ha risposto ${r.status}`);
      const d = await r.json() as { version?: string; description?: string };
      return `${n} (ultima versione ${d.version})\n  ${String(d.description ?? 'senza descrizione').slice(0, 200)}\n  https://www.npmjs.com/package/${base}`;
    }));
  } catch (e) { return { ok: false, output: `NON INSTALLATO: ${e instanceof Error ? e.message : e}.` }; }
  const metti = async (s?: AbortSignal): Promise<EsitoPacchetti> => {
    fs.mkdirSync(dir, { recursive: true });
    const npm = path.join(path.dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js');
    if (!fs.existsSync(npm)) return { ok: false, output: 'INSTALLAZIONE FALLITA: npm non trovato.' };
    // Senza un package.json suo, npm risalirebbe fino a quello di Orb.
    if (!fs.existsSync(path.join(dir, 'package.json'))) fs.writeFileSync(path.join(dir, 'package.json'), '{\n  "private": true\n}\n');
    return new Promise((fine) => execFile(process.execPath, [npm, 'install', '--ignore-scripts', '--no-audit', '--no-fund', '--prefix', dir, ...nomi], { cwd: dir, env: ambientePulito(), windowsHide: true, timeout: 300_000, maxBuffer: 5_000_000, signal: s }, (e, out, err) => fine(e ? { ok: false, output: `INSTALLAZIONE FALLITA\n${`${err || out || e.message}`.slice(-1200)}` } : { ok: true, output: `INSTALLATI in ${cartella}: ${nomi.join(', ')}. Ora puoi importarli dagli script in quella cartella.` })));
  };
  if (!serveApprovazione(caps)) return metti(signal);
  const esito = await chiediApprovazione(`Installare queste librerie Node in ${cartella}?\n\n${schede.join('\n\n')}`, signal, undefined, async () => (await metti()).output, nomi.join(', '), { tipo: 'pacchetti' });
  if (esito.rinviata) return { ok: false, output: `IN LISTA, NON ANCORA INSTALLATO: ${esito.motivo}. Non riproporlo: vai avanti con altro, l'esito ti arriva in un prossimo turno.` };
  if (!esito.ok) return { ok: false, output: `NON INSTALLATO: ${esito.motivo}. Fai senza.` };
  return metti(signal);
}

export async function installaPacchetti(richiesti: string[], signal?: AbortSignal, caps: CapabilitySet = {}): Promise<EsitoPacchetti> {
  const nomi = [...new Set(richiesti.map((n) => nomePacchetto(String(n).trim())).filter(Boolean))];
  if (!nomi.length || nomi.length > 6) return { ok: false, output: 'NON INSTALLATO: scrivi da 1 a 6 nomi in "nomi", per esempio ["requests"].' };
  const male = nomi.find((n) => !NOME.test(n));
  if (male) return { ok: false, output: `NON INSTALLATO: "${male}" non è un nome valido. Solo il nome del pacchetto, niente opzioni o indirizzi.` };
  let schede: string[];
  try { schede = await Promise.all(nomi.map((n) => scheda(n, signal))); }
  catch (e) { return { ok: false, output: `NON INSTALLATO: ${e instanceof Error ? e.message : e}.` }; }
  if (!serveApprovazione(caps)) return pip(nomi, signal);
  const esito = await chiediApprovazione(`Installare queste librerie Python nella stanza di Orb?\n\n${schede.join('\n\n')}`, signal, undefined, async () => (await pip(nomi)).output, nomi.join(', '), { tipo: 'pacchetti' });
  if (esito.rinviata) return { ok: false, output: `IN LISTA, NON ANCORA INSTALLATO: ${esito.motivo}. Non riproporlo: vai avanti con altro, l'esito ti arriva in un prossimo turno.` };
  if (!esito.ok) return { ok: false, output: `NON INSTALLATO: ${esito.motivo}. Fai senza, con la libreria standard.` };
  return pip(nomi, signal);
}
