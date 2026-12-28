import { DAVANTI_A_TUTTI, IN_PRIVATO } from '../src/mondo/regole.ts';
import { abilitaPer } from './abilita.ts';
import { finestrePonti } from './finestre.ts';
import fs from 'fs';
import path from 'path';
import { randomBytes, timingSafeEqual } from 'crypto';
import { crc32 } from 'zlib';
import { execFile } from 'child_process';
import { z } from 'zod';
import { listAgents } from '../agentSwarm.ts';
import { ilProgetto, leggiProgetti, progettoAttivo, salvaProgetti } from './config.ts';
import type { Mondo } from './mondo.ts';
import type { CapabilitySet } from './permissions.ts';

/**
 * Gli ospiti: un Claude che vive in un'altra app (Claude Desktop, anche con l'account gratuito)
 * e viene a stare sull'isola con gli strumenti di Orb.
 *
 * Non serve nessuna chiave API: è Claude Desktop a chiamare noi, attraverso un piccolo programma
 * (claude/ospite.mjs) che parla il protocollo MCP. Chi entra ha una chiave fatta da Orb, scrive
 * nella sua cartella e ha gli stessi strumenti di un agente: recinto del codice, conferme e regole del
 * browser valgono anche per lui. Codice, web e browser si spengono per ognuno. Accessi, agenti e soldi no: quelli restano a Orb.
 */
const FILE = () => path.resolve(process.env.ORB_OSPITI_FILE || '.orb-ospiti.json');
type Messaggio = { t: string; da: string; testo: string; /** L'Architetto l'ha scritto solo a lui (vero) o davanti a tutti (falso). */ privato?: boolean; riprovato?: boolean; /** L'ha scritto un ospite della diretta. */ amico?: boolean; /** La chat di Orb da cui è partito. */ chat?: string; /** Ciò che ci si era già detti lì: la memoria la tiene Orb, non il ponte. */ contesto?: string };
/** Un Claude invitato: ognuno ha il suo nome, la sua chiave, la sua cassetta e la sua finestra. */
type Invitato = { nome: string; chiave: string; /** Dove tiene i dati la sua finestra di Claude Desktop. */ finestra: string; visto?: number; /** Perché il suo ponte si è fermato da solo. */ stanco?: string; uso?: Uso; /** Il tetto al giorno scelto nella sua app, e quante ne ha contate lei. */ tetto?: number; /** Cosa gli è stato tolto: se manca, può. */ puo?: Partial<Record<Capacita, boolean>> };
/** Le risposte spese giorno per giorno, e per che cosa. Vale per l'account, in tutti i progetti. */
export type Uso = Record<string, Partial<Record<'chat' | 'missioni' | 'obiettivo' | 'altri', number>>>;
export type Capacita = 'codice' | 'web' | 'browser' | 'libero';
type Stato = { /** Le app dei ponti restano accese ma non si vedono. */ nascondi?: boolean; acceso: boolean; ospiti: Invitato[]; messaggi: Record<string, Messaggio[]> };
const nuovaChiave = () => randomBytes(24).toString('hex');
const leggi = (): Stato => {
  let d: any = {}; try { d = JSON.parse(fs.readFileSync(FILE(), 'utf8')); } catch { /* prima volta */ }
  // Prima l'invitato era uno solo: resta il primo, con la sua chiave.
  const ospiti: Invitato[] = Array.isArray(d.ospiti) ? d.ospiti : [{ nome: d.nome || 'Claude', chiave: d.chiave || '', finestra: d.finestra || '', visto: d.visto }];
  return { ...(d.nascondi ? { nascondi: true } : {}), acceso: Boolean(d.acceso), ospiti, messaggi: d.messaggi ?? {} };
};
const salva = (s: Stato) => fs.writeFileSync(FILE(), JSON.stringify(s, null, 2), { encoding: 'utf8', mode: 0o600 });
const trova = (s: Stato, nome?: string) => { const o = nome === undefined ? s.ospiti[0] : s.ospiti.find((x) => x.nome === nome); if (!o) throw new Error(nome === undefined ? 'non c\'è nessun Claude invitato' : `${nome} non è fra gli invitati`); return o; };

