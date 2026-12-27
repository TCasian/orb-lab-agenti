import fs from 'fs';
import os from 'os';
import path from 'path';

/** Configurazione centralizzata del cervello di Orb. Modifica qui i default. */
export const SERVER_ROOT = path.resolve('.');

/**
 * I progetti: ognuno è un'isola a sé, con i suoi abitanti, le sue chat, i suoi file e il suo obiettivo.
 * Ne lavora uno alla volta. Il primo, "casa", è quello che c'era già: i suoi file restano nella cartella
 * di Orb. Gli altri stanno ognuno in isole/<id>/. Chi legge un file di stato passa da percorso(), così
 * cambiare progetto vuol dire cambiare questa variabile e basta.
 */
export type Progetto = { id: string; nome: string; descrizione: string; colore: string; creato: string; aperto: string; /** I Claude di questo progetto. null solo finché di progetti ce n'è uno: allora sono tutti suoi. */ capo?: string | null; claude: string[] | null; /** Niente isola: solo chat, file e obiettivo. */ soloChat?: boolean };
const ELENCO = () => path.resolve(process.env.ORB_PROGETTI_FILE || (process.env.NODE_TEST_CONTEXT ? path.join(os.tmpdir(), 'orb-prove-senza-progetti.json') : '.orb-progetti.json'));
const CASA: Progetto = { id: 'casa', nome: 'La mia isola', descrizione: '', colore: '#14a396', creato: '2026-12-14T00:00:00.000Z', aperto: new Date().toISOString(), claude: null };
export function leggiProgetti(): { attivo: string; progetti: Progetto[] } {
  let d: any = {}; try { d = JSON.parse(fs.readFileSync(ELENCO(), 'utf8')); } catch { /* finora ce n'è uno solo */ }
  const progetti: Progetto[] = (Array.isArray(d.progetti) ? d.progetti : []).filter((p: any) => p && /^[a-z0-9-]{1,60}$/.test(p.id)); if (!progetti.some((p) => p.id === 'casa')) progetti.unshift(CASA);
  return { attivo: progetti.some((p) => p.id === d.attivo) ? d.attivo : 'casa', progetti };
}
export const salvaProgetti = (d: { attivo: string; progetti: Progetto[] }) => { fs.writeFileSync(`${ELENCO()}.nuovo`, JSON.stringify(d, null, 2)); fs.renameSync(`${ELENCO()}.nuovo`, ELENCO()); };
export const cartellaDi = (id: string) => path.resolve(process.env.ORB_ISOLE_DIR || 'isole', id);
let attivo = leggiProgetti().attivo;
export const progettoAttivo = (): string => attivo;
export const ilProgetto = (): Progetto => leggiProgetti().progetti.find((p) => p.id === attivo) ?? CASA;
/** Nel progetto aperto l'isola non c'è: non si mostra, non si costruisce e non entra nel contesto di nessuno. */
export const soloChat = (): boolean => ilProgetto().soloChat === true;
/** Dove sta un file di stato di un progetto. Le prove lo decidono con la variabile d'ambiente, che vale per "casa". */
export const percorsoIn = (id: string, nome: string, env?: string): string => (id !== 'casa' ? path.join(cartellaDi(id), `${nome}.json`) : path.resolve((env && process.env[env]) || `.orb-${nome}.json`));
export const percorso = (nome: string, env?: string): string => percorsoIn(attivo, nome, env);
export const stanzaIn = (id: string): string => (id !== 'casa' ? path.join(cartellaDi(id), 'stanza') : path.resolve(process.env.ORB_STANZA_DIR || path.join(SERVER_ROOT, 'stanza')));
export const cartellaLog = (): string => (attivo !== 'casa' ? path.join(cartellaDi(attivo), 'logs') : path.resolve(process.env.ORB_LOG_DIR || 'logs'));
/** La cartella dei file del progetto aperto. È una `let`: chi la importa vede sempre quella giusta, ma non deve copiarla in una costante sua. */
export let STANZA_DIR = stanzaIn(attivo);
export let SESSION_FILE = percorso('sessione');
export function usaProgetto(id: string): void { attivo = id; STANZA_DIR = stanzaIn(id); SESSION_FILE = percorso('sessione'); fs.mkdirSync(STANZA_DIR, { recursive: true }); }
export const PROMPT_FILE = path.resolve(SERVER_ROOT, 'prompt-orb.md');

export const EXPERIMENT = process.env.ORB_EXPERIMENT || '';
export const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.avif': 'image/avif', '.bmp': 'image/bmp', '.ico': 'image/x-icon', '.pdf': 'application/pdf',
  '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime', '.mkv': 'video/x-matroska', '.ogv': 'video/ogg',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.ogg': 'audio/ogg', '.oga': 'audio/ogg', '.opus': 'audio/ogg', '.flac': 'audio/flac', '.aac': 'audio/aac', '.mjs': 'text/javascript; charset=utf-8',
  '.md': 'text/plain; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
  '.py': 'text/plain; charset=utf-8',
};
