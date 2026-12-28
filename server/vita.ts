import { IN_PRIVATO, visibiliA } from '../src/mondo/regole.ts';
import { segna } from './ospitalita.ts';
import fs from 'fs';
import { percorso, progettoAttivo } from './config.ts';
import { TurnoAnnullato } from './annulla.ts';
import { chiedeAzione } from './risveglio.ts';
import type { RichiestaTurno } from './orb/turno.ts';
import type { ToolEvent } from './mastra/tools.ts';

/**
 * La vita di Orb, che ora sta qui e non nella pagina.
 *
 * Prima i risvegli li contava il browser: chiusa la scheda Orb si fermava, con due schede ne
 * vivevano due, e il telefono vedeva un'altra stanza. Adesso il server decide quando si sveglia
 * e tiene l'ultima fotografia della pagina (chat, stanza, impostazioni). Una pagina sola guida:
 * applica ciò che Orb fa nella stanza e salva. Le altre guardano, e basta toccarle per guidare.
 */
const FILE = () => percorso('vita', 'ORB_VITA_FILE');
const CAPO_VIVO_MS = 10_000;
const MAX_CONSEGNE = 60;
const MAX_CODA = 3;

export type Consegna = { id: number; t: string; utente: string | null; /** In quale chat va la risposta. */ chat?: string; risposta?: any; errore?: string; annullata?: boolean; novitaLette: string[]; pausa: number; ripete?: boolean; /** Rispondeva a un ospite della diretta: niente azioni sulla pagina. */ amico?: boolean };
type Stato = {
  /** Il lavoro in corso l'ha chiesto un ospite: anche i risvegli che lo continuano hanno le mani legate. */ amico?: boolean;
  istantanea: any; versione: number;
  autonoma: boolean; lavoro: boolean; prossimo: number | null; motivo: string; pausaMassima: number; maxRisvegli: number; risvegli: number; ultimoTurno: number;
  consegne: Consegna[]; ultimaConsegna: number; richiesta: RichiestaTurno; detti: string[]; /** La chat a cui appartengono i risvegli: quella del lavoro in corso, o l'ultima. */ chat: string;
};
const VUOTO = (): Stato => ({ istantanea: null, versione: 0, autonoma: false, lavoro: false, prossimo: null, motivo: '', pausaMassima: 180, maxRisvegli: 0, risvegli: 0, ultimoTurno: Date.now(), consegne: [], ultimaConsegna: 0, richiesta: {}, detti: [], chat: 'prima' });

