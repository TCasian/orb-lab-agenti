import fs from 'fs';
import path from 'path';
import { cartellaDi, cartellaLog, leggiProgetti, percorsoIn, progettoAttivo, salvaProgetti, stanzaIn, usaProgetto, type Progetto } from './config.ts';
import { sospendiTutti } from './agenti.ts';
import { svuotaApprovazioni } from './approvazioni.ts';
import { creaMondo, mondo } from './mondo.ts';
import { navigatore } from './navigatore.ts';
import { dimenticaPosta, nomiInvitati, qualcunoRisponde } from './ospiti.ts';
import { elencoRicordi } from './sharedMemory.ts';
import { nasce, vita } from './vita.ts';

/** Creare, aprire, archiviare progetti. Aprirne uno mette in pausa quello di prima, che riprende da dov'era. */
const COLORI = ['#14a396', '#5b7fe0', '#e0733d', '#c2559a', '#d1a12a', '#8a5fd0', '#4a9d5b', '#c0483f'];
const MASSIMO = 30;
const json = (f: string): any => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const conta = (d: string, n = 0): number => { try { return fs.readdirSync(d, { withFileTypes: true }).reduce((t, e) => (/^(\.|node_modules|python-runs)/.test(e.name) || e.name === 'board.md' ? t : e.isDirectory() ? (n < 6 ? t + conta(path.join(d, e.name), n + 1) : t) : t + 1), 0); } catch { return 0; } };

/** Le impostazioni sono tue, non del progetto: passano da uno all'altro. */
const MIE = ['layoutVersion', 'characters', 'caps', 'model', 'cloudModel', 'openRouterModel', 'voiceOn', 'voiceURI', 'voiceRate', 'voicePitch'];

export function elencoProgetti() {
  const { attivo, progetti } = leggiProgetti();
  return { attivo, progetti: progetti.map((p) => {
    const m = json(percorsoIn(p.id, 'mondo', 'ORB_MONDO_FILE')), s = json(percorsoIn(p.id, 'swarm', 'ORB_SWARM_FILE')), v = json(percorsoIn(p.id, 'vita', 'ORB_VITA_FILE'))?.istantanea, o = json(percorsoIn(p.id, 'obiettivo', 'ORB_OBIETTIVO_FILE'));
    return { ...p, stanze: (m?.stanze ?? []).map((x: any) => ({ x: x.gridX, z: x.gridZ, luogo: x.luogo, tema: x.theme })), agenti: (s?.agents ?? []).map((a: any) => ({ nome: a.name, colore: a.color, lavora: Boolean(a.working) })), chat: (v?.chats ?? []).filter((c: any) => c.messaggi?.length).length, file: conta(stanzaIn(p.id)), obiettivo: o ? { traguardo: String(o.traguardo).slice(0, 200), fatti: o.compiti.filter((c: any) => c.stato === 'fatto').length, tutti: o.compiti.length, stato: o.stato } : undefined };
  }).sort((a, b) => Number(b.id === attivo) - Number(a.id === attivo) || b.aperto.localeCompare(a.aperto)) };
}