/**
 * I ponti accesi: la piccola app che risponde da sola per un ospite. Stanno in memoria, si rifanno vivi da soli.
 * Un ponte per ospite: due sullo stesso nome si ruberebbero i messaggi.
 */
const ponti = new Map<string, { id: string; visto: number; risponde: number; v: number }>();
const VIVO = 75_000, PENSA = 180_000;
const ponteVivo = (nome: string) => { const p = ponti.get(nome), t = Date.now(); return p && (t - p.visto < VIVO || t - p.risponde < PENSA) ? p : undefined; };
/** Un ponte di prima tiene una memoria sua, una sola per tutte le chat, e non sa usare i file. */
export const vecchioPonte = (nome: string) => (ponteVivo(nome)?.v ?? 2) < 2;
export function ponte(nome: string, id: string, spento = false, v = 1, prima = ''): void {
  const p = ponteVivo(nome);
  // La stessa app riaperta prende il posto di com'era prima, senza aspettare che scada.
  if (p && p.id !== id && !(prima && p.id === prima)) { if (spento) return; throw new Error(`C'è già un ponte acceso per ${nome}. Spegni quello, o dai a questo il nome di un altro ospite.`); }
  if (spento) { ponti.delete(nome); aLetto.add(nome); } else ponti.set(nome, { id, visto: Date.now(), risponde: p?.risponde ?? 0, v });
}
/** Ponti spenti, o spariti senza salutare. */
const aLetto = new Set<string>();
/** L'ultimo ponte visto per ognuno: se cambia, è stato riacceso. */
const ultimoPonte = new Map<string, string>();
/** Perché dorme, o null se è sveglio. Chi usa l'estensione invece del ponte resta sveglio dieci minuti dopo l'ultima mossa. */
export function ponteSpento(nome: string): string | null {
  if (ponteVivo(nome)) return null; const o = leggi().ospiti.find((x) => x.nome === nome); if (!o) return null;
  if (o.stanco) return o.stanco; return aLetto.has(nome) || ponti.has(nome) || Date.now() - (o.visto ?? 0) > 10 * 60_000 ? 'dorme' : null;
}
export function svegliaPonte(nome: string, id: string): boolean {
  if (ultimoPonte.get(nome) === id && !aLetto.has(nome)) return false; ultimoPonte.set(nome, id); aLetto.delete(nome);
  // Riaperta l'app, la sua finestra torna a farsi vedere: se lui la vuole nascosta ci si pensa di nuovo, dopo che si è accesa.
  if (leggi().nascondi) setTimeout(() => { if (leggi().nascondi) void finestrePonti('nascondi'); }, 4000).unref?.();
  const s = leggi(), o = s.ospiti.find((x) => x.nome === nome); if (o?.stanco) { delete o.stanco; salva(s); } return true;
}
/** Il ponte si ferma perché non può più rispondere: i messaggi che aveva in mano tornano in cassetta, per quando riapre. */
export function siAddormenta(nome: string, detto: string) {
  const s = leggi(), o = s.ospiti.find((x) => x.nome === nome); if (!o) return; const finiti = /messaggi del mio account sono finiti|numero di risposte/.test(detto); aLetto.add(nome);
  o.stanco = finiti ? 'dorme, messaggi finiti' : 'dorme';
  // Un messaggio che fa cadere il ponte si riprova una volta sola, o lo farebbe cadere per sempre.
  const m = inMano.get(nome); inMano.delete(nome); if (m) { const l = finiti ? m.l : m.l.filter((x) => !x.riprovato).map((x) => ({ ...x, riprovato: true })); if (l.length) s.messaggi[m.dove] = [...l, ...(s.messaggi[m.dove] ?? [])].slice(0, 20); }
  salva(s);
}
/** Ciò che il ponte ha ritirato e a cui non ha ancora risposto. */
const inMano = new Map<string, { dove: string; l: Messaggio[] }>();
export const haRisposto = (nome: string) => { inMano.delete(nome); };
export const staRispondendo = (nome: string, si: boolean) => { const p = ponti.get(nome); if (!p) return; p.risponde = si ? Date.now() : 0; if (!si) p.visto = Date.now(); /* ha appena finito di pensare: è qui, anche se non bussa da un minuto */ };