type Turno = (r: RichiestaTurno, s: AbortSignal, t: ToolEvent[]) => Promise<any>;
const parole = (t: string) => new Set(t.toLowerCase().replace(/\d+([.,]\d+)?/g, '#').split(/[^a-zà-ù#]+/).filter((w) => w.length > 2));

/** Sta dicendo (quasi) la stessa cosa di poco fa? I numeri contano come uguali. */
/** Taggata lei sola: è una domanda privata. */
const taggata = (t: string) => /(^|[^\p{L}\p{N}])@Orb(?![\p{L}\p{N}])/iu.test(t) && (t.match(/(^|\s)@[\p{L}]/gu) ?? []).length === 1;
/** Un risveglio che racconta di non aver niente da fare non è una notizia. */
const NIENTE = /\b(già (completat|fatt|eseguit)\w* (nel|in un|al) (turno|passo|risveglio)|niente di nuovo|nessuna novità|sarebbe un ciclo|non c'è nulla di nuovo)\b/i;
export function siRipete(detto: string, prima: string[], quanto = 0.8): boolean {
  const n = parole(detto);
  return n.size >= 4 && prima.some((x) => { const p = parole(x); return [...n].filter((w) => p.has(w)).length / Math.max(n.size, p.size) >= quanto; });
}

export class Vita {
  private s: Stato;
  private timer?: NodeJS.Timeout;
  private salvataggio?: NodeJS.Timeout;
  private coda: Array<{ testo: string; chat: string; amico?: boolean }> = [];
  private corrente: { da: number; utente: string | null; chat: string; stop: AbortController; traccia: ToolEvent[] } | null = null;
  private capo: { pagina: string; visto: number } | null = null;
  private morta = false;
  private fai: Turno;

  constructor(fai: Turno) {
    this.fai = fai;
    let letto: Partial<Stato> = {};
    try { letto = JSON.parse(fs.readFileSync(FILE(), 'utf8')); } catch { /* prima volta */ }
    this.s = { ...VUOTO(), ...letto };
    // Dopo un riavvio del server non parte all'istante: potrebbe essere proprio un turno ad averlo riavviato.
    if (this.attiva()) this.pianifica(Math.min(Math.max(this.s.prossimo ?? 0, Date.now() + 15_000), Date.now() + Math.max(15, this.s.pausaMassima) * 1000));
  }

  private attiva() { return this.s.autonoma || this.s.lavoro; }
  private salva() {
    clearTimeout(this.salvataggio);
    this.salvataggio = setTimeout(() => this.scrivi(), 400);
    this.salvataggio.unref?.();
  }
  private scrivi() {
    if (this.morta) return;
    // Prima di lato e poi al suo posto: uno spegnimento a metà non deve lasciare un file rotto.
    try { fs.writeFileSync(`${FILE()}.nuovo`, JSON.stringify(this.s)); fs.renameSync(`${FILE()}.nuovo`, FILE()); } catch { /* al prossimo giro */ }
  }

  private pianifica(quando: number | null) {
    clearTimeout(this.timer);
    this.s.prossimo = quando;
    this.salva();
    if (quando === null || this.morta) return;
    this.timer = setTimeout(() => this.sveglia(), Math.min(2 ** 31 - 1, Math.max(0, quando - Date.now())));
    this.timer.unref?.();
  }

  private sveglia() {
    if (this.corrente || this.morta || !this.attiva()) return;
    if (this.s.maxRisvegli > 0 && this.s.risvegli >= this.s.maxRisvegli) {
      this.s.autonoma = false; this.s.lavoro = false; this.s.risvegli = 0;
      this.pianifica(null);
      this.consegna({ utente: null, errore: `Tetto di ${this.s.maxRisvegli} risvegli raggiunto: vita autonoma spenta.`, novitaLette: [], pausa: 0 });
      return;
    }
    this.s.risvegli++;
    void this.turno(null);
  }

  private consegna(c: Omit<Consegna, 'id' | 't'>) {
    this.s.consegne = [...this.s.consegne, { ...c, id: ++this.s.ultimaConsegna, t: new Date().toISOString() }].slice(-MAX_CONSEGNE);
    this.salva();
  }

  private async turno(utente: string | null, chat = this.s.chat, aMano = false, amico = false) {
    if (utente !== null || !this.s.lavoro) this.s.amico = amico; const suo = this.s.amico === true; segna('Orb', suo);
    clearTimeout(this.timer);
    this.s.prossimo = null;
    const c = this.corrente = { da: Date.now(), utente, chat, stop: new AbortController(), traccia: [] as ToolEvent[] };
    const testo = utente ?? `[TICK] Ti risvegli dopo ${Math.round((Date.now() - this.s.ultimoTurno) / 1000)} secondi.`;
    const stato = this.s.richiesta.roomState ?? {};
    const novitaLette: string[] = Array.isArray(stato.novita) ? stato.novita : [];
    const richiesta: RichiestaTurno = { ...this.s.richiesta, chat, altri: utente === null ? '' : this.altriIn(chat, 'Orb', testo), messages: [{ role: 'user', content: testo }], roomState: { ...stato, pausaMassimaSec: this.s.pausaMassima, secondiDalTurnoPrecedente: Math.round((Date.now() - this.s.ultimoTurno) / 1000) } };
    // Lette adesso: quelle che arrivano mentre pensa restano per il turno dopo.
    if (this.s.richiesta.roomState) this.s.richiesta = { ...this.s.richiesta, roomState: { ...stato, novita: [] } };
    try {
      const r = await this.fai(richiesta, c.stop.signal, c.traccia);
      if (this.morta) return;
      const detto = String(r.reply?.say ?? '');
      const muto = utente === null && !aMano && (siRipete(detto, this.s.detti.slice(-3), 0.6) || NIENTE.test(detto)), ripete = muto && !r.continua;
      if (detto) this.s.detti = [...this.s.detti, detto].slice(-6);
      // Una domanda in un'altra chat non si porta via il lavoro cominciato in questa.
      if (utente !== null && !(this.s.lavoro && r.continua)) this.s.chat = chat;
      this.s.lavoro = Boolean(r.continua);
      // Con un piano aperto passa subito al passo dopo; se si ripete, dorme a lungo.
      const /* anche se si ripete, mai oltre la pausa scelta dall'Architetto */ pausa = ripete ? this.s.pausaMassima : r.continua ? 3 : Math.min(this.s.pausaMassima, Math.max(20, Math.round(Number(r.reply?.wake_in_sec) || 300)));
      this.s.motivo = ripete ? 'si ripeteva' : String(r.reply?.wake_reason ?? '').slice(0, 200);
      this.consegna({ utente, chat, ...(suo ? { amico: true } : {}), risposta: r, novitaLette, pausa, ripete: ripete || muto });
      this.s.prossimo = this.attiva() ? Date.now() + pausa * 1000 : null;
    } catch (e) {
      if (this.morta) return;
      const annullata = e instanceof TurnoAnnullato || c.stop.signal.aborted;
      // Le novità non le ha lette nessuno: tornano in testa.
      const ora = this.s.richiesta.roomState;
      if (ora) this.s.richiesta = { ...this.s.richiesta, roomState: { ...ora, novita: [...novitaLette, ...(ora.novita ?? []).filter((x: string) => !novitaLette.includes(x))] } };
      this.consegna({ utente, chat, ...(suo ? { amico: true } : {}), errore: annullata ? undefined : String(e instanceof Error ? e.message : e).slice(0, 600), annullata, novitaLette: [], pausa: 0 });
      this.s.prossimo = this.attiva() && !annullata ? Date.now() + Math.min(120, this.s.pausaMassima) * 1000 : null;
      this.s.motivo = 'riprovo dopo un errore';
    } finally {
      segna('Orb', false);
      this.corrente = null;
      this.s.ultimoTurno = Date.now();
    }
    const dopo = this.coda.shift();
    if (dopo) void this.turno(dopo.testo, dopo.chat, false, dopo.amico); else this.pianifica(this.s.prossimo);
  }

  /** In una chat con più persone: che cosa hanno detto gli altri dall'ultima volta che ha parlato lui, e se si sta parlando a tutti. */
  altriIn(chat: string, chi: string, testo = ''): string {
    const c = (this.s.istantanea?.chats ?? []).find((x: any) => x?.id === chat); if (!c || chat === 'gruppo') return '';
    const l: any[] = visibiliA((c.messaggi ?? []) as any[], chi).filter((m: any) => !m.amico), /* un amico in diretta non parla agli agenti */ di = (m: any) => m.agentName ?? 'Orb', ultimo = l.map((m) => m.role === 'assistant' && di(m) === chi).lastIndexOf(true), altri = l.slice(ultimo + 1).filter((m) => m.role === 'assistant' && di(m) !== chi && m.shown).slice(-4);
    return `${/(^|\s)@tutti\b/i.test(testo) || (c.conChi === 'tutti' && !/(^|\s)@/.test(testo)) ? "\n[L'Architetto lo scrive a tutti, in una chat comune: fai e di' la tua parte, senza rispondere per gli altri.]" : chi === 'Orb' && taggata(testo) ? `\n${IN_PRIVATO}` : ''}${altri.length ? `\n[In questa chat gli altri hanno detto]\n${altri.map((m) => `${di(m)}: ${String(m.shown).slice(0, 700)}`).join('\n')}` : ''}`;
  }

  // ── Dalla pagina ──

  private vivo() { return this.capo && Date.now() - this.capo.visto < CAPO_VIVO_MS ? this.capo.pagina : null; }
  private guida(pagina: string) { if (this.vivo() !== pagina) throw new Error('sta guidando un\'altra pagina'); }

  stato(pagina: string, versione: number) {
    if (this.capo?.pagina === pagina) this.capo.visto = Date.now();
    const capo = this.vivo(), guido = capo === pagina;
    const c = this.corrente;
    return {
      progetto: progettoAttivo(), capo: capo ? (guido ? 'io' : 'altra') : null, versione: this.s.versione,
      autonoma: this.s.autonoma, lavoro: this.s.lavoro, prossimo: this.s.prossimo, motivo: this.s.motivo, pausaMassima: this.s.pausaMassima, maxRisvegli: this.s.maxRisvegli,
      inCoda: this.coda.length,
      occupata: c ? { da: c.da, utente: c.utente, chat: c.chat, passi: c.traccia.slice(-6).map((x) => ({ tool: x.tool, cosa: (x.path ?? x.input.split('\n')[0]).slice(0, 90) })) } : null,
      consegne: guido ? this.s.consegne : [],
      ...(!guido && versione !== this.s.versione ? { istantanea: this.s.istantanea } : {}),
    };
  }
  /** La pagina toccata per ultima guida. Riceve la fotografia più recente, così riparte da lì. */
  prendi(pagina: string) { this.capo = { pagina, visto: Date.now() }; return { istantanea: this.s.istantanea, versione: this.s.versione }; }
  /** Chi chiude o ricarica la pagina lascia subito la guida, senza far aspettare la prossima. */
  lascia(pagina: string) { if (this.capo?.pagina === pagina) this.capo = null; }
  salvaStato(pagina: string, istantanea: unknown, richiesta: RichiestaTurno) {
    this.guida(pagina);
    // Una pagina rimasta aperta sul progetto di prima scriverebbe le sue chat dentro a questo.
    if (((istantanea as { progetto?: string } | null)?.progetto ?? 'casa') !== progettoAttivo()) throw new Error('è aperto un altro progetto: ricarica la pagina');
    if (istantanea && typeof istantanea === 'object') { this.s.istantanea = istantanea; this.s.versione++; }
    if (richiesta && typeof richiesta === 'object') this.s.richiesta = richiesta;
    this.salva();
    return { versione: this.s.versione };
  }
  ricevute(pagina: string, fino: number) { this.guida(pagina); this.s.consegne = this.s.consegne.filter((c) => c.id > fino); this.salva(); }

  scriviOrb(testo: string, chat = 'prima', amico = false) {
    if (this.corrente) {
      if (this.coda.length >= MAX_CODA) throw new Error('Orb ha già altri messaggi in attesa');
      this.coda.push({ testo, chat, amico });
      // Un risveglio qualunque cede il passo a chi scrive; un lavoro in corso invece finisce il suo passo.
      if (this.corrente.utente === null && !this.s.lavoro && !this.corrente.traccia.length && chiedeAzione(testo)) this.corrente.stop.abort();
      return { inCoda: true };
    }
    this.s.risvegli = 0;
    void this.turno(testo, chat, false, amico);
    return { inCoda: false };
  }
  regola(r: { autonoma?: boolean; pausaMassima?: number; maxRisvegli?: number; sveglia?: boolean }) {
    if (typeof r.pausaMassima === 'number') this.s.pausaMassima = Math.min(7200, Math.max(30, r.pausaMassima));
    if (typeof r.maxRisvegli === 'number') { this.s.maxRisvegli = Math.min(500, Math.max(0, r.maxRisvegli)); this.s.risvegli = 0; }
    if (typeof r.autonoma === 'boolean' && r.autonoma !== this.s.autonoma) { this.s.autonoma = r.autonoma; this.s.risvegli = 0; if (r.autonoma && !this.corrente) this.s.prossimo = Date.now() + 1000; }
    if (this.s.prossimo && this.s.prossimo > Date.now() + this.s.pausaMassima * 1000) this.s.prossimo = Date.now() + this.s.pausaMassima * 1000;
    // Svegliata a mano parte subito, anche con l'autonomia spenta: un risveglio solo, e quello che dice si vede sempre.
    if (r.sveglia && !this.corrente) { this.s.risvegli = 0; void this.turno(null, this.s.chat, true); return; }
    if (!this.corrente) this.pianifica(this.attiva() ? this.s.prossimo : null);
    else this.salva();
  }
  ferma() {
    this.coda = []; this.s.autonoma = false; this.s.lavoro = false; this.s.risvegli = 0;
    this.pianifica(null);
    this.corrente?.stop.abort();
  }
  /** Perché dorme, o null se è sveglia: spenta e senza nessuno che le scrive da un po', o con i modelli che non rispondono. */
  riposa(dopo: number): string | null {
    if (this.corrente) return null; if (this.s.motivo === 'riprovo dopo un errore') return 'dorme, i modelli non rispondono';
    return this.attiva() || Date.now() - this.s.ultimoTurno < dopo ? null : 'dorme';
  }
  /** L'ultima fotografia della pagina, e la chat in cui Orb sta pensando: servono alla diretta. */
  get istantanea() { return this.s.istantanea; }
  get pensaIn() { return this.corrente?.chat; }
  /** Orb sta facendo qualcosa adesso? */
  get occupata() { return this.corrente !== null; }
  /** Mente nuova o reset: niente di ciò che stava per succedere vale più. */
  azzera() { this.ferma(); this.s = { ...this.s, consegne: [], detti: [], motivo: '', richiesta: { ...this.s.richiesta, roomState: { ...(this.s.richiesta.roomState ?? {}), novita: [] } } }; this.salva(); }
  chiudi() { this.scrivi(); this.morta = true; clearTimeout(this.timer); clearTimeout(this.salvataggio); this.corrente?.stop.abort(); }
}

// Una sola vita per processo: quando Vite ricarica il server, quella vecchia va fermata o ne vivrebbero due.
const G = globalThis as { __orbVita?: Vita; __orbVitaFine?: boolean };
export function nasce(fai: Turno): Vita {
  G.__orbVita?.chiudi();
  if (!G.__orbVitaFine) { G.__orbVitaFine = true; process.on('exit', () => G.__orbVita?.chiudi()); }
  return G.__orbVita = new Vita(fai);
}
export const vita = () => G.__orbVita;