const pulito = (o: { soloChat?: unknown; capo?: unknown; nome?: unknown; descrizione?: unknown; colore?: unknown; claude?: unknown }): Partial<Progetto> => ({
  ...(typeof o.soloChat === 'boolean' ? { soloChat: o.soloChat } : {}),
  ...(typeof o.nome === 'string' && o.nome.trim() ? { nome: o.nome.trim().slice(0, 48) } : {}), ...(typeof o.descrizione === 'string' ? { descrizione: o.descrizione.trim().slice(0, 1500) } : {}),
  ...(typeof o.colore === 'string' && /^#[0-9a-f]{6}$/i.test(o.colore) ? { colore: o.colore } : {}), ...(o.capo === null || o.capo === '' ? { capo: null } : typeof o.capo === 'string' ? { capo: o.capo.slice(0, 24) } : {}), ...(o.claude === null ? { claude: null } : Array.isArray(o.claude) ? { claude: o.claude.map(String).slice(0, 8) } : {}),
});
/**
 * Un Claude è di un progetto, non di tutti. Quando nasce il secondo progetto chi c'era resta dov'era: nel primo
 * posto in cui è arrivato, o in quello aperto se non è mai arrivato.
 */
export function separa(): void {
  const d = leggiProgetti(); if (d.progetti.length < 2 || !d.progetti.some((p) => !p.claude)) return;
  const nati = d.progetti.map((p) => ({ p, u: (json(percorsoIn(p.id, 'mondo', 'ORB_MONDO_FILE'))?.ultimi ?? {}) as Record<string, number> })), tutti = d.progetti.filter((p) => !p.claude);
  const casa = (n: string) => nati.map(({ p, u }) => ({ p, t: Math.min(u[`nato:${n}`] ?? Infinity, u[`qui:${n}`] ?? Infinity) })).filter((x) => x.t < Infinity && tutti.includes(x.p)).sort((a, b) => a.t - b.t)[0]?.p.id ?? (tutti.find((p) => p.id === d.attivo) ?? tutti[0]).id;
  const nomi = nomiInvitati().map((n) => ({ n, id: casa(n) })); for (const p of tutti) p.claude = nomi.filter((x) => x.id === p.id).map((x) => x.n); salvaProgetti(d);
}
export function creaProgetto(o: { soloChat?: unknown; nome?: unknown; descrizione?: unknown; colore?: unknown; claude?: unknown }): string {
  const d = leggiProgetti(), p = pulito(o); if (!p.nome) throw new Error('dagli un nome'); if (d.progetti.length >= MASSIMO) throw new Error(`ci sono già ${MASSIMO} progetti: archiviane uno`);
  const base = p.nome.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'progetto'; let id = base, i = 2; while (id === 'casa' || d.progetti.some((x) => x.id === id) || fs.existsSync(cartellaDi(id))) id = `${base}-${i++}`;
  fs.mkdirSync(stanzaIn(id), { recursive: true });
  const ora = new Date().toISOString(); salvaProgetti({ ...d, progetti: [...d.progetti, { id, nome: p.nome, descrizione: p.descrizione ?? '', colore: p.colore ?? COLORI[d.progetti.length % COLORI.length], creato: ora, aperto: ora, claude: p.claude ?? [], ...(p.soloChat ? { soloChat: true } : {}) }] }); separa(); return id;
}
export function cambiaProgetto(id: string, o: object): void { const d = leggiProgetti(), p = d.progetti.find((x) => x.id === id); if (!p) throw new Error('quel progetto non c\'è'); Object.assign(p, pulito(o)); salvaProgetti(d); }

/** Chi verrebbe interrotto aprendo un altro progetto adesso. */
export const chiLavora = (): string[] => [...(vita()?.occupata ? ['Orb'] : []), ...qualcunoRisponde()];
export async function apriProgetto(id: string, forza = false): Promise<void> {
  const d = leggiProgetti(), p = d.progetti.find((x) => x.id === id); if (!p) throw new Error('quel progetto non c\'è'); if (id === progettoAttivo()) return;
  const occupati = chiLavora(); if (occupati.length && !forza) throw new Error(`OCCUPATI: ${occupati.join(', ')}`);
  const { eseguiTurno } = await import('./orb/turno.ts');
  // Prima si chiude tutto, finché i percorsi sono ancora quelli vecchi: dopo, ognuno salverebbe nel posto sbagliato.
  sospendiTutti(); vita()?.chiudi(); mondo()?.chiudi(); svuotaApprovazioni(); navigatore.chiudi();
  const mie = json(percorsoIn(progettoAttivo(), 'vita', 'ORB_VITA_FILE')) ?? {};
  usaProgetto(id); fs.mkdirSync(cartellaLog(), { recursive: true }); p.aperto = new Date().toISOString(); salvaProgetti({ ...d, attivo: id });
  const f = percorsoIn(id, 'vita', 'ORB_VITA_FILE'), v = json(f) ?? {}; v.istantanea = { ...(v.istantanea ?? {}), ...Object.fromEntries(MIE.filter((k) => mie.istantanea?.[k] !== undefined).map((k) => [k, mie.istantanea[k]])), progetto: id };
  // Gli interruttori valgono da subito anche qui; il resto della richiesta è di questo progetto.
  if (mie.richiesta?.capabilities) v.richiesta = { ...(v.richiesta ?? {}), capabilities: mie.richiesta.capabilities }; for (const k of ['pausaMassima', 'maxRisvegli']) if (mie[k] !== undefined) v[k] = mie[k];
  v.versione = (Number(v.versione) || 0) + 1; fs.writeFileSync(f, JSON.stringify(v));
  elencoRicordi(1); /* passa subito all'archivio di questo progetto, e chiude quello di prima */ nasce(eseguiTurno); creaMondo();
}
/**
 * Cancella un progetto per sempre: isola, agenti, chat, file, ricordi. Se è quello aperto si torna prima alla prima isola.
 * `nome` è quello che l'Architetto ha davanti: se non corrisponde, la pagina era vecchia e non si tocca niente.
 */
export async function eliminaProgetto(id: string, nome: string, forza = false): Promise<{ aperto: boolean; liberi: string[] }> {
  const p = leggiProgetti().progetti.find((x) => x.id === id); if (id === 'casa') throw new Error('la prima isola non si elimina: è la base di Orb'); if (!p || p.nome !== nome) throw new Error('quel progetto non c\'è più: ricarica la pagina');
  const dir = path.resolve(cartellaDi(id)), radice = path.resolve(cartellaDi('casa-finta'), '..'); if (path.dirname(dir) !== radice || dir === radice) throw new Error('percorso non valido');
  const aperto = id === progettoAttivo(); if (aperto) await apriProgetto('casa', forza);
  // Prima i file, poi l'elenco: se un file è bloccato il progetto resta visibile e si può riprovare.
  try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 8, retryDelay: 150 }); } catch (e) { throw new Error(`un file è ancora in uso, riprova fra poco (${(e as NodeJS.ErrnoException).code ?? 'errore'})`); }
  const d = leggiProgetti(), resto = d.progetti.filter((x) => x.id !== id); salvaProgetti({ ...d, progetti: resto }); dimenticaPosta(id);
  return { aperto, liberi: (p.claude ?? []).filter((n) => nomiInvitati().includes(n) && !resto.some((x) => !x.claude || x.claude.includes(n))) };
}
/** Non si cancella niente: la cartella va in archivio/, da dove si può rimettere a posto a mano. */
export function archiviaProgetto(id: string): string {
  const d = leggiProgetti(); if (id === 'casa') throw new Error('la prima isola non si archivia'); if (id === progettoAttivo()) throw new Error('è quello aperto: aprine prima un altro'); if (!d.progetti.some((p) => p.id === id)) throw new Error('quel progetto non c\'è');
  const dove = path.resolve(process.env.ORB_ISOLE_DIR ? path.join(process.env.ORB_ISOLE_DIR, '..') : '.', 'archivio', `progetto-${id}-${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}`); fs.mkdirSync(path.dirname(dove), { recursive: true });
  if (fs.existsSync(cartellaDi(id))) fs.renameSync(cartellaDi(id), dove); salvaProgetti({ ...d, progetti: d.progetti.filter((p) => p.id !== id) }); return path.relative(path.resolve('.'), dove).replace(/\\/g, '/');
}
