import fs from 'fs';
import path from 'path';
import { listAgents } from '../agentSwarm.ts';
import { CERVELLI, type Cervello } from './agenti.ts';
import { ilProgetto, leggiProgetti, progettoAttivo, STANZA_DIR } from './config.ts';
import { avviaPiano, lavoratori, legameFlusso, obiettivo, pianifica, type Nuovo, type Obiettivo } from './obiettivo.ts';

/**
 * I workflow: un lavoro già riuscito, da rifare.
 *
 * L'obiettivo decide i passi ogni volta; qui sono già decisi. Un giro è un obiettivo normale con i passi di sempre, quindi
 * ha lo stesso controllo dei file e la stessa chat del gruppo. In più c'è un tetto alle risposte dei Claude, perché un
 * lavoro che si ripete da solo non deve finire i loro messaggi, e uno storico con i file di ogni giro.
 * Valgono in tutti i progetti: stanno in un file solo, fuori dalle isole.
 */
export type Passo = { titolo: string; cosa: string; /** Vuoto: chi è libero. */ chi: string; dopo: number[] };
export type Giro = { id: string; t: string; progetto: string; nomeProgetto: string; valori: Record<string, string>; stato: 'al lavoro' | 'finito' | 'fermato' | 'saltato'; fine?: string; file: string[]; nota?: string; risposte: number; orario?: true };
export type Orario = { acceso: boolean; /** 0 è domenica. */ giorni: number[]; ora: string; progetto: string; valori: Record<string, string>; /** L'ultimo giorno già trattato, partito o saltato. */ ultimo?: string; perche?: string };
export type Flusso = { id: string; nome: string; traguardo: string; passi: Passo[]; agenti: Nuovo[]; tetto: number; orario?: Orario; giri: Giro[]; creato: string };

