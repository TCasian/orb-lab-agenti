import fs from 'fs';
import { ErroreHttp, messaggioDi, post, type Rotta } from '../router.ts';
import { STANZA_DIR } from '../config.ts';
import { canExecute } from '../permissions.ts';
import { fileInventory, runPythonFile } from '../python.ts';
import { safeStanzaPath } from '../stanzaFs.ts';
import { costruisciOggetto, decidiSuOggetto } from '../mastra/costruttore.ts';

const PYTHON_TIMEOUT_MS = Math.max(60_000, Number(process.env.ORB_PYTHON_TIMEOUT_MS) || 600_000);

/** Quota finita o chiave mancante non sono un guasto del server: 400, non 500. */
async function conModello<T>(lavoro: () => Promise<T>): Promise<T> {
  try { return await lavoro(); } catch (e) {
    const msg = messaggioDi(e);
    throw new ErroreHttp(/in pausa|paused|rate.?limit|non configurato|API key|credits/i.test(msg) ? 400 : 500, msg);
  }
}

export const rotteBuild: Rotta[] = [
  post('/api/build', async ({ corpo }) => {
    const { prompt, preferredFn } = await corpo();
    const richiesta = String(prompt ?? '').trim();
    if (!richiesta) throw new ErroreHttp(400, 'Descrivi che oggetto 3D vuoi costruire.');
    return { object: await conModello(() => costruisciOggetto(richiesta, preferredFn)) };
  }),
  post('/api/build/execute', async ({ corpo }) => {
    const b = await corpo();
    if (!b?.object?.name) throw new ErroreHttp(400, 'Oggetto 3D mancante nella richiesta.');
    return { decision: await conModello(() => decidiSuOggetto(b)) };
  }),
  /**
   * Esegue lo script della stanza che un oggetto 3D rappresenta.
   * Il codice vive come file nella stanza (versionato, leggibile) e l'oggetto
   * è il modo di vederlo e farlo partire. Niente fuori da stanza/.
   */
  post('/api/build/esegui-script', async ({ corpo }) => {
    const { path: rel, capabilities } = await corpo();
    if (!canExecute('run_python', capabilities ?? {})) throw new ErroreHttp(400, "Esecuzione Python non autorizzata dall'Architetto.");
    const full = safeStanzaPath(STANZA_DIR, rel);
    if (!full) throw new ErroreHttp(400, `Percorso fuori dalla stanza: ${rel}`);
    if (!fs.existsSync(full)) throw new ErroreHttp(400, `Lo script non esiste: ${rel}`);
    const prima = fileInventory(STANZA_DIR);
    const output = await runPythonFile(full, STANZA_DIR, PYTHON_TIMEOUT_MS);
    const dopo = fileInventory(STANZA_DIR);
    return { ok: true, output: output.slice(0, 8000), cambiati: [...dopo.keys()].filter((n) => prima.get(n) !== dopo.get(n)) };
  }),
];
