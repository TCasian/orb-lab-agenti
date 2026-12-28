import { guidaOggetti } from '../src/mondo/modelli.ts';
import { scoperteInBreve } from './medico.ts';
import { abilitaInBreve } from './abilita.ts';
import fs from 'fs';
import { percorso, soloChat } from './config.ts';
import { listAgents, spawnAgent, updateAgent, removeAgent, annota, type AgentDef } from '../agentSwarm.ts';
import { aggiungiEsito } from './approvazioni.ts';
import { detto as alGruppo, novita, voce } from './gruppo.ts';
import { inBreve, senzaSegno } from '../src/mondo/breve.ts';
import { navigatore } from './navigatore.ts';
import { leggiBoard, scriviBoard } from './board.ts';
import { passoAttuale, togliLavoro } from './lavoro.ts';
import { quantoMondo } from './orb/quantoMondo.ts';
import { invitati, limiti } from './ospiti.ts';
import { mondo } from './mondo.ts';
import { legameOspite, perOspite } from './ospitalita.ts';
import type { CapabilitySet } from './permissions.ts';

/**
 * Gli agenti che Orb crea e dirige.
 *
 * Sono gli stessi che l'Architetto vede in Altro > Agenti. Un agente non fa un
 * compito e si ferma: riceve una MISSIONE e la porta avanti da solo, un
 * risveglio dopo l'altro, scegliendo lui quanto aspettare tra uno e l'altro.
 * Va avanti finché non dichiara di aver finito, finché non resta bloccato, o
 * finché Orb (o l'Architetto) non lo spegne. È Orb che decide quando basta.
 *
 * Non hanno mai più permessi di lei, non possono crearne altri, scrivono solo
 * nella loro cartella, e ciò che vogliono inviare passa dallo stesso sì
 * dell'Architetto che vale per Orb.
 */
export const MAX_ACCESI = 3;
const MAX_INSIEME = 2;          // quanti possono lavorare davvero nello stesso momento
const MAX_CICLI = 50;           // dopo tanti risvegli si ferma e chiede a Orb se continuare
const MAX_DURATA_MS = 3 * 3_600_000;
const MAX_CICLI_ORA = 60;       // freno globale: protegge le richieste gratuite del giorno
const PAUSA_DEF_MS = 180_000;
const PAUSA_MAX_MS = 600_000;
const pausaMin = () => Math.max(2_000, Number(process.env.ORB_AGENTE_PAUSA_MIN_MS) || 60_000);

export const CERVELLI = {
  ragionatore: { brain: 'cloud:nvidia/nemotron-3-ultra-550b-a55b', per: 'ricerche e problemi difficili' },
  veloce: { brain: 'cloud:gemini-3.5-flash-lite', per: 'compiti brevi, riassunti' },
  programmatore: { brain: 'cloud:qwen3.8-27b', per: 'codice e script' },
  economico: { brain: 'cloud:nvidia/nemotron-3.5-lightning-30b-a3b', per: 'lavori ripetitivi e semplici' },
} as const;
export type Cervello = keyof typeof CERVELLI;

/** Valgono per ogni agente, qualunque carattere gli sia stato dato. */
export const REGOLE_AGENTI = `- Non sei Orb: hai un carattere e un modo di pensare tuoi.`;


type Lavoro = { stop: AbortController; missione: string; da: number; /** Se la missione è di un ospite della diretta. */ ospite?: { nome: string; chat?: string }; cicli: number; vuoti: number; saltati?: number; prossimo: number; ultimo: string; /** Chi gli ha dato il compito: a lui racconta com'è andata. */ da0: 'Orb' | 'Architetto' | 'Obiettivo'; timer?: NodeJS.Timeout };
const lavori = new Map<string, Lavoro>();
let cicliRecenti: number[] = [];
let caps0: CapabilitySet = {};
/** I permessi com'erano nell'ultimo messaggio della pagina. */
export const capsCorrenti = (): CapabilitySet => {
  if (Object.keys(caps0).length) return caps0;
  // Dopo un riavvio, a pagina chiusa, valgono gli ultimi interruttori salvati: mai più permessi di prima.
  try { return JSON.parse(fs.readFileSync(percorso('vita', 'ORB_VITA_FILE'), 'utf8')).richiesta?.capabilities ?? {}; } catch { return {}; }
};
let riavvioDetto = false;