const MAX_FLUSSI = 40, MAX_GIRI = 30, TETTO = 20, FINESTRA_MIN = 180;
const FILE = () => { const v = process.env.ORB_PROGETTI_FILE; return path.resolve(process.env.ORB_WORKFLOW_FILE ?? (v ? path.join(path.dirname(v), 'WORKFLOW.json') : '.orb-workflow.json')); };
export const flussi = (): Flusso[] => { try { return JSON.parse(fs.readFileSync(FILE(), 'utf8')).flussi ?? []; } catch { return []; } };
const salva = (l: Flusso[]) => { fs.writeFileSync(`${FILE()}.nuovo`, JSON.stringify({ flussi: l }, null, 2)); fs.renameSync(`${FILE()}.nuovo`, FILE()); };
const cambia = (id: string, f: (x: Flusso) => void): Flusso => { const l = flussi(), x = l.find((y) => y.id === id); if (!x) throw new Error('quel workflow non c\'è più'); f(x); salva(l); return x; };
const pulito = (t: unknown, n: number) => String(t ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const slug = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'workflow';
const giorno = (d: Date) => d.toLocaleDateString('sv');

// ── Le parti che cambiano a ogni giro: [tema] ──
const VARIABILE = /\[([^[\]\n]{2,40})\](?!\()/g;
export function variabili(x: Pick<Flusso, 'traguardo' | 'passi'>): string[] { const out = new Map<string, string>(); for (const t of [x.traguardo, ...x.passi.flatMap((p) => [p.titolo, p.cosa])]) for (const [, v] of t.matchAll(VARIABILE)) if (!out.has(v.trim().toLowerCase())) out.set(v.trim().toLowerCase(), v.trim()); return [...out.values()]; }
const riempi = (t: string, valori: Record<string, string>) => t.replace(VARIABILE, (tutto, v: string) => valori[v.trim().toLowerCase()] ?? tutto);
const valoriDi = (v: unknown): Record<string, string> => Object.fromEntries(Object.entries((v && typeof v === 'object' ? v : {}) as object).map(([k, x]) => [k.trim().toLowerCase(), pulito(x, 300)]).filter(([, x]) => x).slice(0, 12));

const passiDi = (l: unknown): Passo[] => (Array.isArray(l) ? l : []).slice(0, 10).map((x: any, i) => ({ titolo: pulito(x?.titolo, 80) || `Passo ${i + 1}`, cosa: String(x?.cosa ?? '').trim().slice(0, 1500), chi: pulito(x?.chi, 40), dopo: (Array.isArray(x?.dopo) ? x.dopo : []).map(Number).filter((n: number) => Number.isInteger(n) && n >= 1 && n <= i) }));
function aggiungi(x: Omit<Flusso, 'id' | 'giri' | 'creato' | 'tetto'>): Flusso {
  const l = flussi(); if (l.length >= MAX_FLUSSI) throw new Error(`ci sono già ${MAX_FLUSSI} workflow: eliminane uno`); if (!x.passi.length) throw new Error('un workflow ha bisogno di almeno un passo');
  let id = slug(x.nome), i = 2; while (l.some((y) => y.id === id)) id = `${slug(x.nome)}-${i++}`;
  const f: Flusso = { id, ...x, tetto: TETTO, giri: [], creato: new Date().toISOString() }; salva([...l, f]); return f;
}
/** Da un obiettivo che ha funzionato: i suoi compiti diventano i passi, e gli agenti che servono si potranno ricreare altrove. */
export function daObiettivo(nome: string): Flusso {
  const o = obiettivo(); if (!o?.compiti.length) throw new Error('qui non c\'è un obiettivo da salvare');
  const n = new Map(o.compiti.map((c, i) => [c.id, i + 1])), usati = new Set(o.compiti.map((c) => c.chi)), cervello = (b?: string) => ((Object.keys(CERVELLI) as Cervello[]).find((k) => CERVELLI[k].brain === b) ?? 'veloce');
  return aggiungi({ nome: pulito(nome, 60) || pulito(o.traguardo, 60), traguardo: o.traguardo, passi: passiDi(o.compiti.map((c) => ({ ...c, dopo: c.dopo.map((k) => n.get(k)) }))), agenti: listAgents().filter((a) => usati.has(a.name)).map((a) => ({ nome: a.name, ruolo: a.role, carattere: a.personality ?? '', cervello: cervello(a.brain) })) });
}
/** Da una frase: i passi li propone Orb, una volta sola. */
export async function daFrase(nome: string, testo: string): Promise<Flusso> {
  const t = testo.trim().slice(0, 3000); if (!t) throw new Error('scrivi che cosa deve fare');
  const p = await pianifica(t, 'Questo lavoro si ripeterà molte volte: i compiti devono andare bene ogni volta, senza date né dati di oggi. Le parole fra parentesi quadre sono parti che cambiano a ogni giro: lasciale scritte uguali, con le parentesi.');
  return aggiungi({ nome: pulito(nome, 60) || pulito(t, 60), traguardo: t, passi: passiDi(p.compiti), agenti: p.squadra });
}
export function modifica(id: string, b: any): Flusso {
  return cambia(id, (x) => {
    if (typeof b.nome === 'string' && b.nome.trim()) x.nome = pulito(b.nome, 60); if (typeof b.traguardo === 'string' && b.traguardo.trim()) x.traguardo = b.traguardo.trim().slice(0, 3000);
    if (Array.isArray(b.passi)) { const p = passiDi(b.passi); if (!p.length) throw new Error('serve almeno un passo'); x.passi = p; }
    if (b.tetto !== undefined) { const n = Math.round(Number(b.tetto)); if (!(n >= 1 && n <= 200)) throw new Error('il tetto va da 1 a 200 risposte'); x.tetto = n; }
  });
}
export const elimina = (id: string): void => { const l = flussi(), x = l.find((y) => y.id === id); if (x?.giri.some((g) => g.stato === 'al lavoro')) throw new Error('sta girando adesso: ferma prima il gruppo'); salva(l.filter((y) => y.id !== id)); };
export function impostaOrario(id: string, b: any): Flusso {
  return cambia(id, (x) => {
    const giorni = [...new Set((Array.isArray(b.giorni) ? b.giorni : x.orario?.giorni ?? []).map(Number))].filter((n) => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= 6).sort() as number[], ora = String(b.ora ?? x.orario?.ora ?? '09:00'), acceso = b.acceso === true, valori = b.valori ? valoriDi(b.valori) : x.orario?.valori ?? {}, progetto = String(b.progetto ?? x.orario?.progetto ?? progettoAttivo());
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(ora)) throw new Error('l\'ora va scritta come 09:00'); if (!leggiProgetti().progetti.some((p) => p.id === progetto)) throw new Error('quel progetto non c\'è');
    if (acceso) { if (!giorni.length) throw new Error('scegli almeno un giorno'); const manca = variabili(x).filter((v) => !valori[v.toLowerCase()]); if (manca.length) throw new Error(`per partire da solo deve sapere: ${manca.join(', ')}`); }
    // Acceso alle cinque per le nove di mattina, non deve partire subito né segnare un giro saltato oggi.
    const [h, m] = ora.split(':').map(Number), adesso = new Date(), passata = adesso.getHours() * 60 + adesso.getMinutes() >= h * 60 + m;
    x.orario = { acceso, giorni, ora, progetto, valori, ...(acceso && passata ? { ultimo: giorno(adesso) } : x.orario?.ora === ora && x.orario.ultimo ? { ultimo: x.orario.ultimo } : {}) };
  });
}

/** Un giro. Se manca qualcuno il suo passo va a chi è libero, il meno carico per primo. */
export function avviaFlusso(id: string, valori: unknown, orario = false): Obiettivo {
  const x = flussi().find((y) => y.id === id); if (!x) throw new Error('quel workflow non c\'è più'); const aperto = obiettivo(); if (aperto && aperto.stato !== 'finito') throw new Error('qui c\'è già un obiettivo aperto: finiscilo o chiudilo, poi avvia il workflow');
  const v = valoriDi(valori), manca = variabili(x).filter((n) => !v[n.toLowerCase()]); if (manca.length) throw new Error(`scrivi prima: ${manca.join(', ')}`);
  const ci = lavoratori(), nuovi = x.agenti.filter((a) => x.passi.some((p) => p.chi === a.nome) && !ci.some((c) => c.nome === a.nome)), nomi = new Set([...ci.map((c) => c.nome), ...nuovi.map((a) => a.nome)]), carico = new Map([...ci.filter((c) => c.pronto).map((c) => c.nome), ...nuovi.map((a) => a.nome)].map((n) => [n, x.passi.filter((p) => p.chi === n).length]));
  const chiPuo = () => { const n = [...carico].sort((a, b) => a[1] - b[1])[0]?.[0]; if (!n) throw new Error('non c\'è nessuno che possa lavorare: aggiungi un agente, o accendi il ponte di un Claude'); carico.set(n, carico.get(n)! + 1); return n; };
  const passi = x.passi.map((p) => ({ titolo: riempi(p.titolo, v), cosa: riempi(p.cosa, v), chi: p.chi && nomi.has(p.chi) ? p.chi : chiPuo(), dopo: p.dopo }));
  const ultimo = x.giri.filter((g) => g.stato === 'finito' && g.progetto === progettoAttivo() && g.file.length).at(-1), giro: Giro = { id: `g${Date.now().toString(36)}`, t: new Date().toISOString(), progetto: progettoAttivo(), nomeProgetto: ilProgetto().nome, valori: v, stato: 'al lavoro', file: [], risposte: 0, ...(orario ? { orario: true as const } : {}) };
  const o = avviaPiano({ traguardo: riempi(x.traguardo, v), squadra: nuovi, compiti: passi, flusso: { id: x.id, nome: x.nome, giro: giro.id, tetto: x.tetto, quota: x.tetto, spese: 0, ...(ultimo ? { prima: ultimo.file.slice(0, 6), quando: ultimo.fine?.slice(0, 10) } : {}) } });
  cambia(id, (y) => { y.giri = [...y.giri, giro].slice(-MAX_GIRI); }); return o;
}
const segna = (o: Obiettivo, x: Partial<Giro>) => { if (!o.flusso || !flussi().some((f) => f.id === o.flusso!.id)) return; cambia(o.flusso.id, (f) => { const g = f.giri.find((y) => y.id === o.flusso!.giro); if (g) Object.assign(g, { risposte: o.flusso!.spese }, x); }); };
/** Finito: i file di questo giro si copiano a parte, o quello dopo li riscriverebbe. */
legameFlusso.finito = (o) => {
  const f = o.flusso!, base = `workflow/${f.id}/${new Date().toLocaleString('sv').slice(0, 16).replace(' ', '-').replace(':', '')}`, file: string[] = []; let dir = base, k = 2; while (fs.existsSync(path.join(STANZA_DIR, dir))) dir = `${base}-${k++}`;
  for (const rel of [o.resoconto ?? '', ...new Set(o.compiti.flatMap((c) => c.file))].filter(Boolean).slice(0, 13)) try {
    const da = path.resolve(STANZA_DIR, rel); if (!da.startsWith(STANZA_DIR + path.sep) || fs.statSync(da).size > 8_000_000) continue; let nome = path.basename(rel), i = 2; while (file.includes(`${dir}/${nome}`)) nome = `${i++}-${path.basename(rel)}`;
    fs.mkdirSync(path.join(STANZA_DIR, dir), { recursive: true }); fs.copyFileSync(da, path.join(STANZA_DIR, dir, nome)); file.push(`${dir}/${nome}`);
  } catch { /* un file sparito non ferma lo storico */ }
  segna(o, { stato: 'finito', fine: new Date().toISOString(), file, nota: undefined });
};
legameFlusso.fermo = (o, nota) => segna(o, { nota });
legameFlusso.chiuso = (o) => segna(o, { stato: 'fermato', fine: new Date().toISOString(), nota: `Chiuso a ${o.compiti.filter((c) => c.stato === 'fatto').length} passi su ${o.compiti.length}.` });

/**
 * Chi deve partire da solo. Parte solo se il suo progetto è quello aperto: cambiare isola sotto i piedi all'Architetto sarebbe peggio
 * che aspettare. Ci prova per tre ore, poi segna il giro come saltato e dice perché.
 */
export function controllaOrari(adesso = new Date()): void {
  const oggi = giorno(adesso), ora = adesso.getHours() * 60 + adesso.getMinutes();
  for (const x of flussi()) {
    const q = x.orario; if (!q?.acceso || q.ultimo === oggi || !q.giorni.includes(adesso.getDay())) continue;
    const [h, m] = q.ora.split(':').map(Number), da = ora - (h * 60 + m); if (da < 0) continue; let perche = q.perche ?? 'Orb era spento';
    if (da <= FINESTRA_MIN) {
      if (q.progetto === progettoAttivo()) try { avviaFlusso(x.id, q.valori, true); cambia(x.id, (y) => { y.orario = { ...y.orario!, ultimo: oggi, perche: undefined }; }); continue; } catch (e) { perche = e instanceof Error ? e.message : String(e); } else perche = `il progetto "${leggiProgetti().progetti.find((p) => p.id === q.progetto)?.nome ?? q.progetto}" non era aperto`;
      if (perche !== q.perche) cambia(x.id, (y) => { y.orario = { ...y.orario!, perche }; }); continue;
    }
    cambia(x.id, (y) => { y.orario = { ...y.orario!, ultimo: oggi, perche: undefined }; y.giri = [...y.giri, { id: `g${adesso.getTime().toString(36)}`, t: adesso.toISOString(), progetto: q.progetto, nomeProgetto: leggiProgetti().progetti.find((p) => p.id === q.progetto)?.nome ?? '', valori: q.valori, stato: 'saltato' as const, file: [], risposte: 0, orario: true as const, nota: `Saltato: ${perche}.` }].slice(-MAX_GIRI); });
  }
}
const G = globalThis as { __orbFlussi?: NodeJS.Timeout };
export function accendiFlussi(): void { clearInterval(G.__orbFlussi); G.__orbFlussi = setInterval(() => { try { controllaOrari(); } catch { /* al prossimo giro */ } }, 30_000); G.__orbFlussi.unref?.(); }
/** Per la pagina. */
export const perPagina = () => ({ workflow: flussi().map((x) => ({ ...x, variabili: variabili(x), giri: [...x.giri].reverse() })), lavoratori: lavoratori().map(({ nome, tipo, pronto }) => ({ nome, tipo, pronto })), attivo: progettoAttivo(), progetti: leggiProgetti().progetti.map((p) => ({ id: p.id, nome: p.nome })), occupato: Boolean(obiettivo() && obiettivo()!.stato !== 'finito') });