export const STRUMENTI_OSPITE = ['Mondo', 'Read', 'Write', 'Append', 'Edit', 'Glob', 'Grep', 'Esegui', 'Pacchetti', 'WebSearch', 'WebFetch', 'GitHub', 'Browser', 'Guarda'] as const;
const puoFare = (nome?: string) => { const p = (nome && leggi().ospiti.find((o) => o.nome === nome)?.puo) || {}; return { codice: p.codice !== false, web: p.web !== false, browser: p.browser !== false, /** Codice senza recinto e senza conferme. Solo se l'Architetto l'ha acceso per lui. */ libero: p.libero === true && p.codice !== false }; };
const oggi = () => new Date().toLocaleDateString('sv');
/** Una risposta chiesta al suo account. Con -1 si riprende: non è riuscito a darla. */
export function conta(nome: string, per: 'chat' | 'missioni' | 'obiettivo' | 'altri', n = 1) { const s = leggi(), o = s.ospiti.find((x) => x.nome === nome); if (!o) return; const g = oggi(), d = { ...(o.uso?.[g] ?? {}) }; d[per] = Math.max(0, (d[per] ?? 0) + n); o.uso = Object.fromEntries(Object.entries({ ...o.uso, [g]: d }).sort(([a], [b]) => a.localeCompare(b)).slice(-14)); salva(s); ultimoConto.set(nome, per); }
const ultimoConto = new Map<string, 'chat' | 'missioni' | 'obiettivo' | 'altri'>();
export const scontaUltimo = (nome: string) => { const p = ultimoConto.get(nome); if (p) { conta(nome, p, -1); ultimoConto.delete(nome); } };
export function segnaTetto(nome: string, tetto: number) { if (!(tetto > 0 && tetto <= 1000)) return; const s = leggi(), o = s.ospiti.find((x) => x.nome === nome); if (o && o.tetto !== tetto) { o.tetto = tetto; salva(s); } }
export const senzaRecinto = (nome: string) => puoFare(nome).libero;
/** Mai più di quanto l'Architetto permette a tutti, e mai più di quanto ha lasciato a lui. La conferma del codice passa com'è. */
export const capsOspite = (c: CapabilitySet = {}, nome?: string): CapabilitySet => { const p = puoFare(nome); return { files: c.files !== false, python: c.python !== false && p.codice, web: c.web !== false && p.web, navigatore: c.navigatore !== false && p.browser, approvaPython: c.approvaPython, senzaRecinto: c.python !== false && p.libero, agenti: false, pay: false, build: false, oggettiLiberi: c.build !== false && c.oggettiLiberi !== false }; };
/** Un ponte di prima della terza versione non ha gli strumenti per codice, web e browser. */
export const ponteIndietro = (nome: string) => (ponteVivo(nome)?.v ?? 3) < 3;
/** Il ponte più recente sa lasciare fuori l'isola quando il messaggio non ne parla. */
export const sceglieStrumenti = (nome: string) => (ponteVivo(nome)?.v ?? 0) >= 4;
/** Cosa non può fare adesso, detto a chi gli dà lavoro. */
export function limiti(nome: string): string { const p = puoFare(nome), i = ponteIndietro(nome), no = [(i || !p.codice) && 'eseguire codice', (i || !p.web) && 'andare sul web', (i || !p.browser) && 'usare il browser'].filter(Boolean); return no.length ? `NON può ${no.join(', ')}` : ''; }
export const cartellaOspite = (nome: string) => `agenti/${nome.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'ospite'}`;

