import { VOCI_AZIONI, type Genere } from './azioni.ts';
import type { Abitante, LavoroVista, StatoIsola } from '../mondo/catalogo';

/** Una registrazione, montata: i tempi morti si accorciano, e a ogni istante si sa com'era l'isola. */
export type Riga = { k: 'inizio' | 'stanze' | 'mondo' | 'azione' | 'parola' | 'fatto' | 'fine'; t: number; [x: string]: any };
export type Evento = { i: number; t: number; film: number; chi: string; genere: Genere; frase: string; testo?: string; esito?: string; ok: boolean; quante: number };
export type Quadro = { rooms: any[]; modelli: any; terreno: string[]; natura: any; gente: Map<string, Abitante>; gatto: StatoIsola['gatto']; meteo: StatoIsola['meteo']; ora: StatoIsola['ora']; musica?: any; fenomeno?: any; lavoro?: LavoroVista; libri?: StatoIsola['libri'] };
type Tappa = { film: number; t: number; q: Quadro };
export type Film = { tappe: Tappa[]; eventi: Evento[]; dura: number; inizio: number; fine: number };
/** Quanto dura al massimo, nel film, un momento in cui non succede niente. */
const MORTO = 1.6;
const VUOTO: Quadro = { rooms: [], modelli: {}, terreno: [], natura: {}, gente: new Map(), gatto: { stanza: '', x: 0, z: 0, fa: '' }, meteo: 'sereno', ora: 'vera' };

export function monta(righe: Riga[], intero = false): Film {
  const tappe: Tappa[] = [], eventi: Evento[] = []; let film = 0, prima = righe[0]?.t ?? 0, q = VUOTO;
  for (const [i, r] of righe.entries()) {
    const s = Math.max(0, (r.t - prima) / 1000); film += intero ? s : Math.min(s, MORTO); prima = Math.max(prima, r.t);
    if (r.k === 'stanze') q = { ...q, rooms: r.rooms ?? [], modelli: r.modelli ?? {}, terreno: r.terreno ?? [], natura: r.natura ?? {} };
    else if (r.k === 'mondo') { let gente = q.gente; if (r.gente || r.via) { gente = new Map(gente); for (const a of r.gente ?? []) gente.set(a.id, a); for (const k of r.via ?? []) gente.delete(k); } q = { ...q, gente, ...(r.libri ? { libri: r.libri } : {}), ...(r.gatto ? { gatto: r.gatto, meteo: r.meteo, ora: r.ora, musica: r.musica, fenomeno: r.fenomeno, lavoro: r.lavoro } : {}) }; }
    if (r.k === 'stanze' || r.k === 'mondo') { const u = tappe.at(-1); if (u && film - u.film < 0.05) u.q = q; else tappe.push({ film, t: r.t, q }); continue; }
    const e = evento(r, i, film); if (!e) continue;
    // La stessa cosa ripetuta di fila è una riga sola col numero accanto.
    const u = eventi.at(-1); if (u && u.chi === e.chi && u.frase === e.frase && u.ok === e.ok) { u.quante++; u.esito = e.esito; continue; } eventi.push(e);
  }
  return { tappe, eventi, dura: Math.max(film, 0.1), inizio: righe[0]?.t ?? 0, fine: prima };
}
function evento(r: Riga, i: number, film: number): Evento | null {
  const base = { i, t: r.t, film, chi: String(r.chi ?? ''), ok: r.ok !== false, quante: 1 };
  if (r.k === 'azione') { const v = VOCI_AZIONI(r as any); return v ? { ...base, ...v, testo: r.testo, esito: r.esito } : null; }
  if (r.k === 'parola') return { ...base, genere: r.chiede ? 'chiede' : 'parla', frase: r.a && r.a !== 'Architetto' ? `a ${r.a}: ${r.testo}` : String(r.testo ?? '') };
  if (r.k === 'fatto') return { ...base, genere: r.tipo === 'costruito' ? 'isola' : 'evento', frase: String(r.testo ?? '') };
  return null;
}
/** L'ultima tappa già cominciata in quel punto del film. */
export function quadroA(f: Film, film: number): Tappa | null { let a = 0, b = f.tappe.length - 1; if (b < 0) return null; while (a < b) { const m = Math.ceil((a + b) / 2); if (f.tappe[m].film <= film) a = m; else b = m - 1; } return f.tappe[a]; }
export function eventoA(f: Film, film: number): number { let a = -1, b = f.eventi.length - 1; while (a < b) { const m = Math.ceil((a + b) / 2); if (f.eventi[m].film <= film) a = m; else b = m - 1; } return a; }
/** L'ora vera di quel punto del film. */
export function oraA(f: Film, film: number): number { const k = eventoA(f, film), q = quadroA(f, film); return Math.max(f.inizio, q && q.film <= film ? q.t : 0, k >= 0 ? f.eventi[k].t : 0); }
