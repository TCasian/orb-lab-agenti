import fs from 'fs';
import path from 'path';
import { percorso } from './config.ts';

/**
 * La registrazione: l'isola com'era a ogni istante, e che cosa ha fatto ognuno.
 * Un file per registrazione, una riga per evento, accanto agli altri file del progetto. Si scrive solo ciò che cambia.
 */
export type Riga = { k: 'inizio' | 'stanze' | 'mondo' | 'azione' | 'parola' | 'fatto' | 'fine'; t: number; [x: string]: unknown };
export type Registrazione = { id: string; nome: string; inizio: number; fine?: number; azioni: number; peso: number; chi: string[]; perche?: string };
const TETTO = 40 * 1024 * 1024, MAX = 30, G = globalThis as any;
const cartella = () => path.join(path.dirname(path.resolve(percorso('mondo', 'ORB_MONDO_FILE'))), path.basename(percorso('mondo', 'ORB_MONDO_FILE')).replace(/mondo\.json$/i, 'registro').replace(/\.json$/i, '-registro'));
const INDICE = () => path.join(cartella(), 'indice.json');
type Indice = { attiva?: string; registrazioni: Registrazione[] };
const leggi = (): Indice => { try { const x = JSON.parse(fs.readFileSync(INDICE(), 'utf8')); return Array.isArray(x.registrazioni) ? x : { registrazioni: [] }; } catch { return { registrazioni: [] }; } };
const salva = (x: Indice) => { fs.mkdirSync(cartella(), { recursive: true }); fs.writeFileSync(`${INDICE()}.nuovo`, JSON.stringify(x)); fs.renameSync(`${INDICE()}.nuovo`, INDICE()); };
const ID = /^r[0-9a-z]{6,14}$/, file = (id: string) => { if (!ID.test(id)) throw new Error('registrazione non valida'); return path.join(cartella(), `${id}.jsonl`); };