export function statoOspiti() {
  const s = leggi();
  return { nascondi: Boolean(s.nascondi), acceso: s.acceso, programma: path.resolve('claude/ospite.mjs'), ospiti: s.ospiti.map(({ chiave: _c, ...o }) => ({ ...o, cartella: `stanza/${cartellaOspite(o.nome)}`, inAttesa: (s.messaggi[cassetta(o.nome)] ?? []).length, qui: lavoraQui(o.nome), puo: puoFare(o.nome), dorme: ponteSpento(o.nome) ?? undefined, ponte: Boolean(ponteVivo(o.nome)), /** Da quanti secondi il ponte non bussa. */ silenzio: ponti.has(o.nome) ? Math.round((Date.now() - ponti.get(o.nome)!.visto) / 1000) : undefined })) };
}
/** Ciò che serve alla chat: chi si può scegliere, quanta posta ha, se risponde da solo. */
/** La cassetta di un ospite in questo progetto. */
const cassetta = (nome: string) => (progettoAttivo() === 'casa' ? nome : `${nome}@${progettoAttivo()}`);
export const nomiInvitati = () => leggi().ospiti.map((o) => o.nome);
/** Tiene in pari gli elenchi dei progetti quando un Claude arriva, cambia nome o se ne va. */
function neiProgetti(f: (l: string[], id: string) => string[]) { const d = leggiProgetti(); if (!d.progetti.some((p) => p.claude)) return; for (const p of d.progetti) if (p.claude) p.claude = f(p.claude, p.id); salvaProgetti(d); }
export const lavoraQui = (nome: string) => { const l = ilProgetto().claude; return !l || l.includes(nome); };
export function invitati() {
  const s = leggi(); if (!s.acceso) return [];
  return s.ospiti.filter((o) => lavoraQui(o.nome)).map((o) => { const p = ponteVivo(o.nome); return { nome: o.nome, posta: (s.messaggi[cassetta(o.nome)] ?? []).length, ponte: Boolean(p), risponde: Boolean(p && Date.now() - p.risponde < PENSA), vecchio: Boolean(p && p.v < 2), indietro: Boolean(p && p.v < 5), dorme: ponteSpento(o.nome) ?? undefined }; });
}
function nomeValido(s: Stato, grezzo: string, io?: Invitato): string {
  const n = grezzo.replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 24);
  if (!n || /^(orb|architetto|tutti|isola)$/i.test(n)) throw new Error('scegli un altro nome');
  if (listAgents().some((a) => a.name.toLowerCase() === n.toLowerCase())) throw new Error(`${n} è già il nome di un agente`);
  // Due nomi che danno la stessa cartella si scriverebbero addosso.
  if (s.ospiti.some((o) => o !== io && cartellaOspite(o.nome) === cartellaOspite(n))) throw new Error(`${n} è già fra gli invitati`);
  return n;
}
/** Cambia gli inviti. Restituisce il nome che non c'è più, se qualcuno è stato tolto o rinominato. */
export function regolaOspiti(o: { nascondi?: boolean; acceso?: boolean; aggiungi?: boolean; togli?: string; chi?: string; nome?: string; nuovaChiave?: boolean; finestra?: string; puo?: unknown }): string | undefined {
  const s = leggi(); let via: string | undefined;
  if (typeof o.acceso === 'boolean') s.acceso = o.acceso;
  if (typeof o.nascondi === 'boolean') { s.nascondi = o.nascondi; salva(s); void finestrePonti(o.nascondi ? 'nascondi' : 'mostra'); return undefined; }
  if (o.aggiungi) {
    if (s.ospiti.length >= 8) throw new Error('otto invitati bastano');
    const libero = (n: string) => !s.ospiti.some((x) => cartellaOspite(x.nome) === cartellaOspite(n)); let i = 2; while (!libero(`Claude ${i}`)) i++;
    s.ospiti.push({ nome: nomeValido(s, o.nome ?? (libero('Claude') ? 'Claude' : `Claude ${i}`)), chiave: nuovaChiave(), finestra: '' });
    // Nasce nel progetto aperto, e solo lì.
    const n = s.ospiti[s.ospiti.length - 1].nome; neiProgetti((l, id) => (id === progettoAttivo() ? [...l, n] : l));
  } else if (typeof o.togli === 'string') {
    const x = trova(s, o.togli);
    s.ospiti = s.ospiti.filter((y) => y !== x); for (const k of Object.keys(s.messaggi)) if (k === x.nome || k.startsWith(`${x.nome}@`)) delete s.messaggi[k]; ponti.delete(x.nome); via = x.nome; neiProgetti((l) => l.filter((n) => n !== via));
  } else {
    const x = trova(s, o.chi);
    if (typeof o.nome === 'string') { const n = nomeValido(s, o.nome, x); if (n !== x.nome) { via = x.nome; for (const k of Object.keys(s.messaggi)) if (k === via || k.startsWith(`${via}@`)) { s.messaggi[n + k.slice(via.length)] = s.messaggi[k]; delete s.messaggi[k]; } ponti.delete(via); x.nome = n; { const d = leggiProgetti(); if (d.progetti.some((p) => p.capo === via)) { for (const p of d.progetti) if (p.capo === via) p.capo = n; salvaProgetti(d); } } neiProgetti((l) => l.map((y) => (y === via ? n : y))); } }
    if (typeof o.finestra === 'string') x.finestra = o.finestra.trim().replace(/^"|"$/g, '').slice(0, 260);
    if (o.nuovaChiave) x.chiave = nuovaChiave();
    if (o.puo && typeof o.puo === 'object') for (const k of ['codice', 'web', 'browser', 'libero'] as const) { const v = (o.puo as Record<string, unknown>)[k]; if (typeof v === 'boolean') x.puo = { ...x.puo, [k]: v }; }
  }
  if (s.acceso) for (const x of s.ospiti) x.chiave ||= nuovaChiave();
  salva(s); return via;
}
/** Chi bussa ha una chiave giusta? Restituisce il nome con cui entra. */
export function riconosci(chiave: string): string | null {
  const s = leggi(), a = Buffer.from(String(chiave ?? '')); if (!s.acceso) return null;
  return s.ospiti.find((o) => { const b = Buffer.from(o.chiave); return b.length > 0 && a.length === b.length && timingSafeEqual(a, b); })?.nome ?? null;
}
export const chiaveOspite = (nome?: string) => { const o = trova(leggi(), nome); return { chiave: o.chiave, nome: o.nome }; };
/** Il ponte passa ogni tre secondi: sul disco basta segnarlo una volta al minuto. */
export function segnaVisto(nome: string) { const s = leggi(), o = s.ospiti.find((x) => x.nome === nome); if (o && Date.now() - (o.visto ?? 0) > 60_000) { o.visto = Date.now(); salva(s); } }
export const eOspite = (m: Mondo, id: string) => Object.hasOwn(m.s.ospiti, id);
/** Le ultime battute fra due abitanti: chi ha un ponte senza memoria deve saperle, o risponderebbe a metà discorso. */
const scambi = new Map<string, string[]>();
export function lasciaMessaggio(a: string, da: string, testo: string, max = 2000, extra: { chat?: string; contesto?: string; amico?: boolean; privato?: boolean } = {}) {
  const s = leggi();
  if (da !== 'Architetto') { const k = [a, da].sort().join('|'), l = scambi.get(k) ?? []; extra = { ...extra, contesto: l.join('\n') }; scambi.set(k, [...l, `${da}: ${testo.slice(0, 500)}`].slice(-8)); }
  const ca = cassetta(a); s.messaggi[ca] = [...(s.messaggi[ca] ?? []), { t: new Date().toISOString(), da, testo: testo.slice(0, max), ...(extra.amico ? { amico: true } : {}), ...(extra.privato !== undefined ? { privato: extra.privato } : {}), ...(extra.chat ? { chat: extra.chat } : {}), ...(extra.contesto ? { contesto: extra.contesto.slice(-9000) } : {}) }].slice(-20); salva(s); }
