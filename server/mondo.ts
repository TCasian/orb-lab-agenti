import { uscite } from '../src/mondo/terreno.ts';
import { SCUOLA } from '../src/mondo/scuola.ts';
import { LIBRI_SCAFFALE, type Libro } from '../src/mondo/catalogo.ts';
import { ostruisce, porteAperte } from '../src/mondo/regole.ts';
import { pulisci, registra } from './registro.ts';
import fs from 'fs';
import path from 'path';
import { percorso, progettoAttivo, soloChat, STANZA_DIR } from './config.ts';
import { randomUUID } from 'crypto';
import { chiave, emerse, isoleDi, riempita, siPuo, type Isola, type Pianta, type Ritocchi } from '../src/mondo/terreno.ts';
import { listAgents } from '../agentSwarm.ts';
import {
  eNotte, COSTRUIBILI, LUOGHI, MAX_OGGETTI_STANZA, MAX_STANZE, MAX_STANZE_TUE, OGGETTI, oraVista, PRIMA_ISOLA, voce,
  type Abitante, type Fatto, type LuogoTipo, type Meteo, type Ora, type PerTe, type StatoIsola, type Tipo,
  coloreOspite, comeSiUsa, UNICI, diSerie, impostaModelli, modelloDi,
} from '../src/mondo/catalogo.ts';
import { cosaFa, misure, finitura, formatoBreve, muriDi, PER_MURI, PER_TERRA, progetto, ingombro, leggiModello, MAX_MODELLI, type Bozza, type Modello } from '../src/mondo/modelli.ts';
import { applica, davanti, LIMITE, malmesso, postoLibero, postoSensato, porta, raddrizza, versoDentro, strada, type Corpo, type Cosa, type Modifica, type Stanza } from '../src/mondo/regole.ts';

/**
 * L'isola in cui vivono Orb e gli agenti.
 *
 * Prima la stanza stava nella pagina: chiusa quella non esisteva più niente, e gli agenti erano
 * figurine ferme. Adesso sta qui e va avanti da sola: passano le ore, cambia il tempo, ognuno
 * gira, si ferma, fa compagnia agli altri. Tutto questo non chiama nessun modello. I modelli ci entrano con lo strumento Mondo, l'Architetto dalla pagina.
 */
const FILE = () => percorso('mondo', 'ORB_MONDO_FILE');
const VITA = () => percorso('vita', 'ORB_VITA_FILE');
const BATTITO_MS = 4_000;
const ORA = 3_600_000;
export const ARCHITETTO = 'Architetto';

type Salvato = {
  v: 1; versione: number; vStanze: number; stanze: Stanza[]; abitanti: Record<string, Abitante>; gatto: StatoIsola['gatto'] & { prossima: number };
  /** Chi viene da fuori (un Claude Desktop) e quando si è visto l'ultima volta. */
  ospiti: Record<string, number>;
  /** Disegnati con un'AI, per nome dell'oggetto. */ modelli: Record<string, Modello>;
  /** Chi sta disegnando cosa: la sua prossima risposta con un modello dentro è quella. */ disegna: Record<string, { tipo?: string; nome: string; t: number }>;
  meteo: Meteo; meteoFino: number; ora: Ora; cronaca: Fatto[]; perTe: PerTe[]; ultimoPerTe: number;
  /** I file salvati, come libri sugli scaffali. */ libri?: Libro[]; fenomeno?: StatoIsola['fenomeno']; musica?: StatoIsola['musica']; posta: Array<{ t: string; da: string; testo: string; letta: string[] }>; ultimi: Record<string, number>; /** I mobili di prima, girati verso il muro, sono già stati raddrizzati. */ dritti?: true; /** E quelli messi male dagli agenti spostati dove hanno senso. */ posti?: true; /** Il tappeto non è più incollato al pavimento: è un oggetto. */ tappeti?: true; /** Terra senza stanze. */ terreno?: string[]; /** Alberi e pietre spostati o tolti. */ natura?: Ritocchi;
};
/** Ciò che l'isola non può sapere da sola: chi è spento, chi ci abita, cosa serve a chi è appena nato. */
export const legami: { sonno: (nome: string) => string | null; abitano: (m: Mondo) => string[]; estranei: (m: Mondo) => string[]; nasce: (m: Mondo) => void; annota: (nome: string, testo: string) => void } = { sonno: () => null, abitano: () => [], estranei: () => [], nasce: () => {}, annota: () => {} };
export type Esito = { ok: boolean; testo: string };
const si = (testo: string): Esito => ({ ok: true, testo });
export const no = (testo: string): Esito => ({ ok: false, testo: `NON FATTO: ${testo}` });

const stringi = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));
const semplice = (t: unknown) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
/** Come si chiede una casa: lo legge solo chi ci prova nel modo sbagliato. */
const COME_CASA = `Oggetto "casa", testo per esempio "salotto, cucina, camera; muri di mattoni rossi; pavimento in legno chiaro; 2 finestre". Una stanza sola: oggetto "stanza studio" (o ${Object.keys(LUOGHI).filter((t) => t !== 'studio').join(', ')}). Poi si rifinisce con oggetto "muri", "pavimento", "finestre" o "porta", in dove la stanza.`;
/** Quanto ingombra davvero, anche se l'ha disegnato un'AI. Alto e poco profondo vuol dire armadio: va al muro. */
const corpoDi = (c: Cosa): Corpo => { const p = c.kind && !diSerie(c.kind) ? modelloDi(c.kind)?.pezzi : undefined; if (!p) return { kind: c.kind, raggio: raggioDi(c) }; const q = misure(p); return { raggio: raggioDi(c), mezzi: [Math.max(8, q.largo / 0.03), Math.max(8, q.fondo / 0.03)], muro: q.alto > 1.3 && q.fondo < 0.75 && q.largo > 0.6 }; };
export const raggioDi = (c: Cosa) => (c.kind ? voce(c.kind)?.raggio ?? 34 : 36);