/** Quanti passi fa al massimo per un ospite. */
const MAX_OSPITE = 8;
legameOspite.alLavoro = () => [...lavori].filter(([, w]) => w.ospite).map(([id]) => diId(id)?.name ?? '');
const accesi = () => listAgents().filter((a) => a.active);
const trova = (nome: string) => accesi().find((a) => a.name.toLowerCase() === nome.trim().toLowerCase());
const diId = (id: string) => listAgents().find((a) => a.id === id);
const cartella = (a: AgentDef) => `agenti/${a.name.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || a.id}`;
const capsAgente = (): CapabilitySet => ({ ...caps0, agenti: false, build: false, pay: false, oggettiLiberi: caps0.build !== false && caps0.oggettiLiberi !== false });

/**
 * Il turno di un agente. È un seam: i test ne infilano uno finto, così la vita
 * dell'agente si prova senza chiamare un modello vero.
 */
export type Esecutore = (a: AgentDef, prompt: string, caps: CapabilitySet, signal: AbortSignal, turniVuoti: number) => Promise<{ say: string; wake: number; file: string[] }>;
let esecutore: Esecutore | null = null;
export const __setEsecutore = (e: Esecutore | null) => { esecutore = e; };

/** I file nati da uno script: prima video, audio e immagini, e mai i pezzi di lavorazione a centinaia. */
export function daScript(eventi: Array<{ creati?: string[] }>, sua: string): string[] {
  const l = [...new Set(eventi.flatMap((e) => e.creati ?? []))].map((f) => f.replace(/\\/g, '/')).filter((f) => (f.startsWith(`${sua}/`) || !/^(agenti|vault|abilita|strumenti|memoria)\//.test(f)) && !/(^|\/)(python-runs|\.pacchetti|node_modules|__pycache__|te?mp|cache|frames?|fotogrammi)(\/|$)|\.pyc$/i.test(f)), peso = (f: string) => (/\.(mp4|webm|mov)$/i.test(f) ? 0 : /\.(mp3|wav|m4a)$/i.test(f) ? 1 : /\.(png|jpe?g|webp)$/i.test(f) ? 3 : 2);
  return l.sort((x, y) => peso(x) - peso(y)).slice(0, 8);
}
async function eseguiTurno(a: AgentDef, prompt: string, caps: CapabilitySet, signal: AbortSignal, turniVuoti = 0): Promise<{ say: string; wake: number; file: string[] }> {
  if (esecutore) return esecutore(a, prompt, caps, signal, turniVuoti);
  // Importato qui: runOrb carica gli strumenti, e gli strumenti caricano questo file.
  const { runOrb } = await import('./mastra/runOrb.ts');
  // L'agente ha una missione: l'isola entra nel contesto solo se la missione è lì.
  const quanto = guidaOggetti(prompt) && !soloChat() ? 'poco' as const : quantoMondo(passoAttuale(a.name)?.testo ?? prompt.split('\n')[0], true, false, [...accesi().map((x) => x.name), ...invitati().map((x) => x.nome), 'Orb'].filter((n) => n !== a.name));
  const bacheca = leggiBoard(quanto === 'no' ? 8 : 12, 240);
  const isola = quanto === 'no' ? '' : mondo()?.inBreve(a.name);
  const promptConBoard = (isola ? `[L'isola in cui vivi, si usa con lo strumento Mondo] ${isola}\n\n` : '') + (bacheca ? `${prompt}\n\n[Bacheca condivisa — messaggi recenti tra Orb e gli agenti. Puoi rispondere a loro.]\n${bacheca}` : prompt);
  // Un cervello 'locale' (Ollama) va instradato sul percorso locale, NON come modello cloud:
  // altrimenti FreeLLM risponde "Model 'locale' is not in the catalog" e ogni passo fallisce.
  const locale = a.brain === 'locale' || a.brain.startsWith('ollama');
  const r = await runOrb({
    prompt: promptConBoard, system: istruzioniAgente(a), signal, thread: `agente-${a.id}`, chi: a.name,
    model: locale ? 'locale' : 'cloud', cloudModel: locale ? 'auto' : (a.brain.replace(/^cloud:?/, '') || 'auto'), scriviSolo: cartella(a), senzaMondo: quanto === 'no',
    capabilities: { ...caps, agenti: false, build: false, pay: false }, turniVuoti,
  });
  let say = '', wake = 0;
  try { const d = JSON.parse(r.text); say = String(d.say ?? ''); wake = Number(d.wake_in_sec) || 0; } catch { say = String(r.text ?? ''); }
  if (say.trim()) { if (!perOspite(a.name)) scriviBoard(a.name, say); mondo()?.dici(a.name, say); }
  mondo()?.libero(a.name);
  return { say: say.slice(0, 2500) || 'nessun resoconto', wake, file: [...new Set([...r.web.filter((e) => e.tool === 'Write').map((e) => String(e.path)), ...daScript(r.web, cartella(a))])] };
}

/** Un risveglio suo, senza missione: un turno solo, con l'isola e i file. Conta nel freno di tutti. */
export async function vivi(nome: string, prompt: string): Promise<string> {
  const a = trova(nome); if (!a || lavori.has(a.id)) return '';
  cicliRecenti = cicliRecenti.filter((t) => t > Date.now() - 3_600_000); if (cicliRecenti.length >= MAX_CICLI_ORA) return ''; cicliRecenti.push(Date.now());
  const stop = new AbortController(), t = setTimeout(() => stop.abort(), 5 * 60_000); t.unref?.(); // non deve restare appeso
  const c = capsAgente(); try { return (await eseguiTurno(a, prompt, { ...c, python: false, web: false, navigatore: false }, stop.signal)).say; } finally { clearTimeout(t); }
}

export function creaAgente(o: { nome: string; ruolo: string; carattere: string; cervello: Cervello }, stanzaId: string): string {
  const nome = o.nome.trim().slice(0, 24);
  if (!nome || /^(orb|architetto|tutti)$/i.test(nome)) return 'NON CREATO: scegli un altro nome.';
  if (trova(nome)) return `NON CREATO: "${nome}" esiste già. Dagli una missione con "affida" o spegnilo.`;
  if (accesi().length >= MAX_ACCESI) return `NON CREATO: ci sono già ${MAX_ACCESI} agenti accesi (${accesi().map((a) => a.name).join(', ')}). Spegnine uno.`;
  if (!o.carattere.trim()) return 'NON CREATO: descrivi il suo carattere, deve essere diverso dal tuo.';
  const cv = CERVELLI[o.cervello] ?? CERVELLI.veloce;
  spawnAgent({ name: nome, role: o.ruolo.slice(0, 80), brain: cv.brain, personality: o.carattere.slice(0, 1200), roomId: stanzaId });
  return `Creato ${nome} (${o.ruolo}, cervello ${o.cervello}). Ora dagli una missione con azione "affida": la porterà avanti da solo finché non lo spegni.`;
}

export function istruzioniAgente(a: AgentDef): string {
  return `Sei ${a.name}, un agente creato da Orb. Non sei Orb: hai un carattere e un modo di pensare tuoi.
Ruolo: ${a.role}
Carattere: ${a.personality}

${REGOLE_AGENTI}

COME VIVI
- Orb ti dà una MISSIONE e tu la porti avanti da solo. A ogni risveglio fai UN passo concreto con gli strumenti e lascialo scritto in un file con Write: un passo che non scrive niente è perso. Non limitarti ad annunciare e non rileggere ciò che hai già letto. Ricordi i risvegli precedenti: non ripeterti.
- Salva i tuoi file solo in ${cartella(a)}/. I file degli altri puoi leggerli, non modificarli.
- Non puoi creare altri agenti o fare pagamenti. Inviare moduli dal web lo puoi proporre, ma decide l'Architetto.
- Decidi tu quanto dormire tra un passo e l'altro con "wake_in_sec" (minimo 60). Se non c'è un passo utile adesso, dormi a lungo invece di girare a vuoto.
- Quando la missione è compiuta, scrivi FINITO all'inizio di "say" con il risultato. Se sei bloccato e ti serve l'Architetto o Orb, scrivi BLOCCATO e perché. In entrambi i casi ti fermi e aspetti.${abilitaInBreve() ? `

${abilitaInBreve()}` : ''}${scoperteInBreve(a.mission ?? '') ? `

${scoperteInBreve(a.mission ?? '')}` : ''}

RISPOSTA: un solo JSON {"say": "cosa hai fatto in questo passo, con link e file; FINITO o BLOCCATO se è il caso", "wake_in_sec": 180, "actions": []}. Massimo 1200 caratteri in "say".`;
}

/** Aggiorna i permessi che gli agenti erediteranno (li manda Orb a ogni suo turno) e riprende chi si era fermato a un riavvio. */
export function sincronizza(caps: CapabilitySet) {
  caps0 = { ...caps };
  for (const a of accesi()) {
    if (!a.working || lavori.has(a.id) || !a.mission) continue;
    if (lavori.size >= MAX_INSIEME) { updateAgent(a.id, { working: false, stato: 'in pausa dopo il riavvio' }); continue; }
    avvia(a, a.mission, 0, a.ospite ? 'Architetto' : 'Orb', a.ospite ? { nome: a.ospite } : undefined);
    if (!riavvioDetto) { aggiungiEsito(`${a.name} ha ripreso la sua missione dopo un riavvio del programma.`); riavvioDetto = true; }
  }
}

export async function affida(nome: string, missione: string, caps: CapabilitySet, da: 'Orb' | 'Architetto' | 'Obiettivo' = 'Orb', passi?: number, /** La chiede un ospite della diretta: strumenti ridotti, pochi passi, e se ne parla in quella chat. */ ospite?: { nome: string; chat: string }): Promise<string> {
  caps0 = { ...caps };
  const claude = invitati().find((o) => o.nome.toLowerCase() === nome.trim().toLowerCase()); if (claude) return (await import('./missioni.ts')).affidaClaude(claude.nome, missione, da, passi);
  const a = trova(nome);
  if (!a) return `Nessun agente acceso si chiama "${nome}". ${elencoAgenti()}`;
  if (!missione.trim()) return 'NON AFFIDATO: scrivi la missione, con tutto ciò che gli serve sapere (non vede la tua conversazione).';
  if (lavori.has(a.id)) return `${a.name} sta già lavorando a: "${lavori.get(a.id)!.missione.slice(0, 120)}". Aspetta che finisca o spegnilo.`;
  if (lavori.size >= MAX_INSIEME) return `NON AFFIDATO: stanno già lavorando in ${MAX_INSIEME}. Aspetta che uno finisca.`;
  annota('orb', a.id, `Missione per ${a.name}: ${missione.slice(0, 1500)}`, a.roomId);
  avvia(a, missione, 1, da, ospite); if (da === 'Orb') voce('Orb', inBreve(missione, 260), { a: a.name });
  return `${a.name} ha ricevuto la missione e la porta avanti da solo, un passo alla volta, finché non la finisce o lo spegni. I suoi file finiscono SOLO in ${cartella(a)}/, anche se nella missione hai scritto un altro percorso: all'Architetto di' quello vero. Il suo lavoro lo vedi fra gli agenti; gli avanzamenti importanti ti arrivano fra i risultati. Tu intanto fai altro.`;
}

function avvia(a: AgentDef, missione: string, _ciclo0: number, da: 'Orb' | 'Architetto' | 'Obiettivo' = 'Orb', ospite?: { nome: string; chat?: string }) {
  const stop = new AbortController();
  const w: Lavoro = { stop, missione, da: Date.now(), cicli: 0, vuoti: 0, prossimo: Date.now(), ultimo: '', da0: da, ospite };
  lavori.set(a.id, w);
  updateAgent(a.id, { working: true, mission: missione, stato: 'al lavoro', ospite: ospite?.nome });
  const t = setTimeout(() => void ciclo(a.id), 50);
  t.unref?.();
  w.timer = t;
}

async function ciclo(id: string) {
  const w = lavori.get(id);
  if (!w || w.stop.signal.aborted) return;
  const a = diId(id);
  if (!a || !a.active) { lavori.delete(id); return; }

  cicliRecenti = cicliRecenti.filter((t) => t > Date.now() - 3_600_000);
  if (cicliRecenti.length >= MAX_CICLI_ORA) { ferma(a, w, 'pausa', ''); aggiungiEsito(`${a.name} si è fermato: gli agenti hanno fatto troppi passi nell'ultima ora. Riaffidagli la missione più tardi se vuoi che continui.`); return; }
  cicliRecenti.push(Date.now());
  w.cicli++;

  const dalGruppo = w.da0 !== 'Architetto' ? novita(a.name) : '';
  const prompt = (w.cicli === 1
    ? `MISSIONE: ${w.missione}\n\nÈ il tuo primo risveglio su questa missione. Fai subito il primo passo concreto con gli strumenti e scrivine il risultato in un file.${guidaOggetti(w.missione) ? `\n\n${guidaOggetti(w.missione)}` : ''}`
    : `Risveglio numero ${w.cicli}. Stessa missione: "${w.missione.slice(0, 400)}".\nNel passo precedente hai detto: «${w.ultimo.replace(/\s+/g, ' ').slice(0, 300)}».${guidaOggetti(w.missione) && w.cicli < 6 ? `\n${guidaOggetti(w.missione)}` : ''}\nNON ripeterlo e NON rileggere ciò che hai già letto. Scegli UNA cosa nuova e concreta, falla ORA con gli strumenti e scrivi il risultato in un file con Write. Il turno finisce quando rispondi: ciò che annunci e non fai è perso. Scrivi FINITO se la missione è compiuta, BLOCCATO se ti serve l'Architetto.`) + (dalGruppo ? `\n\n${dalGruppo}` : '');

  let say = '', wake = 0, file: string[] = [];
  try { ({ say, wake, file } = await eseguiTurno(a, prompt, capsAgente(), w.stop.signal, w.vuoti)); }
  catch (e) { if (w.stop.signal.aborted) return; say = `(questo passo non è riuscito: ${e instanceof Error ? e.message.slice(0, 200) : e})`; }
  if (w.stop.signal.aborted || lavori.get(id) !== w) return;

  w.vuoti = file.length ? 0 : w.vuoti + 1;
  w.ultimo = say;
  const resoconto = file.length ? `${say}\nFile: ${file.join(', ')}` : say;
  annota(a.id, 'orb', resoconto, a.roomId);
  updateAgent(a.id, { stato: `al lavoro · ${w.cicli}° passo` });
  if (w.da0 !== 'Architetto' && !/^\(questo passo non/.test(say)) alGruppo(a.name, say, /IL TUO COMPITO: (.+)/.exec(w.missione)?.[1] ?? w.missione, file);

  // Il compito dato dalla chat torna in chat: i passi di mezzo restano nel pannello Agenti.
  const alCapo = (t: string) => { if (w.da0 === 'Architetto') mondo()?.scriviGli(a.name, t, w.ospite?.chat ? { chat: w.ospite.chat } : {}); }, /** Ciò che nasce da un ospite non entra nei pensieri di Orb: lei ha tutti gli strumenti. */ aOrb = w.da0 !== 'Obiettivo' && !w.ospite;
  // Chi è appena arrivato fa un passo e si presenta: poi aspetta te, non va avanti da solo.
  const soloUno = /\bFai un passo solo:/.test(w.missione) && !/^\(questo passo non/.test(say) && say.trim().length > 20, finito = soloUno || /\bFINITO\b/i.test(say);
  const bloccato = /\bBLOCCATO\b/i.test(say);
  if (w.cicli === 1 && !finito && !bloccato) if (aOrb) aggiungiEsito(`${a.name} ha cominciato la missione. Primo passo (è quello che dice lui, verifica):\n${resoconto.slice(0, 1200)}`);
  if (finito) { ferma(a, w, 'finito', say); if (soloUno) mondo()?.scriviGli(a.name, senzaSegno(say), { chat: mondo()?.chatDi.get(a.name), file: file.slice(-4) }); else alCapo(resoconto); if (aOrb) aggiungiEsito(`${a.name} dice di aver FINITO "${w.missione.slice(0, 140)}". Controlla prima di fidarti:\n${resoconto.slice(0, 1600)}`); return; }
  if (bloccato) { ferma(a, w, 'bloccato', say); alCapo(resoconto); if (aOrb) aggiungiEsito(`${a.name} si è BLOCCATO su "${w.missione.slice(0, 140)}":\n${resoconto.slice(0, 1600)}`); return; }
  if (w.cicli >= (w.ospite ? MAX_OSPITE : MAX_CICLI) || Date.now() - w.da > MAX_DURATA_MS) {
    ferma(a, w, 'pausa', say); alCapo(`Mi sono fermato dopo ${w.cicli} passi senza finire. Se vuoi che continui, dimmelo.\n${resoconto}`);
    if (aOrb) aggiungiEsito(`${a.name} lavora da molto (${w.cicli} passi) e si è messo in pausa senza finire. Riaffidagli la missione se vuoi che continui, o spegnilo.`);
    return;
  }

  // Un passo saltato per colpa di un modello occupato si riprova presto. E chi ha un compito del gruppo non fa aspettare gli altri.
  const saltato = /^\(questo passo non/.test(say); w.saltati = saltato ? (w.saltati ?? 0) + 1 : 0;
  const breve = Math.min(pausaMin(), 15_000), pausa = saltato ? Math.min(PAUSA_MAX_MS, breve * 2 ** Math.min(5, w.saltati - 1)) : w.da0 === 'Obiettivo' || w.ospite ? Math.max(breve, Math.min(90_000, wake * 1000)) : Math.min(PAUSA_MAX_MS, Math.max(pausaMin(), wake > 0 ? wake * 1000 : PAUSA_DEF_MS));
  w.prossimo = Date.now() + pausa;
  w.timer = setTimeout(() => void ciclo(id), pausa);
  w.timer?.unref?.();
}

/** Lo stesso agente con un'altra testa: un modello diverso sbaglia cose diverse. Restituisce il nome del cervello nuovo, o vuoto se li ha provati tutti. */
export function cambiaCervello(nome: string, provati: string[]): string { const a = trova(nome); if (!a) return ''; const ora = Object.entries(CERVELLI).find(([, v]) => v.brain === a.brain)?.[0] ?? '', n = (['ragionatore', 'programmatore', 'veloce', 'economico'] as Cervello[]).find((k) => k !== ora && !provati.includes(k)); if (!n) return ''; updateAgent(a.id, { brain: CERVELLI[n].brain }); return n; }
/** Gli è arrivato qualcosa di importante: invece di aspettare la pausa, il prossimo passo parte adesso. */
export function sollecita(nome: string): void { const a = trova(nome), w = a && lavori.get(a.id); if (!a || !w || !w.timer || (w.prossimo ?? 0) < Date.now() + 2500) return; clearTimeout(w.timer); w.prossimo = Date.now() + 2000; w.timer = setTimeout(() => void ciclo(a.id), 2000); w.timer.unref?.(); }

/** Spegne il motore di un lavoro (non l'agente) e segna in che stato è rimasto. */
function ferma(a: AgentDef, w: Lavoro, stato: 'finito' | 'bloccato' | 'pausa', _ultimo: string) {
  clearTimeout(w.timer);
  w.stop.abort();
  if (lavori.get(a.id) === w) lavori.delete(a.id);
  void navigatore.chiudiScheda(a.name).catch(() => {});
  const etichetta = stato === 'finito' ? 'missione compiuta' : stato === 'bloccato' ? 'bloccato, aspetta' : 'in pausa, non finito';
  updateAgent(a.id, { working: false, stato: etichetta });
}

/** Ferma il lavoro di un agente: quando viene spento, tolto, o quando l'Architetto toglie il permesso. */
export function fermaLavoro(id: string) {
  const w = lavori.get(id);
  if (w) { clearTimeout(w.timer); w.stop.abort(); lavori.delete(id); }
  const a = diId(id);
  if (a) { updateAgent(id, { working: false }); void navigatore.chiudiScheda(a.name).catch(() => {}); }
}
/** Il progetto si chiude: si smette di lavorare ma la missione resta segnata, e riprende quando lo si riapre. */
export function sospendiTutti() { for (const [id, w] of [...lavori]) { clearTimeout(w.timer); w.stop.abort(); lavori.delete(id); const a = diId(id); if (a) void navigatore.chiudiScheda(a.name).catch(() => {}); } }
export function fermaTutti() { for (const id of [...lavori.keys()]) fermaLavoro(id); }

export function spegni(nome: string): string {
  const a = trova(nome);
  if (!a) return `Nessun agente acceso si chiama "${nome}".`;
  fermaLavoro(a.id);
  // In pausa resta ACCESO (active): così puoi riaffidargli una missione o eliminarlo per nome. Via del tutto solo con elimina.
  updateAgent(a.id, { working: false, stato: 'in pausa' });
  return `${a.name} è in pausa: non lavora più, ma resta nella stanza. Puoi riaffidargli una missione, o eliminarlo del tutto con "elimina".`;
}

/** Toglie l'agente del tutto: ferma la missione e lo rimuove dalla stanza e dal pannello. I suoi file restano. */
export function elimina(nome: string): string {
  const a = trova(nome);
  if (!a) return `Nessun agente acceso si chiama "${nome}".`;
  fermaLavoro(a.id);
  removeAgent(a.id);
  togliLavoro(a.name);
  return `${a.name} è stato eliminato del tutto: non esiste più. I suoi file restano in ${cartella(a)}/.`;
}

export function elencoAgenti(): string {
  const tutti = accesi(), liberi = invitati().filter((o) => o.ponte), claude = liberi.length ? ` Claude a cui puoi affidare missioni: ${liberi.map((o) => `${o.nome}${limiti(o.nome) ? ` (${limiti(o.nome)})` : ''}`).join(', ')}.` : '';
  if (!tutti.length) return `Nessun agente acceso. Creane uno con "crea" se hai un lavoro da affidargli.${claude}`;
  return `Agenti accesi: ${tutti.map((a) => {
    const w = lavori.get(a.id);
    const dove = w ? `al ${w.cicli}° passo da ${Math.round((Date.now() - w.da) / 1000)}s` : (a.stato || 'libero');
    const eco = w?.ultimo ? ` — ultimo: ${w.ultimo.replace(/\s+/g, ' ').slice(0, 90)}` : '';
    return `${a.name} (${a.role}; ${dove})${eco}`;
  }).join('; ')}.${claude}`;
}