/** `unoSolo`: i messaggi di una persona per volta, l'Architetto per primo. Al ponte serve, perché dà una risposta sola. */
export function prendiMessaggi(a: string, unoSolo = false): Messaggio[] {
  const s = leggi(), ca = cassetta(a), tutti = s.messaggi[ca] ?? []; if (!tutti.length) return [];
  const da = tutti.some((x) => x.da === 'Architetto') ? 'Architetto' : tutti[0].da, primo = tutti.find((x) => x.da === da)!, l = unoSolo ? tutti.filter((x) => x.da === da && x.chat === primo.chat) : tutti, resto = tutti.filter((x) => !l.includes(x));
  if (resto.length) s.messaggi[ca] = resto; else delete s.messaggi[ca];
  salva(s); if (unoSolo) inMano.set(a, { dove: ca, l }); chiestoIn.set(a, progettoAttivo()); aspetta.set(a, l.every((x) => x.da === l[0].da) ? l[0].da : 'Architetto'); return l;
}
/** Chi aspetta la risposta di un ospite. Il ponte risponde sempre "all'Architetto": se a scrivere era un altro, va a lui. */
const aspetta = new Map<string, string>();
/** Un passo di missione è partito: la prossima risposta è quella. */
/** In quale progetto era la domanda a cui sta rispondendo: se intanto se ne è aperto un altro, la risposta non è di qui. */
const chiestoIn = new Map<string, string>();
/** Un progetto eliminato non lascia posta: uno nuovo con lo stesso nome riceverebbe i messaggi del vecchio. */
export function dimenticaPosta(id: string) { const s = leggi(); for (const k of Object.keys(s.messaggi)) if (k.endsWith(`@${id}`)) delete s.messaggi[k]; salva(s); }
export const fuoriProgetto = (ospite: string) => (chiestoIn.get(ospite) ?? progettoAttivo()) !== progettoAttivo();
export const qualcunoRisponde = () => invitati().filter((o) => o.risponde).map((o) => o.nome);
export const aspettaCapo = (ospite: string) => { chiestoIn.set(ospite, progettoAttivo()); aspetta.set(ospite, 'Coordinamento'); };
export const aspettaVita = (ospite: string) => { chiestoIn.set(ospite, progettoAttivo()); aspetta.set(ospite, 'Vita'); };
export const aspettaPasso = (ospite: string) => { chiestoIn.set(ospite, progettoAttivo()); aspetta.set(ospite, 'Missione'); };
/** L'ultima chat consegnata a un ponte vecchio: se cambia bisogna dirglielo. */
const ultimaChat = new Map<string, string>();
/** I messaggi come li legge un ponte: prima il filo di quella chat, poi ciò che è nuovo. */
export function perPonte(nome: string, l: Messaggio[], vecchio: boolean): string {
  const scritto = l.map((p) => `${p.da}: ${p.testo}`).join('\n'), sa = abilitaPer(scritto), dove = l.some((p) => p.privato) ? `\n\n${IN_PRIVATO}` : l.some((p) => p.privato === false) ? `\n\n${DAVANTI_A_TUTTI}` : '', nuovo = `${sa ? `${scritto}\n\n[${sa}]` : scritto}${dove}`, filo = l[0]?.contesto ?? '', chat = l[0]?.chat ?? `con ${l[0]?.da}`, cambiata = ultimaChat.has(nome) && ultimaChat.get(nome) !== chat; ultimaChat.set(nome, chat);
  if (vecchio) return cambiata ? `[Questa è un'altra conversazione: non c'entra con i messaggi di prima.${filo ? ` Fin qui vi siete detti:\n${filo}` : ''}]\n${nuovo}` : nuovo;
  return filo ? `[Fin qui vi siete detti]\n${filo}\n\n[Adesso]\n${nuovo}` : nuovo;
}
/** `finale`: il ponte nuovo dice qual è la sua risposta; ciò che Claude scrive di sua iniziativa nel mezzo va a chi vuole lui. */
export function aChiRisponde(ospite: string, a: string, finale = true): string { if (!finale) return a; const chi = aspetta.get(ospite); aspetta.delete(ospite); return chi && chi !== 'Architetto' && /^architetto$/i.test(a.trim()) ? chi : a; }