/** I modelli scrivono i nomi tra virgolette: resterebbero nel nome. */
const senzaVirgolette = (t: string) => t.trim().replace(/^["'«“”]+|["'»“”]+$/g, '').trim();
export function stanzaDa(tipo: LuogoTipo, gridX: number, gridZ: number, nome?: string): Stanza {
  const l = LUOGHI[tipo], id = `stanza-${tipo}-${randomUUID().slice(0, 6)}`;
  return {
    id, name: nome || l.nome, luogo: tipo, theme: l.tema, timeOfDay: 'night', lampOn: true, gridX, gridZ, characterId: 'char-orb', createdAt: new Date().toISOString(), builtObjects: [],
    furniture: l.mobili.map(([kind, x, z, rotDeg = 0], i) => ({ instanceId: `${id}-${kind}-${i}`, kind, x, z, rotDeg, active: true })),
  };
}

type Istante = { stanze: Stanza[]; terreno: string[]; natura: Ritocchi };
export class Mondo {
  s: Salvato;
  private timer?: NodeJS.Timeout;
  private salvataggio?: NodeJS.Timeout;
  private chiuso = false;

  constructor(o: { batti?: boolean } = {}) {
    let letto: Partial<Salvato> | null = null;
    try { letto = JSON.parse(fs.readFileSync(FILE(), 'utf8')); } catch { /* il primo giorno */ }
    this.s = { ...this.nuovo(letto?.stanze ? [] : undefined), ...(letto ?? {}) } as Salvato;
    for (const s of this.s.stanze) s.name = senzaVirgolette(s.name) || s.name;
    // Prima si costruiva pagando: di quei conti non resta traccia.
    const v = this.s as unknown as Record<string, unknown>; delete v.scintille; delete v.esp;
    this.s.cronaca = this.s.cronaca.filter((f) => !/scintille|salita al livello/.test(f.testo));
    impostaModelli(this.s.modelli);
    if (!this.s.dritti) {
      for (const s of this.s.stanze) if (!LUOGHI[s.luogo as LuogoTipo]?.fuori) { s.furniture = s.furniture.map(raddrizza); s.builtObjects = s.builtObjects.map(raddrizza); } else s.furniture = s.furniture.map((f) => (f.kind === 'panchina' && f.x === -110 && f.z === 20 && f.rotDeg === 90 ? { ...f, rotDeg: 270 } : f));
      this.s.dritti = true;
    }
    if (!this.s.posti) {
      for (const s of this.s.stanze) if (!LUOGHI[s.luogo as LuogoTipo]?.fuori) for (const c of [...s.furniture]) {
        if (!c.di || c.di === ARCHITETTO || !malmesso(s, c, this.porteDi(s), corpoDi)) continue;
        const p = this.sensato({ ...s, furniture: s.furniture.filter((x) => x !== c) }, c, c as { x: number; z: number }); if (p) s.furniture = s.furniture.map((x) => (x === c ? { ...c, ...p } : x));
      }
      this.s.posti = true;
    }
    { const era = JSON.stringify(this.s.stanze); this.liberaUscite(); if (JSON.stringify(this.s.stanze) !== era) this.s.vStanze++; }
    // Un riavvio a metà strada: il libro va al suo posto, e nessuno resta con le mani occupate.
    for (const a of Object.values(this.s.abitanti)) if (a.porta) { const { f, c, m } = a.porta; a.porta = undefined; a.lavora = false; this.s.libri = [...(this.s.libri ?? []).filter((l) => l.f !== f), { f, chi: a.id, c, t: Date.now(), m }]; }
    if (!this.s.tappeti) { for (const s of this.s.stanze) if (!LUOGHI[s.luogo as LuogoTipo]?.fuori && !s.furniture.some((f) => f.kind === 'tappeto')) s.furniture = [{ instanceId: `${s.id}-tappeto`, kind: 'tappeto', x: 0, z: 7, rotDeg: 0, active: true }, ...s.furniture]; this.s.tappeti = true; }
    // Le isole nate rotonde avevano terra anche negli angoli: si tiene.
    this.s.terreno ??= riempita(this.s.stanze as Array<{ gridX: number; gridZ: number }>); this.s.natura ??= {};
    if (o.batti !== false) { this.timer = setInterval(() => this.batti(), BATTITO_MS); this.timer.unref?.(); }
    this.batti();
  }

  /** Il primo giorno: si tiene lo studio dell'Architetto, con ciò che c'è dentro, e ci si costruisce intorno. */
  private nuovo(date?: Stanza[]): Salvato {
    // Un progetto nuovo comincia da una stanza sola, quella di Orb, con dentro anche ciò che le serve per lavorare. Il resto arriva con chi ci lavora.
    if (!date && progettoAttivo() !== 'casa') { const s = stanzaDa('studio', 0, 0, 'Stanza di Orb'); s.di = 'Orb'; s.furniture = [...s.furniture.map((f) => (f.kind === 'obsidian' ? { ...f, x: -140, z: 70, rotDeg: 270 } : f)), { instanceId: `${s.id}-bed-0`, kind: 'bed', x: -106, z: -106, rotDeg: 0, active: true }]; date = [s]; }
    let stanze = date ?? [];
    if (!date) {
      try { stanze = JSON.parse(fs.readFileSync(VITA(), 'utf8')).istantanea?.rooms ?? []; } catch { /* nessuna stanza da portare */ }
      stanze = stanze.filter((s) => s?.id && Number.isFinite(s.gridX) && Number.isFinite(s.gridZ)).map((s) => ({ ...s, furniture: s.furniture ?? [], builtObjects: s.builtObjects ?? [] }));
      if (!stanze.length) stanze = [{ ...stanzaDa('studio', 0, 0, 'Studio Principale'), id: 'room-studio-1' }];
      // Lo studio di una volta aveva due mobili: si sistemano dove stanno bene e si aggiungono quelli che mancano.
      const studio = stanze[0];
      studio.luogo = 'studio';
      const modello = stanzaDa('studio', 0, 0).furniture;
      studio.furniture = [...modello.map((m) => ({ ...m, instanceId: studio.furniture.find((f) => f.kind === m.kind)?.instanceId ?? m.instanceId })), ...studio.furniture.filter((f) => !modello.some((m) => m.kind === f.kind))];
      for (const [tipo, x, z] of PRIMA_ISOLA) if (!stanze.some((s) => s.gridX === studio.gridX + x && s.gridZ === studio.gridZ + z)) stanze.push(stanzaDa(tipo, studio.gridX + x, studio.gridZ + z));
    }
    const casa = stanze[0]?.id ?? '';
    return {
      v: 1, versione: 1, vStanze: 1, stanze, abitanti: {}, gatto: { stanza: casa, x: 40, z: 60, fa: 'dorme', prossima: 0 }, meteo: 'sereno', meteoFino: Date.now() + ORA, ora: 'vera',
      cronaca: [], perTe: [], ultimoPerTe: 0, posta: [], ospiti: {}, ultimi: {}, modelli: {}, disegna: {},
    };
  }

  // ── Conservare ──
  cambia(stanze = false) {
    this.s.versione++;
    if (stanze) { this.liberaUscite(); this.s.vStanze++; }
    if (this.salvataggio || this.chiuso) return;
    this.salvataggio = setTimeout(() => { this.salvataggio = undefined; this.scrivi(); }, 1500);
    this.salvataggio.unref?.();
  }
  scrivi() { try { fs.writeFileSync(`${FILE()}.nuovo`, JSON.stringify(this.s)); fs.renameSync(`${FILE()}.nuovo`, FILE()); } catch { /* al prossimo giro */ } }
  chiudi() { if (this.chiuso) return; /* una seconda volta scriverebbe quest'isola nel file di un altro progetto */ this.chiuso = true; clearInterval(this.timer); clearTimeout(this.salvataggio); this.scrivi(); }

  // ── Trovare ──
  get casa() { return this.s.stanze[0]; }
  stanza(id: string): Stanza { return this.s.stanze.find((s) => s.id === id) ?? this.terraNuda(id) ?? this.casa; }

  // ── Le altre isole ──
  /** Un pezzo di terra senza stanze: ci si può stare, e si comporta come un prato finché qualcuno non ci costruisce. */
  private terraNuda(id: string): Stanza | undefined {
    const m = /^terra:(-?\d+),(-?\d+)$/.exec(id); if (!m || !this.s.terreno?.includes(`${m[1]},${m[2]}`)) return undefined;
    const gridX = Number(m[1]), gridZ = Number(m[2]), sopra = this.s.stanze.find((s) => s.gridX === gridX && s.gridZ === gridZ); if (sopra) return sopra;
    return { id, name: this.isole().find((i) => i.celle.some((c) => c.gridX === gridX && c.gridZ === gridZ))?.nome ?? 'Terra', luogo: 'prato', gridX, gridZ, furniture: [], builtObjects: [] } as unknown as Stanza;
  }
  private mappa: { k: string; l: Isola<Stanza>[] } = { k: '', l: [] };
  isole(): Isola<Stanza>[] {
    const k = `${this.s.stanze.map((s) => `${s.id}${s.name}${s.gridX},${s.gridZ}`).join()}|${this.s.terreno?.join(' ')}`;
    return (this.mappa = this.mappa.k === k ? this.mappa : { k, l: isoleDi(this.s.stanze, this.s.terreno ?? []) }).l.map((i) => ({ ...i, stanze: this.s.stanze.filter((s) => i.stanze.some((q) => q.id === s.id)) }));
  }
  /** "isola 2", "l'isola a nord", "un'altra isola". Per una generica si dà quella vuota dove non c'è già qualcuno. */
  isolaDa(detto: string, chi: string): Isola<Stanza> | undefined {
    const d = semplice(detto); if (!/\bisol/.test(d) || this.s.stanze.some((s) => semplice(s.name) === d)) return undefined;
    const l = this.isole(), altre = l.slice(1), num = { seconda: 2, terza: 3, quarta: 4, quinta: 5 } as Record<string, number>, n = Number(/\bisol\w* (?:numero |n )?(\d+)/.exec(d)?.[1]) || num[/\b(seconda|terza|quarta|quinta)\b/.exec(d)?.[1] ?? ''];
    if (n) return l[n - 1]; if (/\bprincipale\b/.test(d)) return l[0]; if (!altre.length) return undefined;
    const gente = (i: Isola<Stanza>) => Object.values(this.s.abitanti).filter((a) => a.id !== chi && this.isolaDove(a.stanza) === i.n).length, scelte = (q: Isola<Stanza>[]) => [...q].sort((a, b) => gente(a) - gente(b) || a.stanze.length - b.stanze.length || a.n - b.n)[0];
    const lati = ['nord', 'sud', 'est', 'ovest'].filter((x) => new RegExp(`\\b${x}\\b`).test(d));
    if (lati.length) return scelte(altre.filter((i) => lati.every((x) => i.dove.split(/[ -]/).includes(x))));
    if (/\b(altr[ae]|isolott\w*|vuot[ae]|nuov[ae]|deserta?e?|libera)\b/.test(d)) { const qui = this.isolaDove(this.chi(chi).stanza), fuori = altre.filter((i) => i.n !== qui); return scelte(fuori.length ? fuori : altre); }
    return undefined;
  }
  /** Il numero dell'isola in cui sta un luogo. */
  private isolaDove(stanza: string): number { const s = this.stanza(stanza); return this.isole().find((i) => i.celle.some((c) => c.gridX === s.gridX && c.gridZ === s.gridZ))?.n ?? 1; }
  /** Dove si può costruire una stanza su quell'isola: sulla sua terra, accanto a ciò che c'è; finita quella, attorno. */
  private cellaSu(i: Isola<Stanza>, accanto: Array<{ gridX: number; gridZ: number }> = i.stanze): { gridX: number; gridZ: number } | undefined {
    const presa = (c: { gridX: number; gridZ: number }) => this.s.stanze.some((s) => s.gridX === c.gridX && s.gridZ === c.gridZ), lontana = (c: { gridX: number; gridZ: number }) => (accanto.length ? Math.min(...accanto.map((s) => Math.abs(s.gridX - c.gridX) + Math.abs(s.gridZ - c.gridZ))) : 0);
    const sue = i.celle.filter((c) => !presa(c)).sort((a, b) => lontana(a) - lontana(b)); if (sue.length) return sue[0];
    // Fuori dalla sua terra si allarga verso il mare aperto, senza toccare le altre isole.
    const altre = emerse([], this.isole().filter((x) => x.n !== i.n).flatMap((x) => x.celle.map((c) => chiave(c.gridX, c.gridZ)))), tocca = (c: { gridX: number; gridZ: number }) => [[0, 0], [0, 1], [0, -1], [1, 0], [-1, 0]].some(([x, z]) => altre.has(chiave(c.gridX + x, c.gridZ + z)));
    return i.celle.flatMap((c) => [[0, -1], [1, 0], [-1, 0], [0, 1]].map(([x, z]) => ({ gridX: c.gridX + x, gridZ: c.gridZ + z }))).filter((c) => !presa(c)).sort((a, b) => Number(tocca(a)) - Number(tocca(b)) || lontana(a) - lontana(b))[0];
  }
  /** L'isola che si intende: quella detta, oppure la terra nuda su cui si sta. */
  private isolaPer(chi: string, dove: string): Isola<Stanza> | undefined {
    if (dove) return this.isolaDa(dove, chi) ?? (dove.startsWith('terra:') ? this.isole()[this.isolaDove(dove) - 1] : undefined);
    const q = this.chi(chi).stanza; return q.startsWith('terra:') && chi !== ARCHITETTO ? this.isole()[this.isolaDove(q) - 1] : undefined;
  }
  /** Dove va una cosa: il luogo detto, una stanza adatta di quell'isola, o la sua terra nuda. */
  private suolo(chi: string, dove = '', vuole: 'fuori' | 'dentro' | 'ovunque' = 'ovunque'): Stanza {
    const i = this.isolaPer(chi, dove); if (!i) return (dove && this.luogo(dove)) || this.stanza(this.chi(chi).stanza);
    const adatta = (s: Stanza) => vuole === 'ovunque' || Boolean(LUOGHI[s.luogo as LuogoTipo]?.fuori) === (vuole === 'fuori'), s = i.stanze.find((x) => adatta(x) && (!x.di || x.di === chi) && this.cose(x).length < MAX_OGGETTI_STANZA); if (s) return s;
    const c = this.cellaSu(i)!; return this.terraNuda(`terra:${chiave(c.gridX, c.gridZ)}`) ?? i.stanze[0];
  }
  /** Sulla terra nuda niente resta: prima di posarci qualcosa diventa un prato vero. */
  private concreta(chi: string, s: Stanza): Stanza | Esito {
    if (!s.id.startsWith('terra:')) return s; const e = this.nuovaStanza(chi, 'prato', `Prato dell'${s.name}`, { gridX: s.gridX, gridZ: s.gridZ }); return e.ok ? this.s.stanze[this.s.stanze.length - 1] : e;
  }
  /** Una riga: che cosa c'è oltre i ponti. Vuota se l'isola è una sola. */
  isoleInBreve(): string { const l = this.isole().slice(1); return l.length ? `Oltre i ponti ci sono altre isole: ${l.map((i) => `${i.nome} (${i.dove}, ${i.stanze.length ? i.stanze.map((s) => s.name).slice(0, 4).join(', ') : 'vuota'})`).join('; ')}. Ci vai con vai, dove "${l[0].nome}"; ci costruisci mettendo il suo nome in dove.` : ''; }
  private vaSuIsola(a: Abitante, i: Isola<Stanza>) { const s = i.stanze.length && Math.random() < 0.7 ? i.stanze[Math.floor(Math.random() * i.stanze.length)] : this.terraNuda(`terra:${chiave(i.celle[0].gridX, i.celle[0].gridZ)}`) ?? i.stanze[0]; if (s) this.metti(a, s); }
  /** Un luogo detto a parole: per nome, per tipo, o per pezzo di nome. */
  luogo(detto: string): Stanza | undefined {
    // Prima il nome intero: "La mia cucina" non è la Cucina.
    const tutto = semplice(detto).trim(), d = tutto.replace(/^(la|il|lo|in|nel|nella|al|alla|allo|l) /, '');
    if (!d) return undefined;
    return this.s.stanze.find((s) => semplice(s.name) === tutto) ?? this.s.stanze.find((s) => semplice(s.name) === d || s.id === detto) ?? this.s.stanze.find((s) => s.luogo === d) ?? this.s.stanze.find((s) => semplice(s.name).includes(d) || d.includes(semplice(s.name)) || d.includes(String(s.luogo ?? '§')));
  }
  cose(s: Stanza): Cosa[] { return [...s.furniture, ...s.builtObjects]; }
  nomeDi(c: Cosa) { return String(c.name ?? voce(c.kind)?.nome ?? c.kind); }
  /** Un oggetto detto a parole: prima dove si è, poi nel resto dell'isola. */
  oggetto(detto: string, qui: Stanza): { cosa: Cosa; dove: Stanza } | null {
    const d = semplice(detto).replace(/^(la|il|lo|un|una|l) /, '');
    if (!d) return null;
    const va = (c: Cosa, preciso: boolean) => {
      const nomi = [this.nomeDi(c), c.kind, c.instanceId, c.id].filter(Boolean).map((x) => (x === detto ? d : semplice(x)));
      return nomi.some((n) => n === d || (!preciso && n.length > 2 && (n.includes(d) || d.includes(n))));
    };
    const giro = [qui, ...this.s.stanze.filter((s) => s.id !== qui.id).sort((a, b) => (strada(this.s.stanze, qui.id, a.id).length || 99) - (strada(this.s.stanze, qui.id, b.id).length || 99))];
    for (const preciso of [true, false]) for (const s of giro) { const c = this.cose(s).find((x) => va(x, preciso)); if (c) return { cosa: c, dove: s }; }
    return null;
  }
  chi(nome: string): Abitante {
    const id = nome || 'Orb';
    const c = this.s.abitanti[id];
    if (c) return c;
    const n = Object.keys(this.s.abitanti).length;
    return this.s.abitanti[id] = { id, nome: id, colore: '#8fb4ff', stanza: this.casa.id, x: [0, -50, 54, 0][n % 4], z: [30, 60, 56, -20][n % 4], fa: 'si guarda intorno', prossima: Date.now() + 20_000 };
  }

  // ── Raccontare ──
  racconta(chi: string, testo: string, tipo?: Fatto['tipo'], fra?: string[]) { registra({ k: 'fatto', chi, testo: pulisci(testo, 300), tipo }); this.s.cronaca = [...this.s.cronaca, { t: new Date().toISOString(), chi, testo: testo.slice(0, 300), ...(tipo ? { tipo } : {}), ...(fra ? { fra } : {}) }].slice(-160); this.cambia(); }
  /** Una cosa che si può fare solo ogni tanto. Restituisce i minuti che mancano, o 0 se si può. */
  attesa(chiave: string, ms: number): number { const manca = (this.s.ultimi[chiave] ?? 0) + ms - Date.now(); if (manca > 0) return Math.ceil(manca / 60_000); this.s.ultimi[chiave] = Date.now(); return 0; }

  /** A chi l'Architetto ha scritto in privato: la prossima risposta non è per la bacheca. */
  readonly inPrivato = new Set<string>();
  private discorsi = new Map<string, number[]>();
  /** Due abitanti possono ancora scambiarsi una battuta? Ognuna costa una richiesta a un modello: sei ogni quarto d'ora, poi pausa. */
  conversa(a: string, b: string): boolean {
    const k = [a, b].sort().join('|'), ora = Date.now(), l = (this.discorsi.get(k) ?? []).filter((t) => ora - t < 15 * 60_000); if (l.length >= 6) return false;
    this.discorsi.set(k, [...l, ora]); return true;
  }
  /** Mentre usa uno strumento vero si mette al posto giusto: al banco se esegue, in biblioteca se scrive appunti. */
  alLavoro(chi: string, strumento: string, su = '') {
    const a = this.chi(chi); if (a.porta) { /* prima finisce di mettere a posto il libro */ this.dopo.set(chi, [strumento, su]); return; }
    const vault = /(^|\/)vault\//.test(su);
    const posto: Record<string, [Tipo, string]> = {
      Write: vault ? ['obsidian', 'scrive un appunto'] : ['desk', 'scrive'], Append: vault ? ['obsidian', 'aggiorna un appunto'] : ['desk', 'scrive'], Edit: ['desk', 'corregge un file'], Read: vault ? ['obsidian', 'rilegge un appunto'] : ['desk', 'legge un file'],
      Esegui: ['python', 'prova uno script'], Pacchetti: ['python', 'installa una libreria'], GitHub: ['netbridge', 'cerca su GitHub'], WebSearch: ['netbridge', 'cerca sul web'], WebFetch: ['netbridge', 'legge una pagina'], Browser: ['netbridge', 'naviga'],
      Memoria: ['obsidian', 'mette a posto i ricordi'], Agenti: ['desk', 'parla con gli agenti'], Guarda: ['desk', 'guarda come è venuto'],
    };
    const p = posto[strumento];
    a.lavora = true; a.dorme = false; a.prossima = Date.now() + 90_000;
    if (!p) { this.cambia(); return; }
    const qui = this.stanza(a.stanza), t = qui.furniture.some((f) => f.kind === p[0]) ? { cosa: qui.furniture.find((f) => f.kind === p[0])!, dove: qui } : this.oggetto(p[0], qui);
    if (t) this.metti(a, t.dove, t.cosa);
    a.fa = p[1];
    this.cambia();
  }
  // ── La libreria: ciò che si salva si stampa, diventa un libro e finisce su uno scaffale ──
  private dopo = new Map<string, [string, string] | null>(); private inCoda = new Map<string, Libro[]>();
  private scaffale(da: Stanza): { s: Stanza; c: Cosa } | null { const n = (id: string) => (this.s.libri ?? []).filter((l) => l.m === id).length, l = this.s.stanze.flatMap((s) => s.furniture.filter((c) => c.kind === 'obsidian').map((c) => ({ s, c, passi: strada(this.s.stanze, da.id, s.id).length || 99, pieno: n(String(c.instanceId)) })));
    return l.filter((x) => x.pieno < LIBRI_SCAFFALE).sort((a, b) => a.passi - b.passi)[0] ?? l.sort((a, b) => a.pieno - b.pieno)[0] ?? null; }
  private riponi(l: Libro) { const altri = (this.s.libri ?? []).filter((x) => x.f !== l.f), qui = altri.filter((x) => x.m === l.m); /* scaffale pieno: esce il più vecchio */ const via = qui.length >= LIBRI_SCAFFALE ? qui.sort((a, b) => a.t - b.t)[0].f : ''; this.s.libri = [...altri.filter((x) => x.f !== via), l]; this.cambia(); }
  /** Qualcuno ha salvato un file. Una versione nuova dello stesso file non rifà tutto il giro. */
  salvato(chi: string, file: string) {
    if (chi === ARCHITETTO || /(^|\/)(diario|chi-sono)\.md$|python-runs|\.pacchetti|__pycache__|(^|\/)te?mp\//i.test(file)) return; const a = this.chi(chi), da = this.stanza(a.stanza), gia = this.s.libri?.find((l) => l.f === file); if (gia) { gia.t = Date.now(); return; }
    const sc = this.scaffale(da); if (!sc) return; const l: Libro = { f: file, chi, c: a.colore, t: Date.now(), m: String(sc.c.instanceId) }, tavoli = this.s.stanze.flatMap((s) => s.furniture.filter((c) => c.kind === 'desk').map((c) => ({ s, c, n: strada(this.s.stanze, da.id, s.id).length || 99 }))).sort((x, y) => x.n - y.n);
    if (a.porta) { this.inCoda.set(chi, [...(this.inCoda.get(chi) ?? []), l]); return; } if (!tavoli[0] || a.dorme) { this.riponi(l); return; }
    const t = tavoli[0], titolo = file.split('/').pop()!.slice(0, 40), vivo = () => !this.chiuso && this.s.abitanti[chi] === a && a.porta?.f === file, piu = (ms: number, f: () => void) => { const q = setTimeout(() => { if (vivo()) f(); }, ms); q.unref?.(); };
    // Davanti alla stampante, che sta a destra del computer.
    const g = ((t.c.rotDeg ?? 0) * Math.PI) / 180, qui = (lato: number, avanti: number) => ({ x: Math.round(stringi(t.c.x + Math.cos(g) * lato - Math.sin(g) * avanti, -146, 146)), z: Math.round(stringi(t.c.z + Math.sin(g) * lato + Math.cos(g) * avanti, -146, 146)) });
    a.stanza = t.s.id; a.dorme = false; a.oggetto = String(t.c.instanceId); Object.assign(a, qui(46, 62)); a.verso = qui(36, 0); a.porta = { f: file, c: a.colore, fase: 'stampa', m: l.m }; a.lavora = true; a.fa = `stampa «${titolo}»`; a.prossima = Date.now() + 90_000; this.cambia();
    piu(4600, () => {
      const passi = Math.max(1, strada(this.s.stanze, a.stanza, sc.s.id).length); this.metti(a, sc.s, sc.c); a.porta = { ...a.porta!, fase: 'porta' }; a.lavora = false; a.fa = `porta «${titolo}» in libreria`; a.prossima = Date.now() + 90_000; this.cambia();
      piu(Math.min(24_000, passi * 3300 + 900), () => { a.porta = undefined; a.fa = 'mette a posto un libro'; a.prossima = Date.now() + 9_000; this.riponi(l); for (const x of this.inCoda.get(chi) ?? []) this.riponi(x); this.inCoda.delete(chi); const d = this.dopo.get(chi); this.dopo.delete(chi); if (d) piu2(d); });
    });
    const piu2 = (d: [string, string]) => { const q = setTimeout(() => { if (!this.chiuso && !a.porta) this.alLavoro(chi, ...d); }, 900); q.unref?.(); };
  }
  /** Il turno è finito: torna libero di girare. */
  libero(chi: string, dorme = false) {
    const a = this.chi(chi); if (a.porta) { this.dopo.delete(chi); return; }
    a.lavora = false; a.prossima = Date.now() + 15_000;
    if (dorme) this.vaDaSolo(a, 'bed', 'dorme');
    this.cambia();
  }

  // ── Muoversi ──
  metti(a: Abitante, s: Stanza, c?: Cosa, dove?: { x: number; z: number }) {
    a.stanza = s.id; a.dorme = false; a.oggetto = c ? String(c.instanceId ?? c.id) : undefined;
    let p = dove ?? (c ? davanti(c as any, raggioDi(c)) : { x: Math.round(Math.random() * 90 - 45), z: Math.round(Math.random() * 80 - 10) });
    // Nessuno addosso a un altro.
    for (let i = 0; i < 4 && Object.values(this.s.abitanti).some((b) => b !== a && b.stanza === s.id && Math.hypot(b.x - p.x, b.z - p.z) < 74); i++) p = { x: stringi(p.x + (i % 2 ? 80 : -80), -LIMITE + 10, LIMITE - 10), z: stringi(p.z + 14, -LIMITE + 10, LIMITE - 10) };
    a.x = Math.round(p.x); a.z = Math.round(p.z);
    a.verso = c ? { x: c.x, z: c.z } : undefined;
  }
  vai(chi: string, dove: string): Esito {
    const a = this.chi(chi);
    const altro = Object.values(this.s.abitanti).find((b) => b.id !== a.id && semplice(b.nome) === semplice(dove));
    const isola = altro ? undefined : this.isolaDa(dove, chi), s = altro ? this.stanza(altro.stanza) : isola ? isola.stanze[0] ?? this.suolo(chi, dove) : this.luogo(dove);
    if (!s) return no(this.nonEsiste(dove));
    if (altro) { this.metti(a, s, undefined, { x: altro.x + (altro.x > 60 ? -82 : 82), z: altro.z + 10 }); a.verso = { x: altro.x, z: altro.z }; } else this.metti(a, s);
    a.fa = altro ? `sta con ${altro.nome}` : 'si guarda intorno'; a.prossima = Date.now() + 120_000;
    this.cambia();
    return si(`Sei in: ${s.name}.\n${this.descrivi(chi)}`);
  }
  private nonEsiste(dove: string) { return `"${dove.slice(0, 40)}" non esiste. Luoghi: ${[...this.s.stanze.map((x) => x.name), ...this.isole().slice(1).map((i) => i.nome)].join(', ')}.`; }
  dici(chi: string, testo: string) { const a = this.chi(chi); a.dice = { testo: testo.slice(0, 1800), /* il tempo di leggerlo tutto */ fino: Date.now() + Math.min(90_000, 5_000 + testo.length * 55) }; this.cambia(); }

  /** Cosa vede chi sta lì, in poche righe: entra nel contesto dei modelli, quindi ogni parola deve servire. */
  descrivi(chi: string): string {
    const a = this.chi(chi), s = this.stanza(a.stanza), h = oraVista(this.s.ora);
    const altri = Object.values(this.s.abitanti).filter((b) => b !== a && b.stanza === s.id).map((b) => `${b.nome} (${b.fa})`);
    // Gli oggetti uguali si dicono una volta, e quelli che stanno lì per bellezza solo per nome.
    const cose = new Set(this.cose(s).filter((c) => c.kind !== 'tappeto').map((c) => { const usi = c.kind ? (voce(c.kind)?.usi ?? []).map((x) => x.id).join('/') : 'usa'; return `${this.nomeDi(c)}${c.stato?.titolo ? ` («${c.stato.titolo}»)` : ''}${usi ? ` [${usi}]` : ''}`; }));
    return [
      `Sei in ${s.name}, ore ${Math.floor(h)}, ${this.s.meteo}${altri.length ? `, con ${altri.join(', ')}` : ''}.`,
      `Oggetti [usi]: ${[...cose].join('; ') || 'nessuno'}.`,
      `Altri luoghi: ${this.s.stanze.filter((x) => x !== s).map((x) => x.name).join(', ') || 'nessuno'}.`,
      this.isoleInBreve(),
    ].filter(Boolean).join('\n');
  }
  /** Una riga per il contesto del turno. Il resto lo si guarda con lo strumento. */
  inBreve(chi: string): string {
    if (soloChat()) return 'In questo progetto c\'è solo la chat: l\'isola non si vede e non si costruisce. Lo strumento Mondo serve solo per scrivere a qualcuno, con azione "parla".';
    const a = this.chi(chi), s = this.stanza(a.stanza);
    const altri = Object.values(this.s.abitanti).filter((b) => b !== a && b.stanza === s.id).map((b) => b.nome);
    const posta = this.s.posta.filter((p) => p.da !== chi && !p.letta.includes(chi)).length;
    const strani = this.s.stanze.flatMap((x) => x.furniture.filter((c) => voce(c.kind)?.trovato).map((c) => `${this.nomeDi(c)} in ${x.name}`));
    return `${[`Sei in ${s.name}${altri.length ? ` con ${altri.join(' e ')}` : ''}`, posta && `${posta} biglietti da leggere nella cassetta`, ...strani.slice(0, 2)].filter(Boolean).join('; ')}.${this.isoleInBreve().replace(/^./, ' $&')}`;
  }

  // ── Costruire ──
  /**
   * Costruire qualsiasi cosa, dette le stesse tre parole: un oggetto del catalogo, un luogo, il pavimento
   * o i muri, oppure un disegno nuovo. Le istruzioni per disegnare non stanno nel contesto di nessuno:
   * arrivano con la risposta, a chi chiede qualcosa che non c'è.
   */
  fabbrica(chi: string, detto: string, testo = '', dove = '', posto?: { x: number; z: number; rotDeg?: number }): Esito {
    const d = semplice(detto).trim(), json = /"?pezzi"?\s*:/.test(testo) ? testo : /"?pezzi"?\s*:/.test(detto) ? detto : '';
    // Un luogo che non c'è va detto: costruire altrove in silenzio sarebbe una sorpresa.
    if (dove && !this.isolaPer(chi, dove) && !this.luogo(dove)) return no(this.nonEsiste(dove));
    const edificio = /^(?:il |la |una |un )?(cas[ae]\b|casett|casolar|cottage|vill[ae]\b|villett|baita|capann|edifici|abitazion|palazz)/.test(d);
    // Una casa è fatta di stanze vere, con muri, pavimenti, porte e finestre: disegnata a pezzi veniva una scatola chiusa.
    if (edificio && json) return no(`le case non si disegnano, si fanno a stanze. ${COME_CASA}`);
    if (edificio) return this.nuovaCasa(chi, testo || d, dove);
    if (json) return this.disegna(chi, json === detto ? '' : detto, json, dove, posto);
    if (/^(il |i |la |le |un |una )?(paviment|muro\b|muri\b|paret|port[ae]\b|finestr)/.test(d)) return this.rifinisci(chi, d, testo, dove);
    const luogo = /^(?:una |la )?(?:stanza|luogo|camera nuova|nuov[ao])\s+(.+)/.exec(d)?.[1];
    if (luogo) return this.stanzaIntera(chi, luogo, testo, dove);
    const e = this.costruisci(chi, detto, dove, posto); if (e.ok || !/non è nel catalogo/.test(e.testo)) return e;
    if ((Object.keys(LUOGHI) as LuogoTipo[]).some((t) => d === t)) return this.stanzaIntera(chi, d, testo, dove);
    return no(`"${detto.slice(0, 40)}" non è nel catalogo, ma lo puoi disegnare tu. ${formatoBreve()}\n${COME_CASA}`);
  }
  private disegna(chi: string, detto: string, json: string, dove: string, posto?: { x: number; z: number; rotDeg?: number }): Esito {
    const { bozza, avvisi } = leggiModello(json); if (!bozza) return no(`${avvisi.slice(0, 3).join(' ')} ${formatoBreve()}`);
    if (bozza.pezzi.filter((p) => p.f === 'cubo' && p.d[1] > 1.4 && Math.min(p.d[0], p.d[2]) < 0.4 && Math.max(p.d[0], p.d[2]) > 1.1).length >= 3) return no(`questi sono i muri di una casa, e le case si fanno a stanze. ${COME_CASA}`);
    const nome = (detto.trim() || bozza.nome).slice(0, 40), id = this.idModello(nome), gia = this.s.modelli[id];
    if (gia && gia.di !== chi && chi !== ARCHITETTO) return no(`"${nome}" l'ha disegnato ${gia.di}: scegli un altro nome.`);
    const s = this.suolo(chi, dove);
    // Prima il posto: un disegno che non ci sta non deve restare nel catalogo.
    const messo = this.s.stanze.some((x) => x.furniture.some((f) => f.kind === id)), largo = ingombro(bozza.pezzi), dovEsatto = posto ?? this.postoPer(s, largo);
    if (!messo && !dovEsatto) return no(`in ${s.name} non c'è posto per una cosa così grande. Crea un luogo vuoto con oggetto "stanza prato", poi rifallo lì.`);
    const m = this.salvaModello(chi, { ...bozza, nome }); if (!m.ok) return m;
    const e: Esito = messo ? si(`${nome} rifatto.`) : this.costruisci(chi, id, s.id, dovEsatto!); if (e.ok && chi !== ARCHITETTO) { const x = this.s.modelli[id], fa = cosaFa({ ...x, come: comeSiUsa(x) }), manca = (x.usi ?? []).filter((q) => q.script && !fs.existsSync(path.join(STANZA_DIR, q.script))).map((q) => q.script); e.testo += `${fa ? ` ${fa}` : ' È solo da guardare: non si muove e non fa niente. Se doveva servire a qualcosa rifallo con "usi", o dillo.'}${manca.length ? ` ATTENZIONE: ${manca.join(', ')} non esiste ancora, scrivilo.` : ''}${x.usi?.length ? ' Adesso provalo: azione "usa".' : ''}`; }
    return e.ok && avvisi.length ? si(`${e.testo} ${avvisi.slice(0, 3).join(' ')}`) : e;
  }
  /** "Cucina di mare; muri di legno; pavimento piastrelle bianche; finestre 2; oggetti lampada, pianta": tutto in un'azione, perché ai Claude col ponte le azioni finiscono presto. */
  private stanzaIntera(chi: string, tipo: string, testo: string, dove = ''): Esito {
    const parti = testo.split(/[;\n]+/).map((x) => x.trim()).filter(Boolean), finiture = parti.filter((x) => /^\W*(mur[oi]|paret|paviment|finestr|\d+ finestr|senza finestr)/i.test(x)), oggetti = parti.map((x) => /^\W*(?:oggetti|mobili|arredi|con)\b[\s:]*(.+)/i.exec(x)?.[1]).filter(Boolean).flatMap((x) => x!.split(/,|\se\s/)).map((x) => x.replace(/^(un[ao]?|il|la|lo)\s/i, '').trim()).filter(Boolean).slice(0, 6);
    const nome = parti.find((x) => !finiture.includes(x) && !/^\W*(oggetti|mobili|arredi|con)\b/i.test(x)), quante = this.prima.length;
    // Se nomina una stanza che c'è già vuole rifinire quella, non farne un'altra uguale.
    const gia = nome ? this.s.stanze.find((x) => semplice(x.name) === semplice(nome)) : undefined; if (gia?.di && gia.di !== chi && chi !== ARCHITETTO) return no(`${gia.name} è di ${gia.di}.`);
    if (gia) this.ricorda(); else { const i = this.isolaPer(chi, dove), e = this.nuovaStanza(chi, tipo, nome, i && this.cellaSu(i)); if (!e.ok) return e; }
    const s = gia ?? this.s.stanze[this.s.stanze.length - 1];
    // La prima stanza al coperto che uno si fa è la sua: ci dorme, e nessun altro la tocca.
    if (!gia && chi !== ARCHITETTO && chi !== 'Orb' && !LUOGHI[s.luogo as LuogoTipo]?.fuori && !this.s.stanze.some((x) => x.di === chi)) { s.di = chi; if (!nome) s.name = `Stanza di ${chi}`; if (oggetti.length) s.furniture = s.furniture.filter((f) => f.kind === 'bed').slice(0, 1); if (!s.furniture.some((f) => f.kind === 'bed')) this.metteOggetto(s, 'bed'); }
    const p = progetto(finiture.join(';'), []), fuori = Boolean(LUOGHI[s.luogo as LuogoTipo]?.fuori);
    if (p.muri.c && !fuori) s.muri = p.muri; if (p.pavimento.c) s.pavimento = p.pavimento; if (p.finestre !== undefined && !fuori) s.finestre = p.finestre;
    const mancano = oggetti.filter((o) => !gia || !this.cose(s).some((c) => semplice(this.nomeDi(c)) === semplice(o))).map((o) => { const r = this.costruisci(chi, o, s.id); return r.ok ? '' : /catalogo/.test(r.testo) ? `${o} non è nel catalogo` : r.testo.replace(/^NON FATTO: /, ''); }).filter(Boolean);
    this.prima.splice(quante + 1); this.cambia(true);
    const uguale = s.di === chi ? this.somiglia(s) : '';
    return si(`${s.name} ${gia ? 'c\'era già: ho lavorato su quella' : 'esiste'}${finiture.length ? ', rifinita' : ''}. Oggetti: ${this.cose(s).map((c) => this.nomeDi(c)).join(', ') || 'nessuno'}.${mancano.length ? ` Non messi: ${mancano.join('; ')}.` : ''}${uguale}`);
  }
  /** Una stanza in poche parole: serve a chi deve farne una diversa. */
  inPoche(s: Stanza): string { const m = muriDi(s); return `${s.name}: muri ${[m.m, m.c].filter(Boolean).join(' ') || s.theme}, pavimento ${s.pavimento?.m ?? 'di serie'}, ${this.cose(s).filter((c) => c.kind !== 'bed' && c.kind !== 'tappeto').map((c) => this.nomeDi(c)).slice(0, 5).join(', ') || 'vuota'}`; }
  /** Se la stanza di uno è quasi uguale a quella di un altro glielo dice, una volta sola. */
  private somiglia(s: Stanza): string {
    const k = `simile:${s.di}`; if (this.s.ultimi[k]) return ''; const cose = (x: Stanza) => new Set(x.furniture.filter((c) => c.kind !== 'bed' && c.kind !== 'tappeto').map((c) => c.kind)), mie = cose(s); if (mie.size < 2) return '';
    const x = this.s.stanze.find((y) => y.di && y !== s && [...cose(y)].filter((c) => mie.has(c)).length / Math.min(mie.size, cose(y).size || 1) >= 0.6 && muriDi(y).m === muriDi(s).m); if (!x) return '';
    this.s.ultimi[k] = Date.now(); return ` È quasi uguale a quella di ${x.di}: cambia materiali e oggetti finché non si capisce che è tua.`;
  }
  /** Una casa intera in un colpo: stanze attaccate fra loro, con la porta verso il prato. */
  private nuovaCasa(chi: string, testo: string, dove: string): Esito {
    const dentro = (Object.keys(LUOGHI) as LuogoTipo[]).filter((t) => !LUOGHI[t].fuori), p = progetto(testo, dentro);
    // Chi abita qui e dice "casa" senza nominare stanze vuole la sua, una. Salotto, cucina e camera insieme solo all'Architetto e a Orb.
    const isola = this.isolaPer(chi, dove), haCasa = this.s.stanze.some((s) => s.di === chi);
    if (!p.stanze.length && chi !== ARCHITETTO && chi !== 'Orb' && !(isola && haCasa)) { if (!this.camera(chi, isola && this.cellaSu(isola))) return no(`l'isola è piena (${MAX_STANZE} luoghi).`); const mia = this.s.stanze.find((s) => s.di === chi)!, e = this.stanzaIntera(chi, 'camera', `${mia.name};${testo}`); this.vai(chi, mia.id); return e.ok ? si(`${e.testo} È la tua stanza, con il tuo letto. Se ne vuoi altre dille per nome, per esempio "cucina, salotto".`) : e; }
    const tipi = (p.stanze.length ? p.stanze : isola && haCasa ? ['salotto', 'camera'] : ['salotto', 'cucina', 'camera']) as LuogoTipo[];
    if (this.s.stanze.length + tipi.length > MAX_STANZE) return no(`sull'isola restano ${MAX_STANZE - this.s.stanze.length} posti per nuove stanze.`);
    const qui = (dove && this.luogo(dove)) || this.stanza(this.chi(chi).stanza), occupata = (x: number, z: number) => this.s.stanze.some((s) => s.gridX === x && s.gridZ === z), fatte: Stanza[] = [];
    // La prima dietro a un luogo all'aperto, così la facciata guarda chi arriva; le altre accanto, poi dietro.
    const aperti = [qui, ...this.s.stanze].filter((s) => LUOGHI[s.luogo as LuogoTipo]?.fuori);
    this.ricorda();
    for (const t of tipi) {
      const basi = fatte.length ? fatte : aperti.length ? aperti : this.s.stanze, lati = fatte.length ? [[1, 0], [-1, 0], [0, -1], [0, 1]] : [[0, -1], [-1, 0], [1, 0], [0, 1]];
      const su = isola && this.cellaSu(isola, fatte.length ? fatte : isola.stanze), posto = su ? { x: su.gridX, z: su.gridZ } : lati.flatMap(([x, z]) => basi.map((b) => ({ x: b.gridX + x, z: b.gridZ + z }))).find((q) => !occupata(q.x, q.z)) ?? this.s.stanze.flatMap((b) => lati.map(([x, z]) => ({ x: b.gridX + x, z: b.gridZ + z }))).find((q) => !occupata(q.x, q.z))!;
      const s = { ...stanzaDa(t, posto.x, posto.z), ...(p.muri.c ? { muri: p.muri } : {}), ...(p.pavimento.c ? { pavimento: p.pavimento } : {}), ...(p.finestre !== undefined ? { finestre: p.finestre } : {}) };
      fatte.push(s); this.s.stanze = [...this.s.stanze, s];
    }
    this.sullaTerra(); const nomi = fatte.map((s) => s.name).join(', '); this.vai(chi, fatte[0].id);
    this.racconta(chi, `Ha costruito una casa: ${nomi}.`, 'costruito'); this.cambia(true);
    return si(`Casa fatta, arredata e con le porte aperte: ${nomi}. Per rifinirla: oggetto "muri", "pavimento" o "finestre", in dove la stanza.`);
  }
  /** Una cosa grande come una casa sta solo al centro: in un angolo uscirebbe dalla stanza. */
  private porteDi(s: Stanza) { return porteAperte(this.s.stanze, s, uscite(this.s.stanze as any, (x: any) => Boolean(LUOGHI[x.luogo as LuogoTipo]?.fuori)).has(s.id)); }
  /** Le vie d'uscita restano sempre libere, chiunque ci metta qualcosa: l'oggetto si sposta nel posto buono più vicino. */
  private liberaUscite() {
    for (const s of this.s.stanze) { const porte = this.porteDi(s); if (!porte.length) continue; for (const lista of ['furniture', 'builtObjects'] as const) for (const c of [...s[lista]]) {
      if (!ostruisce(c, porte, corpoDi)) continue; const senza = { ...s, [lista]: s[lista].filter((x) => x !== c) }, fuori = Boolean(LUOGHI[s.luogo as LuogoTipo]?.fuori);
      const p = postoSensato(senza, corpoDi(c), porte, corpoDi, { x: c.x, z: c.z }, fuori) ?? postoSensato(senza, { ...corpoDi(c), kind: undefined, muro: false }, porte, corpoDi, { x: c.x, z: c.z }, fuori); if (p) s[lista] = s[lista].map((x) => (x === c ? { ...c, ...p } : x)) as any;
    } }
  }
  /** Il posto giusto per una cosa, il più vicino possibile a dove la si voleva. */
  private sensato(s: Stanza, c: Cosa, voglio?: { x: number; z: number }) { return postoSensato(s, corpoDi(c), this.porteDi(s), corpoDi, voglio, Boolean(LUOGHI[s.luogo as LuogoTipo]?.fuori)); }
  private postoPer(s: Stanza, raggio: number) { return raggio < 95 ? postoLibero(s, raggio, raggioDi) : this.cose(s).every((c) => Math.hypot(c.x, c.z) >= (raggio + raggioDi(c)) * 0.8) ? { x: 0, z: 0 } : null; }
  /** Pavimento, muri e porte di una stanza. */
  private rifinisci(chi: string, cosa: string, testo: string, dove: string): Esito {
    const s = this.suolo(chi, dove, /paviment/.test(cosa) ? 'ovunque' : 'dentro'), t = semplice(`${cosa} ${testo}`); if (s.id.startsWith('terra:')) return no(`${s.name} è terra nuda: prima costruisci una stanza, con oggetto "stanza studio" e dove "${s.name}".`);
    if (/port[ae]\b/.test(cosa)) {
      const lati = { nord: 'north', sud: 'south', est: 'east', ovest: 'west' } as const, k = (['nord', 'sud', 'ovest', 'est'] as const).find((x) => new RegExp(`\\b${x}\\b`).test(t)); if (!k) return no('di\' quale porta in "testo": apri o chiudi, e nord, sud, est o ovest.');
      const chiude = /chiud|mura/.test(t); this.ricorda(); s.closedDoors = [...(s.closedDoors ?? []).filter((x) => x !== lati[k]), ...(chiude ? [lati[k]] : [])];
      this.racconta(chi, `Ha ${chiude ? 'chiuso' : 'aperto'} la porta a ${k} di ${s.name}.`, 'costruito'); this.cambia(true); return si(`Porta a ${k} di ${s.name} ${chiude ? 'chiusa' : 'aperta'}.`);
    }
    if (/finestr/.test(cosa)) {
      if (LUOGHI[s.luogo as LuogoTipo]?.fuori) return no(`${s.name} è all'aperto: niente finestre.`);
      const n = progetto(`finestre ${testo || cosa.replace(/^(le |la |una )?finestr\w*/, '')}`, []).finestre!; this.ricorda(); s.finestre = n; this.racconta(chi, `Ha cambiato le finestre di ${s.name}.`, 'costruito'); this.cambia(true); return si(`${s.name}: ${n || 'nessuna'} finestre per ogni muro che dà fuori.`);
    }
    const terra = /paviment/.test(cosa), f = finitura(testo || cosa, terra ? PER_TERRA : PER_MURI); if (!f.c) return no('di\' in "testo" materiale e colore. Pavimento: legno, piastrelle, mattoni, pietra, tappeto. Muri: intonaco, mattoni, legno, pietra, carta da parati, piastrelle.');
    if (!terra && LUOGHI[s.luogo as LuogoTipo]?.fuori) return no(`${s.name} è all'aperto e non ha muri. Per averli: oggetto "stanza studio".`);
    this.ricorda(); if (terra) s.pavimento = { c: f.c, m: f.m ?? s.pavimento?.m }; else s.muri = { c: f.c, m: f.m ?? muriDi(s).m };
    this.racconta(chi, `Ha rifatto ${terra ? 'il pavimento' : 'i muri'} di ${s.name}.`, 'costruito'); this.cambia(true); return si(`${terra ? 'Pavimento rifatto' : 'Muri rifatti'} in ${s.name}.`);
  }
  costruisci(chi: string, detto: string, dove?: string, posto?: { x: number; z: number; rotDeg?: number }): Esito {
    const d = semplice(detto), padrone = chi === ARCHITETTO || Boolean(this.s.abitanti[chi]?.amico), tutti = [...(padrone ? Object.keys(OGGETTI) : COSTRUIBILI), ...new Set([...Object.keys(this.s.modelli).filter((k) => !diSerie(k)), ...Object.keys(SCUOLA)])], nomeK = (k: string) => semplice(voce(k)!.nome);
    const tipo = tutti.find((k) => k === detto || nomeK(k) === d) ?? tutti.find((k) => d.length > 2 && (nomeK(k).includes(d) || d.includes(nomeK(k))));
    const gemello = tipo && UNICI.has(tipo) ? this.s.stanze.find((s) => s.furniture.some((f) => f.kind === tipo)) : undefined; if (gemello) return no(`${voce(tipo!)!.nome} c'è già in ${gemello.name}: ce n'è una sola per isola. Puoi spostarla.`);
    if (!tipo) return no(`"${detto}" non è nel catalogo. Si può costruire: ${this.catalogo()}.`);
    const v = voce(tipo)!; let s = this.suolo(chi, dove, v.dove); const fuori = Boolean(LUOGHI[s.luogo as LuogoTipo]?.fuori);
    // L'Architetto mette quello che vuole dove vuole.
    if (!padrone) if ((v.dove === 'fuori' && !fuori) || (v.dove === 'dentro' && fuori)) return no(`${v.nome} va ${v.dove === 'fuori' ? "all'aperto" : 'al coperto'}, e ${s.name} no. ${s.id.startsWith('terra:') ? `Lì prima serve una stanza: oggetto "stanza studio", dove "${s.name}".` : 'Scegli un altro luogo.'}`);
    if (this.cose(s).length >= MAX_OGGETTI_STANZA) return no(`${s.name} è piena.`);
    // L'Architetto mette dove vuole. Gli altri dicono dove, e la regola trova il posto sensato più vicino.
    const p = padrone && posto ? posto : (this.sensato(s, { kind: tipo }, posto) ?? this.postoPer(s, v.raggio));
    if (!p) return no(`in ${s.name} non c'è posto.`);
    const vera = this.concreta(chi, s); if ('ok' in vera) return vera as Esito; if (s === vera) this.ricorda(); s = vera as Stanza;
    const cosa: Cosa = { instanceId: `${tipo.replace(':', '-')}-${randomUUID().slice(0, 8)}`, kind: tipo, x: stringi(Math.round(p.x), -LIMITE, LIMITE), z: stringi(Math.round(p.z), -LIMITE, LIMITE), rotDeg: (p as { rotDeg?: number }).rotDeg ?? (fuori ? 0 : versoDentro(p.x, p.z)), active: !modelloDi(tipo)?.usi?.some((q) => q.accende), di: chi };
    s.furniture = [...s.furniture, cosa];
    if (!padrone) { const a = this.chi(chi); this.metti(a, s, cosa); a.fa = 'costruisce'; a.prossima = Date.now() + 60_000; }
    this.racconta(chi, `${v.nome}: costruzione finita in ${s.name}.`, 'costruito');
    this.cambia(true);
    return si(`${v.nome} ora è in ${s.name}.`);
  }
  catalogo() { return [...COSTRUIBILI, ...new Set([...Object.keys(this.s.modelli).filter((k) => !diSerie(k)), ...Object.keys(SCUOLA)])].map((k) => voce(k)!.nome).join(', '); }
  private idModello(nome: string) { return `mio:${semplice(nome).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'oggetto'}`; }
  /** Un modello disegnato da un'AI: con `tipo` cambia l'aspetto di quello che c'è già, ovunque sia. */
  salvaModello(chi: string, b: Bozza, tipo?: string): Esito & { id?: string } {
    const id = tipo && voce(tipo) ? tipo : this.idModello(b.nome);
    if (!this.s.modelli[id] && Object.keys(this.s.modelli).length >= MAX_MODELLI) return no(`ci sono già ${MAX_MODELLI} modelli: togline uno.`);
    const v = diSerie(id) ? OGGETTI[id] : null, prima = this.s.modelli[id];
    this.s.modelli = { ...this.s.modelli, [id]: { id, nome: v?.nome ?? (tipo && prima ? prima.nome : b.nome), cosa: v?.cosa ?? (b.cosa || prima?.cosa || ''), pezzi: b.pezzi, raggio: ingombro(b.pezzi), ...(v ? {} : { come: b.come ?? prima?.come, ...(b.usi ?? prima?.usi ? { usi: b.usi ?? prima?.usi } : {}) }), ...(b.anima ?? (b.pezzi.some((p) => p.n) ? prima?.anima : undefined) ? { anima: b.anima ?? prima?.anima } : {}), di: chi, t: new Date().toISOString() } };
    impostaModelli(this.s.modelli); const nome = voce(id)!.nome;
    this.racconta(chi, prima || v ? `Ha ridisegnato ${nome}.` : `Ha disegnato un oggetto nuovo: ${nome}.`, 'costruito'); this.cambia(true);
    return { ...si(prima || v ? `${nome} ha un aspetto nuovo.` : `${nome} è nel catalogo.`), id };
  }
  /** Un oggetto di serie torna com'era; uno disegnato sparisce anche dall'isola. */
  togliModello(id: string): Esito {
    const m = modelloDi(id); if (!m || !this.s.modelli[id]) return no('quel modello non c\'è più.');
    const { [id]: _via, ...resto } = this.s.modelli; this.s.modelli = resto; impostaModelli(resto); this.sistema(); this.cambia(true);
    return si(diSerie(id) ? `${m.nome} è tornato com'era.` : `${m.nome} tolto dal catalogo.`);
  }
  nuovaStanza(chi: string, detto: string, nome?: string, dove?: { gridX: number; gridZ: number }): Esito {
    const d = semplice(detto), tipi = Object.keys(LUOGHI) as LuogoTipo[];
    const tipo = tipi.find((t) => t === d || semplice(LUOGHI[t].nome) === d) ?? tipi.find((t) => d.includes(t));
    if (!tipo) return no(`tipo di luogo sconosciuto. Scegli fra: ${tipi.map((t) => LUOGHI[t].nome).join(', ')}.`);
    const l = LUOGHI[tipo];
    const tetto = chi === ARCHITETTO || this.s.abitanti[chi]?.amico ? MAX_STANZE_TUE : MAX_STANZE; if (this.s.stanze.length >= tetto) return no(`l'isola è piena (${tetto} luoghi).`);
    if (dove) { const perche = siPuo('stanza', dove, this.s.stanze, this.s.terreno ?? []); if (perche) return no(perche); }
    const occupate = new Set(this.s.stanze.map((s) => `${s.gridX},${s.gridZ}`));
    // Senza dire dove si resta sull'isola principale: gli isolotti si scelgono apposta.
    const libere = (this.isole()[0]?.stanze ?? this.s.stanze).flatMap((s) => [[0, -1], [0, 1], [1, 0], [-1, 0]].map(([x, z]) => ({ gridX: s.gridX + x, gridZ: s.gridZ + z }))).filter((p) => !occupate.has(`${p.gridX},${p.gridZ}`));
    // Al coperto dietro, all'aperto davanti: così una stanza nuova non nasconde le altre. E il più raccolte possibile.
    const mx = this.s.stanze.reduce((t, s) => t + s.gridX, 0) / this.s.stanze.length, mz = this.s.stanze.reduce((t, s) => t + s.gridZ, 0) / this.s.stanze.length, peso = (q: { gridX: number; gridZ: number }) => Math.hypot(q.gridX - mx, q.gridZ - mz) + (l.fuori ? -q.gridZ : q.gridZ) * 0.35;
    libere.sort((a, b) => peso(a) - peso(b));
    const p = dove ?? libere[0];
    this.ricorda();
    const s = stanzaDa(tipo, p.gridX, p.gridZ, senzaVirgolette(nome ?? '').slice(0, 30));
    s.furniture = s.furniture.filter((f) => !UNICI.has(f.kind) || !this.s.stanze.some((x) => x.furniture.some((g) => g.kind === f.kind)));
    s.fatta = chi; this.s.stanze = [...this.s.stanze, s]; this.sullaTerra(); if (!l.fuori) this.sgombra(s);
    this.racconta(chi, `Un luogo nuovo sull'isola: ${s.name}.`, 'costruito');
    this.cambia(true);
    return si(`${s.name} esiste. ${this.vai(chi, s.id).testo}`);
  }
  /** Chi stava sulla terra nuda dove adesso c'è una stanza, ci sta dentro. */
  private sullaTerra() { for (const a of Object.values(this.s.abitanti)) if (a.stanza.startsWith('terra:') && !a.amico && a.id !== ARCHITETTO) a.stanza = this.stanza(a.stanza).id; }
  /** Una casa nuova si fa largo: gli alberi del giardino accanto non restano contro i suoi muri. */
  private sgombra(s: Stanza) {
    const ARIA = 118, B = 180;
    for (const q of this.s.stanze) {
      const dx = s.gridX - q.gridX, dz = s.gridZ - q.gridZ; if (Math.abs(dx) + Math.abs(dz) !== 1 || !LUOGHI[q.luogo as LuogoTipo]?.fuori) continue;
      q.furniture = q.furniture.flatMap((f) => {
        if (!['albero', 'pino', 'palma', 'cespuglio', 'sasso'].includes(f.kind)) return [f]; const lungo = dx ? f.x * dx : f.z * dz; if (B - lungo >= ARIA) return [f];
        const n = { ...f, x: dx ? dx * (B - ARIA) : f.x, z: dz ? dz * (B - ARIA) : f.z }; return q.furniture.some((g) => g !== f && g.kind !== 'tappeto' && Math.hypot(g.x - n.x, g.z - n.z) < (raggioDi(g) + raggioDi(f)) * 0.7) ? [] : [n];
      });
    }
  }
  // ── Il cantiere dell'Architetto ──
  /** Un pezzo di terra in più. Alberi, pietre, erba e spiaggia ci crescono da soli. */
  metteTerreno(gridX: number, gridZ: number): Esito {
    const perche = siPuo('terreno', { gridX, gridZ }, this.s.stanze, this.s.terreno ?? []); if (perche) return no(perche);
    this.ricorda(); this.s.terreno = [...(this.s.terreno ?? []), chiave(gridX, gridZ)]; this.cambia(true); return si('');
  }
  /** Una stanza torna terreno; il terreno torna mare. */
  togliDa(gridX: number, gridZ: number): Esito {
    const s = this.s.stanze.find((x) => x.gridX === gridX && x.gridZ === gridZ); if (s) return this.demolisci('stanza', s.id);
    const perche = siPuo('togli', { gridX, gridZ }, this.s.stanze, this.s.terreno ?? []); if (perche) return no(perche);
    this.ricorda(); const k = chiave(gridX, gridZ); this.s.terreno = (this.s.terreno ?? []).filter((x) => x !== k); this.sullaTerra(); this.cambia(true); return si('');
  }
  /** Di chi è una stanza. Chi ne aveva già una si trasferisce: quella di prima resta, senza padrone. */
  assegna(id: string, nome: string): Esito {
    const s = this.s.stanze.find((x) => x.id === id); if (!s) return no('quella stanza non c\'è più.'); if (nome && LUOGHI[s.luogo as LuogoTipo]?.fuori) return no('si assegna una stanza al coperto: lì ci si dorme.'); if ((s.di ?? '') === nome) return si('È già così.');
    this.ricorda(); const suo = (x: Stanza) => (x.di ? x.name === `Stanza di ${x.di}` : false), tipo = LUOGHI[s.luogo as LuogoTipo]?.nome ?? 'Stanza', diSerie = suo(s) || s.name === tipo;
    if (nome) for (const x of this.s.stanze) if (x.di === nome) { if (suo(x)) x.name = LUOGHI[x.luogo as LuogoTipo]?.nome ?? 'Stanza'; x.di = undefined; }
    s.di = nome || undefined; if (diSerie) s.name = nome ? `Stanza di ${nome}` : tipo; if (nome) this.metteOggetto(s, 'bed');
    this.cambia(true); return si(nome ? `${s.name} è di ${nome}.` : `${s.name} non è più di nessuno.`);
  }
  /** Un albero o una pietra dell'isola, spostati o tolti. */
  ritocca(id: string, dove: { x: number; z: number; tipo: string; scala: number } | null): Esito {
    if (!/^-?\d{1,3},-?\d{1,3}:\d{1,2}$/.test(id)) return no('quella pianta non c\'è.'); const n = this.s.natura ?? {}; if (!(id in n) && Object.keys(n).length >= 400) return no('hai spostato tantissime piante: di più non ci stanno.');
    if (dove && (![dove.x, dove.z, dove.scala].every(Number.isFinite) || !['albero', 'pino', 'palma', 'cespuglio', 'sasso'].includes(dove.tipo))) return no('posizione non valida.');
    this.ricorda(); this.s.natura = { ...n, [id]: dove && { x: Math.round(dove.x * 100) / 100, z: Math.round(dove.z * 100) / 100, tipo: dove.tipo as Pianta, scala: stringi(dove.scala, 0.5, 1.6) } }; this.cambia(true); return si('');
  }
  /** Un oggetto disegnato da Orb, con le sue parti. Con lo stesso nome sostituisce il suo di prima. */
  disegnato(chi: string, o: { name: string; description?: string; parts: any[]; scriptPath?: string; fnType?: string; fnConfig?: any; code?: string }, dove?: string, posto?: { x?: number; z?: number }): Esito {
    let s = this.suolo(chi, dove); const nome = String(o.name).slice(0, 48);
    for (const st of this.s.stanze) {
      const i = st.builtObjects.findIndex((b) => semplice(b.name) === semplice(nome));
      if (i < 0) continue;
      if (st.builtObjects[i].author !== 'ai') return no(`"${nome}" è dell'Architetto: scegli un altro nome.`);
      st.builtObjects = st.builtObjects.map((b, k) => (k === i ? { ...b, ...o, name: b.name } : b));
      this.racconta(chi, `Ha rifatto «${nome}» in ${st.name}.`, 'costruito'); this.cambia(true);
      return si(`«${nome}» rifatto in ${st.name}.`);
    }
    if (this.s.stanze.flatMap((x) => x.builtObjects).filter((b) => b.author === 'ai').length >= 40) return no('ci sono già 40 oggetti disegnati: togline uno.');
    if (this.cose(s).length >= MAX_OGGETTI_STANZA) return no(`${s.name} è piena.`);
    const entro = (v: unknown) => (v !== null && v !== '' && Number.isFinite(Number(v)) ? stringi(Number(v), -130, 130) : null);
    const [x, z] = [entro(posto?.x), entro(posto?.z)];
    const voglio = x !== null && z !== null ? { x, z } : undefined, p = chi === ARCHITETTO && voglio ? voglio : (this.sensato(s, { x: 0, z: 0 }, voglio) ?? postoLibero(s, 36, raggioDi));
    if (!p) return no(`in ${s.name} non c'è posto.`);
    const vera = this.concreta(chi, s); if ('ok' in vera) return vera as Esito; s = vera as Stanza;
    const cosa: Cosa = { id: `built-${randomUUID().slice(0, 8)}`, description: '', fnType: 'ai_trigger', executionMode: 'model_decide', code: '', fnConfig: { label: 'Usa' }, ...o, name: nome, author: 'ai', di: chi, ...p, rotDeg: LUOGHI[s.luogo as LuogoTipo]?.fuori ? 0 : versoDentro(p.x, p.z), active: true, createdAt: new Date().toISOString() };
    s.builtObjects = [...s.builtObjects, cosa];
    const a = this.chi(chi); this.metti(a, s, cosa); a.fa = 'costruisce'; a.prossima = Date.now() + 60_000;
    this.racconta(chi, `Ha costruito «${nome}» in ${s.name}.`, 'costruito'); this.cambia(true);
    return si(`«${nome}» ora è in ${s.name}.`);
  }
  /** Chi l'ha messo può spostarlo o toglierlo. L'Architetto può tutto. */
  private suo(chi: string, detto: string): { cosa: Cosa; dove: Stanza } | Esito {
    const t = this.oggetto(detto, this.stanza(this.chi(chi).stanza));
    if (!t) return no(`"${detto}" non c'è.`);
    if (chi !== ARCHITETTO && t.cosa.di !== chi && t.cosa.author !== 'ai') return no(`${this.nomeDi(t.cosa)} non l'hai costruito tu.`);
    return t;
  }
  sposta(chi: string, detto: string, dove?: string, posto?: { x?: number; z?: number; rotDeg?: number }): Esito {
    const t = this.suo(chi, detto); if ('ok' in t) return t;
    const { cosa, dove: da } = t, v = voce(cosa.kind), meta = dove && this.isolaPer(chi, dove) ? this.concreta(chi, this.suolo(chi, dove, v?.dove)) : (dove && this.luogo(dove)) || da; if ('ok' in meta) return meta as Esito; const a = meta as Stanza;
    if (chi !== ARCHITETTO && v && v.dove !== 'ovunque' && (v.dove === 'fuori') !== Boolean(LUOGHI[a.luogo as LuogoTipo]?.fuori)) return no(`${v.nome} lì non può stare.`);
    const numero = (n: unknown, base: number) => (n !== undefined && n !== null && Number.isFinite(Number(n)) ? stringi(Number(n), -LIMITE, LIMITE) : base);
    const voglio = a !== da && posto?.x === undefined ? undefined : { x: numero(posto?.x, cosa.x), z: numero(posto?.z, cosa.z) }, senza = { ...a, furniture: a.furniture.filter((x) => x !== cosa), builtObjects: a.builtObjects.filter((x) => x !== cosa) };
    const buono = chi === ARCHITETTO && voglio ? null : this.sensato(senza, cosa, voglio), p = buono ? { x: buono.x, z: buono.z } : voglio ?? postoLibero(a, raggioDi(cosa), raggioDi);
    if (!p) return no(`in ${a.name} non c'è posto.`);
    // Se un agente lo porta a un altro muro senza dire come girarlo, si gira da solo. Quando sposta l'Architetto decide la pagina.
    const girato = buono ? buono.rotDeg : posto?.rotDeg !== undefined && Number.isFinite(Number(posto.rotDeg)) ? Number(posto.rotDeg) : chi !== ARCHITETTO && !LUOGHI[a.luogo as LuogoTipo]?.fuori && (cosa.rotDeg ?? 0) === versoDentro(cosa.x, cosa.z) ? versoDentro(p.x, p.z) : cosa.rotDeg;
    const nuova = { ...cosa, ...p, rotDeg: girato };
    const k = cosa.kind ? 'furniture' : 'builtObjects';
    da[k] = da[k].filter((x) => x !== cosa); a[k] = [...a[k], nuova];
    this.cambia(true);
    return si(`${this.nomeDi(cosa)} spostato${a !== da ? ` in ${a.name}` : ''}.`);
  }
  togli(chi: string, detto: string): Esito {
    // Una stanza intera: solo se l'ha fatta chi la toglie, e mai quella dove qualcuno abita.
    const d = semplice(detto).replace(/^(la|il|lo) /, ''), st = this.s.stanze.find((s) => semplice(s.name) === d);
    if (st && chi !== ARCHITETTO) {
      if (st.di) return no(st.di === chi ? `${st.name} è casa tua: per toglierla ci pensa l'Architetto.` : `${st.name} è di ${st.di}.`);
      if (st.fatta !== chi && !(st.fatta === undefined && semplice(st.name).startsWith(`stanza di ${semplice(chi)}`))) return no(`${st.name} non l'hai fatta tu.`);
      if (this.s.stanze.length === 1) return no('è l\'unico luogo dell\'isola.');
      this.ricorda(); this.senza(st); this.sistema(); this.racconta(chi, `Ha tolto ${st.name}.`, 'costruito'); this.cambia(true); return si(`${st.name} tolta.`);
    }
    const t = this.suo(chi, detto); if ('ok' in t) return t;
    if (chi === ARCHITETTO) this.ricorda();
    const k = t.cosa.kind ? 'furniture' : 'builtObjects';
    t.dove[k] = t.dove[k].filter((x) => x !== t.cosa);
    this.racconta(chi, `Ha tolto ${this.nomeDi(t.cosa)} da ${t.dove.name}.`); this.cambia(true);
    return si(`${this.nomeDi(t.cosa)} tolto.`);
  }
  /** Le modifiche fatte dall'Architetto trascinando le cose nella pagina. */
  modifica(m: Modifica[]) { if (Array.isArray(m) && m.length) { this.ricorda(); this.s.stanze = applica(this.s.stanze, m.slice(0, 60)); this.sistema(); this.cambia(true); } }
  private prima: Istante[] = [];
  /** Prima di cambiare si tiene com'era, anche su disco: "annulla" funziona pure dopo un riavvio. */
  private ricorda() { const ora: Istante = structuredClone({ stanze: this.s.stanze, terreno: this.s.terreno ?? [], natura: this.s.natura ?? {} }); this.prima = [...this.prima, ora].slice(-30); try { fs.writeFileSync(`${FILE()}.prima`, JSON.stringify(ora)); } catch { /* resta in memoria */ } }
  /** Un'isola senza niente resta un prato, e nessuno resta in un luogo che non c'è più. */
  private sistema() {
    if (!this.s.stanze.length) this.s.stanze = [stanzaDa('prato', 0, 0)];
    // Un oggetto il cui modello non c'è più non si saprebbe disegnare.
    for (const s of this.s.stanze) if (s.furniture.some((f) => !voce(f.kind))) s.furniture = s.furniture.filter((f) => voce(f.kind));
    this.sullaTerra(); const ci = { has: (id: string) => this.s.stanze.some((s) => s.id === id) || Boolean(this.terraNuda(id)) };
    for (const a of Object.values(this.s.abitanti)) if (!ci.has(a.stanza) && !((a.amico || a.id === ARCHITETTO) && a.stanza.startsWith('terra:'))) { this.metti(a, this.casa); a.fa = 'si guarda intorno'; }
    if (!ci.has(this.s.gatto.stanza)) Object.assign(this.s.gatto, { stanza: this.casa.id, x: 40, z: 60 });
  }
  /** Tutto ciò che ha messo qualcuno: oggetti, stanze che ha fatto lui e la terra che ha aggiunto, se nel frattempo nessun altro ci ha costruito. */
  viaTutto(nome: string, terre: string[] = []): number {
    const suo = (c: Cosa) => c.di === nome; let quante = 0; this.ricorda();
    for (const s of this.s.stanze) { const p = s.furniture.length; if (s.furniture.some(suo)) s.furniture = s.furniture.filter((f) => !suo(f)); quante += p - s.furniture.length; }
    for (const s of [...this.s.stanze]) if (s.fatta === nome && !s.di && !s.furniture.length && !s.builtObjects.length && this.s.stanze.length > 1) { this.senza(s); if (!terre.includes(chiave(s.gridX, s.gridZ))) this.s.terreno = this.s.terreno!.filter((k) => k !== chiave(s.gridX, s.gridZ)); quante++; }
    const piene = new Set(this.s.stanze.map((s) => chiave(s.gridX, s.gridZ))); this.s.terreno = (this.s.terreno ?? []).filter((k) => !terre.includes(k) || piene.has(k));
    this.sistema(); if (quante) this.racconta(ARCHITETTO, `Ha tolto ciò che aveva costruito ${nome}.`); this.cambia(true); return quante;
  }
  /** Via una stanza: sotto resta la terra. */
  private senza(s: Stanza) { this.s.stanze = this.s.stanze.filter((x) => x !== s); const k = chiave(s.gridX, s.gridZ); if (!this.s.terreno?.includes(k)) this.s.terreno = [...(this.s.terreno ?? []), k]; }
  /** Demolire: un luogo, ciò che c'è dentro, o tutta l'isola. Solo l'Architetto. */
  demolisci(cosa: 'stanza' | 'dentro' | 'tutto', id = ''): Esito {
    const s = this.s.stanze.find((x) => x.id === id);
    if (cosa !== 'tutto' && !s) return no('quel luogo non c\'è più.');
    this.ricorda();
    if (cosa === 'tutto') { this.s.stanze = []; this.s.terreno = []; this.s.natura = {}; } else if (cosa === 'stanza') this.senza(s!); else { s!.furniture = []; s!.builtObjects = []; }
    this.sistema(); this.racconta(ARCHITETTO, cosa === 'tutto' ? "Ha demolito tutta l'isola." : cosa === 'stanza' ? `Ha demolito ${s!.name}.` : `Ha svuotato ${s!.name}.`); this.cambia(true);
    return si(cosa === 'tutto' ? 'Isola demolita: resta un prato.' : cosa === 'stanza' ? `${s!.name} demolito.` : `${s!.name} è vuoto.`);
  }
  annullaDemolizione(): Esito {
    // I file di una volta tenevano solo le stanze.
    let p = this.prima.pop(); if (!p) try { const v = JSON.parse(fs.readFileSync(`${FILE()}.prima`, 'utf8')); p = Array.isArray(v) ? { stanze: v, terreno: this.s.terreno ?? [], natura: this.s.natura ?? {} } : v; } catch { /* niente da annullare */ }
    if (!p?.stanze?.length) return no('non c\'è niente da annullare.');
    this.s.stanze = p.stanze; this.s.terreno = p.terreno; this.s.natura = p.natura; const altra = this.prima.at(-1); try { if (altra) fs.writeFileSync(`${FILE()}.prima`, JSON.stringify(altra)); else fs.rmSync(`${FILE()}.prima`, { force: true }); } catch { /* si riscrive */ }
    this.sistema(); this.racconta(ARCHITETTO, "Ha rimesso l'isola com'era."); this.cambia(true); return si("L'isola è tornata com'era.");
  }
  metteOggetto(s: Stanza, kind: Tipo): Cosa | null {
    if (s.furniture.some((f) => f.kind === kind)) return null;
    const p = this.sensato(s, { kind }) ?? postoLibero(s, OGGETTI[kind].raggio, raggioDi); if (!p) return null;
    const c: Cosa = { instanceId: `${kind}-${randomUUID().slice(0, 8)}`, kind, rotDeg: LUOGHI[s.luogo as LuogoTipo]?.fuori ? 0 : versoDentro(p.x, p.z), ...p, active: true };
    s.furniture = [...s.furniture, c]; this.cambia(true);
    return c;
  }

  // ── Il tempo che passa ──
  batti(adesso = Date.now()) {
    const h = oraVista(this.s.ora, new Date(adesso));
    legami.nasce(this);
    if (soloChat()) return; // nessuno la guarda: niente meteo, niente passeggiate
    this.tempo(adesso, h);
    this.gente(adesso, h);
  }
  private tempo(adesso: number, h: number) {
    if (this.s.fenomeno && this.s.fenomeno.fino < adesso) { this.s.fenomeno = undefined; this.cambia(); }
    if (this.s.musica && this.s.musica.fino < adesso) { this.s.musica = undefined; this.cambia(); }
    if (adesso < this.s.meteoFino) return;
    const prima = this.s.meteo, inverno = [11, 0, 1].includes(new Date(adesso).getMonth()), r = Math.random();
    this.s.meteo = r < 0.46 ? 'sereno' : r < 0.68 ? 'nuvoloso' : r < 0.88 ? (inverno ? 'neve' : 'pioggia') : r < 0.94 ? (inverno ? 'pioggia' : 'temporale') : 'nebbia';
    this.s.meteoFino = adesso + (0.7 + Math.random() * 1.8) * ORA;
    if (/pioggia|temporale/.test(prima) && this.s.meteo === 'sereno' && !eNotte(h)) { this.s.fenomeno = { tipo: 'arcobaleno', fino: adesso + 20 * 60_000 }; this.racconta('Isola', 'È uscito un arcobaleno sul mare.', 'evento'); }
    else if (this.s.meteo === 'sereno' && eNotte(h) && Math.random() < 0.6) { this.s.fenomeno = { tipo: 'stelle cadenti', fino: adesso + 25 * 60_000 }; this.racconta('Isola', 'Passano le stelle cadenti: dal telescopio si vedono meglio.', 'evento'); }
    const fuori = this.s.stanze.filter((s) => LUOGHI[s.luogo as LuogoTipo]?.fuori), dove = fuori[Math.floor(Math.random() * fuori.length)];
    if (dove && Math.random() < 0.3) {
      const kind: Tipo = Math.random() < 0.45 ? 'meteorite' : 'bottiglia';
      if (this.metteOggetto(dove, kind)) this.racconta('Isola', kind === 'meteorite' ? `Qualcosa è caduto dal cielo in ${dove.name}.` : `Il mare ha portato una bottiglia vicino a ${dove.name}.`, 'evento');
    }
    this.cambia();
  }
  /** L'Architetto si siede al fuoco: il gatto va a dormirgli vicino e Orb, se non ha da fare, gli tiene compagnia. */
  compagnia(id: string) {
    const adesso = Date.now(), g = this.s.gatto, l = this.s.abitanti.Orb, s = this.s.stanze.find((x) => x.id === id), fuoco = s?.furniture.find((c) => c.kind === 'camino') ?? s?.furniture.find((c) => c.kind === 'falo');
    if (!s || !fuoco) { if (g.fa === 'dorme al caldo') g.prossima = 0; if (l?.fa === 'si scalda al fuoco') l.prossima = 0; this.cambia(); return; }
    const k = ((fuoco.rotDeg ?? 0) * Math.PI) / 180, qui = (lato: number, avanti: number) => ({ x: Math.round(stringi(fuoco.x + Math.cos(k) * lato - Math.sin(k) * avanti, -142, 142)), z: Math.round(stringi(fuoco.z + Math.sin(k) * lato + Math.cos(k) * avanti, -142, 142)) }), cuccia = s.furniture.find((c) => c.kind === 'cuccia');
    Object.assign(g, { stanza: s.id, ...(cuccia ? { x: cuccia.x, z: cuccia.z } : qui(46, 66)), fa: 'dorme al caldo', prossima: adesso + ORA });
    if (l && !l.riposa) { this.metti(l, s, undefined, qui(80, 118)); l.verso = { x: fuoco.x, z: fuoco.z }; l.fa = 'si scalda al fuoco'; l.prossima = adesso + ORA; }
    this.cambia();
  }
  private gente(adesso: number, h: number) {
    const agenti = listAgents().filter((a) => a.active);
    // Chi non è di questo progetto non resta in giro.
    for (const n of legami.estranei(this)) { delete this.s.ospiti[n]; this.cambia(); }
    // Chi ha una stanza qui non se ne va: quando è spento dorme. Gli altri, dopo mezz'ora di silenzio, sono tornati a casa.
    const abitano = legami.abitano(this); for (const n of abitano) if (!this.s.ospiti[n]) { this.s.ospiti[n] = adesso; this.chi(n).colore = coloreOspite(n); this.cambia(); }
    for (const [n, visto] of Object.entries(this.s.ospiti)) if (adesso - visto > ORA / 2 && !abitano.includes(n)) { delete this.s.ospiti[n]; this.racconta(n, 'È ripartito.'); }
    const vivi = new Set(['Orb', ARCHITETTO, ...Object.keys(this.s.ospiti), ...agenti.map((a) => a.name), ...Object.values(this.s.abitanti).filter((a) => a.amico).map((a) => a.id)]);
    for (const id of Object.keys(this.s.abitanti)) if (!vivi.has(id)) { delete this.s.abitanti[id]; this.cambia(); }
    this.chi('Orb');
    for (const a of agenti) { const b = this.chi(a.name); if (b.colore !== a.color) { b.colore = a.color; this.cambia(); } }
    for (const a of Object.values(this.s.abitanti)) {
      if (a.dice && a.dice.fino < adesso) { a.dice = undefined; this.cambia(); }
      // Le persone le muove la loro pagina: se tace, se ne sono andate.
      if (a.id === ARCHITETTO || a.amico) { if (a.prossima < adesso) { delete this.s.abitanti[a.id]; this.cambia(); } continue; }
      // Chiamato col campanello: finché dura resta sveglio e lì.
      if (a.chiamato) { if (a.chiamato > adesso) continue; a.chiamato = undefined; }
      const perche = legami.sonno(a.id);
      if (perche !== null) { if (!a.riposa || adesso >= a.prossima || a.fa !== perche) this.aLetto(a, perche, adesso); continue; }
      if (a.riposa) { a.riposa = false; a.dorme = false; a.fa = 'si sta svegliando'; a.prossima = adesso + 8_000; this.cambia(); continue; }
      if (adesso >= a.prossima) this.decide(a, h, adesso);
    }
    const g = this.s.gatto;
    if (adesso >= g.prossima) {
      const amici = Object.values(this.s.abitanti), meta = Math.random() < 0.5 && amici.length ? amici[Math.floor(Math.random() * amici.length)] : null;
      const vicine = this.s.stanze.filter((s) => strada(this.s.stanze, g.stanza, s.id).length === 2), s = meta ? this.stanza(meta.stanza) : Math.random() < 0.5 && vicine.length ? vicine[Math.floor(Math.random() * vicine.length)] : this.stanza(g.stanza);
      Object.assign(g, { stanza: s.id, x: meta ? stringi(meta.x + 44, -140, 140) : Math.round(Math.random() * 200 - 100), z: meta ? stringi(meta.z + 30, -140, 140) : Math.round(Math.random() * 200 - 60), fa: meta ? `segue ${meta.nome}` : Math.random() < (eNotte(h) ? 0.7 : 0.4) ? 'dorme' : 'gira', prossima: adesso + 25_000 + Math.random() * 90_000 });
      this.cambia();
    }
  }
  /** Al primo traguardo di un'isola nasce la rampa, con il razzo e la lavagna; al secondo giro si trovano già. */
  preparaLavoro() {
    const c = (k: string) => this.s.stanze.some((s) => s.furniture.some((f) => f.kind === k)); if (this.s.ultimi.rampa) return; this.s.ultimi.rampa = Date.now();
    if (!c('razzo') && !c('lavagna')) this.nuovaStanza('Orb', 'rampa'); if (!c('maxischermo') && !c('galleria')) this.nuovaStanza('Orb', 'mostra');
  }
  /** La stanza di qualcuno, con un letto solo. false se non c'è più posto sull'isola. */
  camera(chi: string, dove?: { gridX: number; gridZ: number }): boolean {
    if (this.s.stanze.some((s) => s.di === chi)) return true;
    if (this.s.stanze.length >= MAX_STANZE) return false;
    if (!this.s.stanze.length) this.s.stanze = [stanzaDa('prato', 0, 0)];
    if (!this.nuovaStanza(chi, 'camera', `Stanza di ${chi}`, dove).ok) return false;
    const s = this.s.stanze[this.s.stanze.length - 1], letto = s.furniture.find((f) => f.kind === 'bed'), temi = ['amethyst', 'sunrise', 'emerald', 'classic', 'ivory', 'obsidian'];
    s.di = chi; s.theme = temi[this.s.stanze.filter((x) => x.di).length % temi.length]; s.furniture = s.furniture.filter((f) => f === letto || (chi === 'Orb' && f.kind !== 'bed')); // solo il letto: il resto lo sceglie chi ci abita, o le stanze verrebbero tutte uguali
    this.cambia(true); return true;
  }
  /** A dormire: nel suo letto, o in uno libero che non è di nessuno, o per terra dov'è. */
  private aLetto(a: Abitante, perche: string, adesso: number) {
    const presi = new Set(Object.values(this.s.abitanti).filter((b) => b !== a).map((b) => b.oggetto)), letti = this.s.stanze.filter((s) => !s.di || s.di === a.id).sort((x, y) => Number(y.di === a.id) - Number(x.di === a.id)).flatMap((s) => s.furniture.filter((c) => c.kind === 'bed' && !presi.has(c.instanceId)).map((c) => ({ s, c }))), l = letti[0];
    const gia = a.riposa && a.dorme && a.fa === perche && (l ? a.oggetto === l.c.instanceId && a.stanza === l.s.id && a.x === Math.round(l.c.x) && a.z === Math.round(l.c.z) : !a.oggetto); a.prossima = adesso + 30_000; if (gia) return;
    if (l) this.metti(a, l.s, l.c, { x: l.c.x, z: l.c.z }); else a.oggetto = undefined;
    a.riposa = true; a.dorme = true; a.lavora = false; a.fa = perche; this.cambia();
  }
  /** Va da solo verso un oggetto di un certo tipo, se c'è. */
  private vaDaSolo(a: Abitante, tipo: string, fa: string): boolean {
    const presi = new Set(Object.values(this.s.abitanti).filter((b) => b !== a).map((b) => b.oggetto));
    const tutti = this.s.stanze.flatMap((s) => s.furniture.filter((c) => c.kind === tipo && !presi.has(c.instanceId) && (tipo !== 'bed' || !s.di || s.di === a.id)).map((c) => ({ s, c, n: strada(this.s.stanze, a.stanza, s.id).length || 99 })));
    if (!tutti.length) return false;
    const t = tutti.sort((x, y) => x.n - y.n)[Math.random() < 0.75 ? 0 : Math.floor(Math.random() * tutti.length)];
    // Nel letto ci si sta sopra, non davanti.
    this.metti(a, t.s, t.c, tipo === 'bed' ? { x: t.c.x, z: t.c.z } : undefined);
    a.fa = fa; a.dorme = fa === 'dorme'; a.prossima = Date.now() + (a.dorme ? 12 * 60_000 : 40_000 + Math.random() * 110_000);
    this.cambia();
    return true;
  }
  /** Quando nessun modello lo guida, ognuno gira per conto suo. */
  private decide(a: Abitante, h: number, adesso: number) {
    a.lavora = false; a.dorme = false;
    const piove = /pioggia|temporale|neve/.test(this.s.meteo), r = Math.random();
    if (eNotte(h) && r < 0.3) { if (this.vaDaSolo(a, 'bed', 'dorme')) return; }
    const altri = Object.values(this.s.abitanti).filter((b) => b !== a && !b.dorme && !b.lavora);
    if (r > 0.76 && altri.length) {
      const b = altri[Math.floor(Math.random() * altri.length)], s = this.stanza(b.stanza);
      this.metti(a, s, undefined, { x: stringi(b.x + (b.x > 60 ? -82 : 82), -140, 140), z: stringi(b.z + 10, -140, 140) });
      a.verso = { x: b.x, z: b.z }; a.fa = `fa compagnia a ${b.nome}`; a.prossima = adesso + 60_000 + Math.random() * 60_000;
      if (b.id !== ARCHITETTO && !b.amico) { b.verso = { x: a.x, z: a.z }; b.prossima = Math.max(b.prossima, adesso + 40_000); }
      this.cambia(); return;
    }
    // Ogni tanto si attraversa un ponte e si va a vedere le altre isole.
    const altrove = this.isole().filter((i) => i.n !== this.isolaDove(a.stanza)); if (!piove && altrove.length && Math.random() < 0.18) { const i = altrove[Math.floor(Math.random() * altrove.length)]; this.vaSuIsola(a, i); a.fa = i.n > 1 ? 'esplora un\'altra isola' : 'passeggia'; a.prossima = adesso + 70_000 + Math.random() * 60_000; this.cambia(); return; }
    const gite: Array<[string, string]> = [
      ...(piove ? [] : [['stagno', 'guarda l\'acqua'], ['panchina', 'guarda il mare'], ['aiuola', 'guarda i fiori'], ['albero', "sta all'ombra"], ['falo', 'sta al falò'], ['amaca', 'dondola'], ['cavalletto', 'pensa a un quadro']] as Array<[string, string]>),
      ['obsidian', 'sfoglia gli appunti'], ['poltrona', 'pensa'], ['divano', 'si rilassa'], ['camino', 'si scalda al fuoco'], ['tavolino', 'beve un tè'], ['globo', 'sogna un viaggio'], ['tavolo', 'sta a tavola'], ['espresso', 'prende un caffè'], ...(eNotte(h) ? [['telescopio', 'guarda il cielo'], ['falo', 'sta al falò']] as Array<[string, string]> : []), ['giradischi', 'ascolta la musica'], ['acquario', "guarda l'acquario"],
    ];
    for (let i = 0; i < 4; i++) { const [tipo, fa] = gite[Math.floor(Math.random() * gite.length)]; if (this.vaDaSolo(a, tipo, fa)) return; }
    this.metti(a, this.s.stanze[Math.floor(Math.random() * this.s.stanze.length)]); a.fa = 'passeggia'; a.prossima = adesso + 60_000; this.cambia();
  }

  /** Un ospite arriva, o fa sapere che c'è ancora. */
  accogli(nome: string) {
    const nuovo = !this.s.ospiti[nome]; this.s.ospiti[nome] = Date.now();
    if (!nuovo) return;
    const a = this.chi(nome), p = this.luogo('piazza') ?? this.casa; a.colore = coloreOspite(nome); this.metti(a, p); a.prossima = Date.now() + 120_000;
    this.racconta(nome, "È arrivato sull'isola.", 'evento'); this.cambia();
  }

  // ── Parlare con l'Architetto ──
  /** Un messaggio che arriva nella chat dell'Architetto, anche se non è sull'isola. */
  /** Da quale chat arrivava ciò a cui un ospite sta rispondendo: la risposta torna lì. */
  chatDi = new Map<string, string | undefined>();
  scriviGli(da: string, testo: string, dove: { chat?: string; chiede?: string; tipo?: PerTe['tipo']; verso?: string; file?: string[]; amico?: boolean; passato?: boolean } = {}) { if (!dove.chat?.startsWith('fra:')) registra({ k: 'parola', chi: da, a: dove.verso, testo: pulisci(testo, 500), chiede: dove.chiede ? true : undefined }); const chat = dove.chat ?? this.chatDi.get(da); this.s.perTe = [...this.s.perTe, { ...(chat ? { chat } : {}), ...(dove.chiede ? { chiede: dove.chiede.slice(0, 400) } : {}), ...(dove.tipo ? { tipo: dove.tipo } : {}), ...(dove.verso ? { verso: dove.verso } : {}), ...(dove.file?.length ? { file: dove.file } : {}), ...(dove.amico ? { amico: true } : {}), ...(dove.passato ? { passato: true } : {}), id: ++this.s.ultimoPerTe, t: new Date().toISOString(), da, colore: this.s.abitanti[da]?.colore ?? '#8b5cf6', testo: testo.slice(0, 6000) }].slice(-80); this.cambia(); }
  consegnati(fino: number) { const n = this.s.perTe.length; this.s.perTe = this.s.perTe.filter((x) => x.id > fino); if (this.s.perTe.length !== n) this.cambia(); }

  // ── Per la pagina ──
  stato(vStanze: number): StatoIsola {
    const { versione, meteo, ora, cronaca, perTe, fenomeno, musica } = this.s;
    const { prossima: _p, ...gatto } = this.s.gatto;
    return { versione, vStanze: this.s.vStanze, ...(vStanze !== this.s.vStanze ? { rooms: this.s.stanze, modelli: this.s.modelli } : {}), terreno: this.s.terreno ?? [], natura: this.s.natura ?? {}, libri: this.s.libri ?? [], abitanti: Object.values(this.s.abitanti), gatto, meteo, ora, cronaca: cronaca.slice(-60), perTe, ospiti: Object.keys(this.s.ospiti), fenomeno, musica };
  }
  /** L'Architetto che cammina: la sua posizione la decide la pagina. */
  passo(o: { stanza?: string; x?: number; z?: number }, amico?: { nome: string; colore: string }) {
    const chi = amico?.nome ?? ARCHITETTO, nuovo = !this.s.abitanti[chi], a = this.chi(chi); if (amico) a.amico = true;
    // Fuori dalle stanze si sta su un pezzo di terra, di spiaggia o di ponte: vale la sua cella.
    if (o.stanza && (/^terra:-?\d{1,2},-?\d{1,2}$/.test(o.stanza) || this.s.stanze.some((s) => s.id === o.stanza))) a.stanza = o.stanza;
    a.x = stringi(Number(o.x) || 0, -LATO2, LATO2); a.z = stringi(Number(o.z) || 0, -LATO2, LATO2);
    a.fa = "cammina per l'isola"; a.dorme = false; a.colore = amico?.colore ?? '#f6b26b'; a.prossima = Date.now() + 25_000;
    // Chi è lì accanto e non sta lavorando si volta a guardarlo.
    for (const b of Object.values(this.s.abitanti)) if (b !== a && b.stanza === a.stanza && !b.lavora && !b.dorme) b.verso = { x: a.x, z: a.z };
    if (nuovo) this.racconta(chi, amico ? "È venuto a trovarti sull'isola." : "È sceso sull'isola.", amico ? 'evento' : undefined);
    this.cambia();
  }
  regola(o: { ora?: Ora; meteo?: Meteo }) {
    if (o.ora && ['vera', 'alba', 'giorno', 'tramonto', 'notte'].includes(o.ora)) this.s.ora = o.ora;
    if (o.meteo && ['sereno', 'nuvoloso', 'pioggia', 'temporale', 'nebbia', 'neve'].includes(o.meteo)) { this.s.meteo = o.meteo; this.s.meteoFino = Date.now() + 1.5 * ORA; }
    this.cambia();
  }
  /** Reset totale: l'isola ricomincia dal primo giorno. */
  ricomincia() {
    try { fs.rmSync(FILE(), { force: true }); } catch { /* si riscrive comunque */ }
    this.s = { ...this.nuovo([]) };
    const studio = { ...stanzaDa('studio', 0, 0, 'Studio Principale'), id: 'room-studio-1' };
    this.s.stanze = [studio, ...PRIMA_ISOLA.map(([t, x, z]) => stanzaDa(t, x, z))];
    this.s.gatto.stanza = studio.id; this.s.versione = this.s.vStanze = Date.now();
    this.batti(); this.cambia(true);
  }
}
const LATO2 = 180;

const G = globalThis as { __orbMondo?: Mondo; __orbMondoFine?: boolean };
/** Uno solo per processo: quando Vite ricarica il server, quello vecchio salva e si ferma. */
export function creaMondo(): Mondo {
  G.__orbMondo?.chiudi();
  if (!G.__orbMondoFine) { G.__orbMondoFine = true; process.on('exit', () => G.__orbMondo?.chiudi()); }
  return G.__orbMondo = new Mondo();
}
export const mondo = (): Mondo | undefined => G.__orbMondo;