/** Chiavi, token e chiavi private non finiscono mai in una registrazione. */
export const pulisci = (t: unknown, max = 600): string => String(typeof t === 'string' ? t : t === undefined ? '' : JSON.stringify(t)).replace(/\b(0x)?[0-9a-f]{64}\b/gi, '•••').replace(/\b(sk|pk|ghp|gho|xox[bp]|AIza|hf)[-_A-Za-z0-9]{16,}/g, '•••').replace(/(bearer\s+|(?:password|passwd|token|secret|api[-_ ]?key)["']?\s*[:=]\s*["']?)[^\s"',;]{6,}/gi, '$1•••').slice(0, max);

/** Il progetto a cui appartiene ciò che si sta scrivendo: se cambia, si riparte da capo con l'altro. */
let viva: { dove: string; id: string; stanze: number; mondo: string; libri: string; gente: Map<string, string>; peso: number; azioni: number; chi: Set<string> } | null = null, visto = { dove: '', quando: 0 };
function aperta() {
  const dove = cartella(); if (viva?.dove === dove) return viva; if (visto.dove === dove && Date.now() - visto.quando < 5000) return null; visto = { dove, quando: Date.now() };
  const x = leggi(), r = x.registrazioni.find((q) => q.id === x.attiva); return viva = r ? { dove, id: r.id, stanze: -1, mondo: '', libri: '', gente: new Map(), peso: r.peso, azioni: r.azioni, chi: new Set(r.chi) } : null;
}
function scrivi(r: Riga) {
  const v = aperta(); if (!v) return; const s = `${JSON.stringify(r)}\n`;
  try { fs.appendFileSync(file(v.id), s, 'utf8'); } catch { return; }
  v.peso += Buffer.byteLength(s); if (r.k === 'azione') v.azioni++; if (r.chi) v.chi.add(String(r.chi)); if (v.peso > TETTO && r.k !== 'fine') ferma('È arrivata a 40 MB: si è chiusa da sola.');
}
export const inCorso = () => Boolean(aperta());
export const registra = (r: Omit<Riga, 't'>) => { try { if (aperta()) scrivi({ ...r, t: Date.now() } as Riga); } catch { /* la registrazione non ferma mai il lavoro */ } };

/** Uno strumento usato da Orb, da un agente o da un Claude: chi, che cosa, su che cosa, com'è andata. */
export function registraUso(chi: string, cosa: string, d: any, r: any, ms: number) {
  if (!inCorso()) return;
  const segreta = cosa === 'Accessi', su = segreta ? [d?.azione, d?.servizio] : [d?.azione, d?.file_path ?? d?.percorso ?? d?.path, d?.query ?? d?.url ?? d?.pattern ?? d?.repo, d?.oggetto, d?.dove, d?.nome ?? d?.nomi, d?.obiettivo, d?.domanda];
  const testo = segreta ? '' : d?.content ?? d?.new_string ?? d?.comando ?? d?.codice ?? d?.code ?? d?.script ?? d?.testo ?? d?.compito ?? d?.contenuto ?? d?.nota ?? '', esito = segreta ? '' : r?.message ?? r?.risultato ?? r?.output ?? r?.testo ?? r?.errore ?? '';
  registra({ k: 'azione', chi, cosa, azione: pulisci(d?.azione, 30) || undefined, su: su.slice(1).filter(Boolean).map((x) => pulisci(x, 160)).slice(0, 3), testo: pulisci(testo, 700) || undefined, a: d?.a ? pulisci(d.a, 40) : undefined, esito: (String(esito).length > 700 ? `${pulisci(esito, 250)}\n…\n${pulisci(String(esito).slice(-450), 450)}` : pulisci(esito, 700)) || undefined, ok: !(r?.ok === false || /^(NON |AZIONE BLOCCATA|TURNO ANNULLATO|ERRORE)/.test(String(esito))), ms });
}

export function avvia(nome: string): void {
  const x = leggi(); if (x.attiva) throw new Error('sto già registrando'); if (x.registrazioni.length >= MAX) throw new Error(`ci sono già ${MAX} registrazioni: eliminane una`);
  const id = `r${Date.now().toString(36)}`, ora = Date.now(); x.registrazioni.push({ id, nome: nome.trim().slice(0, 60) || `Registrazione ${x.registrazioni.length + 1}`, inizio: ora, azioni: 0, peso: 0, chi: [] }); x.attiva = id; salva(x); viva = null; visto = { dove: '', quando: 0 };
  scrivi({ k: 'inizio', t: ora }); fotografa();
}
function aggiorna(v: NonNullable<typeof viva>, extra: Partial<Registrazione> = {}, chiudi = false) { const x = leggi(), r = x.registrazioni.find((q) => q.id === v.id); if (!r) return; Object.assign(r, { azioni: v.azioni, peso: v.peso, chi: [...v.chi].slice(0, 40) }, extra); if (chiudi) delete x.attiva; salva(x); }
export function ferma(perche?: string): void { const v = aperta(); if (!v) return; scrivi({ k: 'fine', t: Date.now() }); aggiorna(v, { fine: Date.now(), ...(perche ? { perche } : {}) }, true); viva = null; visto = { dove: '', quando: 0 }; }
export function elimina(id: string): void { const x = leggi(); if (x.attiva === id) throw new Error('è in corso: fermala prima'); if (!x.registrazioni.some((r) => r.id === id)) throw new Error('questa registrazione non c\'è più'); x.registrazioni = x.registrazioni.filter((r) => r.id !== id); salva(x); fs.rmSync(file(id), { force: true }); }
export function rinomina(id: string, nome: string): void { const x = leggi(), r = x.registrazioni.find((q) => q.id === id); if (!r || !nome.trim()) return; r.nome = nome.trim().slice(0, 60); salva(x); }
export function elenco() { const v = aperta(), x = leggi(); return { attiva: x.attiva ?? null, registrazioni: [...x.registrazioni].reverse().map((r) => (v?.id === r.id ? { ...r, azioni: v.azioni, peso: v.peso, chi: [...v.chi] } : r)) }; }
/** Le righe da un certo punto in poi: dal vivo si chiede solo il seguito. */
export function righe(id: string, da = 0): { righe: Riga[]; fino: number; altro: boolean } {
  const f = file(id), n = fs.statSync(f).size, inizio = Math.max(0, Math.min(da, n)), lungo = Math.min(n - inizio, 6 * 1024 * 1024), h = fs.openSync(f, 'r'), b = Buffer.alloc(lungo); try { fs.readSync(h, b, 0, lungo, inizio); } finally { fs.closeSync(h); }
  const taglio = b.lastIndexOf(10) + 1; return { righe: b.subarray(0, taglio).toString('utf8').split('\n').filter(Boolean).flatMap((s) => { try { return [JSON.parse(s)]; } catch { return []; } }), fino: inizio + taglio, altro: taglio > 0 && inizio + taglio < n };
}

/** Da dove si prende l'isola: lo dice chi accende, così questo file non dipende da nessuno. */
export const legameRegistro: { mondo: () => any; lavoro: () => unknown } = { mondo: () => null, lavoro: () => undefined };
const leggero = (s: any) => ({ ...s, builtObjects: (s.builtObjects ?? []).map(({ code: _c, stdout: _o, lastRunSummary: _l, ...o }: any) => o) });
export function fotografa(): void {
  const v = aperta(), m = legameRegistro.mondo(); if (!v || !m) return; const s = m.s, t = Date.now();
  if (s.vStanze !== v.stanze) { v.stanze = s.vStanze; scrivi({ k: 'stanze', t, rooms: s.stanze.map(leggero), modelli: s.modelli, terreno: s.terreno ?? [], natura: s.natura ?? {} }); }
  const cambiati: unknown[] = []; for (const a of Object.values(s.abitanti) as any[]) { const { prossima: _p, ...q } = a, f = JSON.stringify(q); if (v.gente.get(a.id) !== f) { v.gente.set(a.id, f); cambiati.push(q.dice ? { ...q, dice: { ...q.dice, testo: pulisci(q.dice.testo, 400) } } : q); } }
  const via = [...v.gente.keys()].filter((k) => !s.abitanti[k]); for (const k of via) v.gente.delete(k);
  const { prossima: _g, ...gatto } = s.gatto, resto = { gatto, meteo: s.meteo, ora: s.ora, musica: s.musica, fenomeno: s.fenomeno, lavoro: legameRegistro.lavoro() }, libri = `${s.libri?.length}|${s.libri?.at(-1)?.f}`, scaffali = libri !== v.libri, firma = JSON.stringify(resto), altro = firma !== v.mondo; v.mondo = firma; v.libri = libri;
  if (cambiati.length || via.length || altro || scaffali) scrivi({ k: 'mondo', t, ...(scaffali ? { libri: s.libri ?? [] } : {}), ...(cambiati.length ? { gente: cambiati } : {}), ...(via.length ? { via } : {}), ...(altro ? resto : {}) });
}
export function accendiRegistro(l: Partial<typeof legameRegistro>): void { Object.assign(legameRegistro, l); clearInterval(G.__orbRegistro); let n = 0; G.__orbRegistro = setInterval(() => { try { const v = aperta(); if (!v) return; fotografa(); if (++n % 8 === 0 && viva) aggiorna(viva); } catch { /* al prossimo giro */ } }, 1000); G.__orbRegistro.unref?.(); }