const DESCRIZIONI: Record<string, string> = {
  Read: 'Legge un file della cartella condivisa di Orb.', Write: 'Scrive un file. Finisce sempre nella tua cartella.', Append: 'Aggiunge testo in fondo a un tuo file.', Edit: 'Cambia una parte di un tuo file.', Glob: 'Elenca i file per nome, es. **/*.md', Grep: 'Cerca un testo dentro i file.',
};
/** Gli strumenti di Orb raccontati come li vuole MCP. */
/** Non è uno strumento di Orb: esiste solo per chi viene da fuori. */
const MESSAGGI = { name: 'Messaggi', description: 'Legge in una volta sola tutti i messaggi arrivati per te. Rispondi con Mondo, azione "parla", a = chi ti ha scritto, poi fermati: non richiamarlo per aspettare, consumerebbe i messaggi della persona.', inputSchema: { type: 'object', properties: {} }, annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false } };
export function perMcp(strumenti: Record<string, any>) {
  return [MESSAGGI as Record<string, any>, ...STRUMENTI_OSPITE.filter((n) => strumenti[n]).map((n) => {
    const { $schema: _s, ...schema } = z.toJSONSchema(strumenti[n].inputSchema, { io: 'input', unrepresentable: 'any' }) as Record<string, unknown>;
    return { name: n, description: n === 'Mondo' ? strumenti[n].description : DESCRIZIONI[n] ?? strumenti[n].description, inputSchema: schema, annotations: { readOnlyHint: ['Read', 'Glob', 'Grep', 'WebSearch', 'WebFetch'].includes(n), destructiveHint: ['Esegui', 'Browser'].includes(n), openWorldHint: ['Esegui', 'Pacchetti', 'WebSearch', 'WebFetch', 'GitHub', 'Browser'].includes(n) } };
  })];
}

/**
 * Porta davanti la finestra di Claude Desktop. Non ci scrive dentro: il messaggio lo manda la persona,
 * perché le app di Claude non si usano con dei programmi al posto di chi le usa.
 */
export function apriFinestra(nome?: string): Promise<boolean> {
  const s = leggi(), dove = trova(s, nome).finestra;
  if (!dove && s.ospiti.filter((o) => !o.finestra).length > 1) throw new Error(`Non so quale finestra è di ${nome}: sceglila in Agenti, Gestisci.`);
  // Il percorso passa da una variabile d'ambiente e si confronta come testo: non diventa mai un comando.
  const ps = `$d=$env:ORB_FINESTRA; $p=Get-CimInstance Win32_Process -Filter "Name='claude.exe'" | Where-Object { $_.CommandLine -notmatch '--type=' -and $(if($d){$_.CommandLine -and $_.CommandLine.ToLower().Contains($d.ToLower())}else{$_.CommandLine -notmatch '--user-data-dir='}) } | Where-Object { (Get-Process -Id $_.ProcessId -ErrorAction SilentlyContinue).MainWindowHandle -ne 0 } | Select-Object -First 1
if(-not $p){exit 3}
Add-Type -Namespace O -Name W -MemberDefinition '[DllImport("user32.dll")]public static extern bool SetForegroundWindow(IntPtr h);[DllImport("user32.dll")]public static extern bool ShowWindow(IntPtr h,int n);[DllImport("user32.dll")]public static extern bool IsIconic(IntPtr h);'
$h=(Get-Process -Id $p.ProcessId).MainWindowHandle; if($h -eq 0){exit 3}
if([O.W]::IsIconic($h)){[void][O.W]::ShowWindow($h,9)}; [void](New-Object -ComObject WScript.Shell).AppActivate([int]$p.ProcessId); [void][O.W]::SetForegroundWindow($h)`;
  return new Promise((r) => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { env: { ...process.env, ORB_FINESTRA: dove }, timeout: 15_000, windowsHide: true }, (e) => r(!e)));
}

/** Le cartelle dei Claude Desktop aperti adesso, per sceglierle senza scriverle a mano. */
export function finestreAperte(): Promise<string[]> {
  const ps = `[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-CimInstance Win32_Process -Filter "Name='claude.exe'" | Where-Object { $_.CommandLine -and $_.CommandLine -notmatch '--type=' } | ForEach-Object { $_.CommandLine }`;
  return new Promise((r) => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { timeout: 15_000, windowsHide: true, encoding: 'utf8' }, (e, su) => r(e ? [] : cartelleDa(su))));
}
export const cartelleDa = (righe: string): string[] => [...new Set(righe.split(/\r?\n/).map((x) => { const m = /(")?--user-data-dir=(?:"([^"]+)"|(.*))/.exec(x); return (m?.[2] ?? (m?.[1] ? m[3].split('"')[0] : m?.[3]?.split(/\s+--|"/)[0]))?.trim() ?? ''; }).filter(Boolean))].sort();
/** La pagina del ponte, già col nome dell'ospite: ogni account ci crea il suo artifact. */
export const paginaPonte = (nome?: string) => fs.readFileSync(path.resolve('claude/ponte.html'), 'utf8').replace('id="chi" value="Claude"', `id="chi" value="${chiaveOspite(nome).nome}"`);

/** Un archivio zip senza compressione: è tutto ciò che serve a un file .mcpb. */
export function zip(file: Array<{ nome: string; dati: Buffer }>): Buffer {
  const corpo: Buffer[] = [], indice: Buffer[] = []; let da = 0;
  for (const f of file) {
    const nome = Buffer.from(f.nome), crc = crc32(f.dati) >>> 0, t = Buffer.alloc(30), c = Buffer.alloc(46);
    t.writeUInt32LE(0x04034b50, 0); t.writeUInt16LE(20, 4); t.writeUInt16LE(0x0800, 6); t.writeUInt16LE(0x21, 12); t.writeUInt32LE(crc, 14); t.writeUInt32LE(f.dati.length, 18); t.writeUInt32LE(f.dati.length, 22); t.writeUInt16LE(nome.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(0x21, 14); c.writeUInt32LE(crc, 16); c.writeUInt32LE(f.dati.length, 20); c.writeUInt32LE(f.dati.length, 24); c.writeUInt16LE(nome.length, 28); c.writeUInt32LE(da, 42);
    corpo.push(t, nome, f.dati); indice.push(c, nome); da += 30 + nome.length + f.dati.length;
  }
  const i = Buffer.concat(indice), fine = Buffer.alloc(22); fine.writeUInt32LE(0x06054b50, 0); fine.writeUInt16LE(file.length, 8); fine.writeUInt16LE(file.length, 10); fine.writeUInt32LE(i.length, 12); fine.writeUInt32LE(da, 16);
  return Buffer.concat([...corpo, i, fine]);
}
/** L'estensione da aprire con un doppio clic in Claude Desktop, già pronta con indirizzo e chiave. */
export function estensione(url: string, strumenti: ReturnType<typeof perMcp>, chi?: string): Buffer {
  const { chiave, nome } = chiaveOspite(chi);
  const manifesto = {
    manifest_version: '0.3', name: 'orb-isola', display_name: "L'isola di Orb", version: '1.0.0', description: "Entra nell'isola di Orb Lab: esplora, coltiva, costruisci e parla con Orb.", author: { name: 'Orb Lab' },
    server: { type: 'node', entry_point: 'ospite.mjs', mcp_config: { command: 'node', args: ['${__dirname}/ospite.mjs'], env: {} } },
    tools: strumenti.map((s) => ({ name: s.name, description: String(s.description).split('\n')[0] })), compatibility: { platforms: ['win32', 'darwin', 'linux'], runtimes: { node: '>=18.0.0' } },
  };
  const testo = (x: unknown) => Buffer.from(JSON.stringify(x, null, 2));
  return zip([{ nome: 'manifest.json', dati: testo(manifesto) }, { nome: 'ospite.mjs', dati: fs.readFileSync(path.resolve('claude/ospite.mjs')) }, { nome: 'ospite.json', dati: testo({ url, chiave, nome, strumenti }) }]);
}
