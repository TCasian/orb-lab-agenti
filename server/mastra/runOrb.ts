import { Agent } from '@mastra/core/agent';
import { createOrbAgent } from './orbAgent.ts';
import { leggiRisposta } from './leggiRisposta.ts';
import {
  resolveModel, structuringModel, pinOllama,
  verificaDisponibilita, registraCooldown, providerDi, conTetto, tettoPer, conRimedio, riservaPer, type ResolvedModel,
} from './models.ts';
import { orbFallback } from './orbSchema.ts';
import type { CapabilitySet } from '../permissions.ts';
import type { ToolEvent } from './tools.ts';
import { chiedeAzione, deveAgire, promette } from '../risveglio.ts';
import { contaTurno, contestoLavoro, passoAttuale, strumentiPer } from '../lavoro.ts';
import type { Fatte } from './ripetizioni.ts';
import { TurnoAnnullato } from '../annulla.ts';

/** Coincide con ToolEvent: lo tengo esportato perché orbServer lo importa. */
export type WebUse = ToolEvent;

/**
 * Tetto ai token in uscita. I brain storici mettevano `max_tokens: 4096`:
 * senza, Mastra ne chiede 65536 e OpenRouter rifiuta la richiesta con un 402
 * ("requires more credits, or fewer max_tokens") su un account senza credito.
 */
const MAX_OUTPUT_TOKENS = Number(process.env.ORB_MAX_OUTPUT_TOKENS) || 4096;

/** Quanti giri di strumenti puo' fare Orb in un turno. */
const MAX_PASSI = Number(process.env.ORB_MAX_PASSI) || 12;

/** Rete caduta o servizio occupato per un attimo. Le quote giornaliere no: riprovare dopo un minuto non serve. */
const PASSEGGERO = /^(?!.*per.?day).*(ETIMEDOUT|ECONNRESET|ECONNREFUSED|429|503|fetch failed|cannot connect|network)/is;
/** Con questa parola chiede di riavere gli strumenti. */
const SERVONO = 'SERVONO_STRUMENTI';
/** I modelli piccoli la traducono: "Servono strumenti." arrivava in chat come risposta. */
const CHIEDE_STRUMENTI = /serv(ono|irebbero)[_ ](gli )?strumenti|(non ho|mi mancano|senza) (gli )?strumenti/i;
const NON_CONTROLLATO = 'Non sono riuscita a controllare: chiedimelo di nuovo.';
const CHIACCHIERA = `[Adesso è una chiacchiera] Non hai strumenti in questo turno. Rispondi con quello che sai e che è scritto qui sopra. Se per rispondere bene devi leggere, cercare, controllare un dato o fare qualcosa, NON inventare e non promettere: metti in "say" solo la parola ${SERVONO}.`;

/** Il fornitore è caduto: il modello non c'entra e gli strumenti già usati sono finiti. Un nostro tetto di tempo invece può aver tagliato uno strumento a metà. */
const CADUTO = /^(?!.*superati \d+ secondi).*(\b50[0234]\b|\b429\b|\b400\b|\b413\b|bad.?request|rejected the request|too large|upstream|unavailable|overloaded|fetch failed|ECONN|ETIMEDOUT)/is;
const ATTESA_RIPROVA_MS = Number(process.env.ORB_ATTESA_RIPROVA_MS) || 60_000;
const pausa = (ms: number, stop?: AbortSignal) => new Promise<void>((ok, ko) => {
  if (stop?.aborted) { ko(new TurnoAnnullato()); return; }
  const ferma = () => { clearTimeout(t); ko(new TurnoAnnullato()); };
  const t = setTimeout(() => { stop?.removeEventListener('abort', ferma); ok(); }, ms);
  stop?.addEventListener('abort', ferma, { once: true });
});

export type OrbRunResult = {
  /** JSON serializzato, come se lo aspetta extractJson() in orbServer. */
  text: string;
  web: WebUse[];
  /** Etichetta del modello effettivamente usato, per recordMetric(). */
  routed: string;
};


/** Normalizza un percorso per confrontare tool eseguiti e azioni dichiarate. */
const norm = (value: unknown) => String(value ?? '').replace(/\\/g, '/').replace(/^\.?\/+/, '').toLowerCase();

/**
 * Istruzioni compatte al posto del dump dello schema, per il passo di formattazione.
 *
 * Lo schema generato descrive `actions` come "write | append | write_file | ...",
 * cioè invita a DICHIARARE le scritture che i tool hanno già eseguito. Dirlo a
 * parole riduce i doppioni alla fonte, invece di doverli togliere dopo, e taglia
 * qualche migliaio di token per turno.
 *
 * La validazione resta sullo schema Zod: queste istruzioni guidano, non sostituiscono.
 */
const SCHEMA_INSTRUCTIONS = `Rispondi con un solo oggetto JSON con questi campi:
- "say" (stringa, obbligatorio): quello che dici all'Architetto. Se ha chiesto un'informazione, contiene la risposta intera.
- "thought" (stringa): pensiero interno sintetico.
- "mood": uno fra calm, happy, curious, energetic, alert, angry, question, perplexed.
- "mouth": uno fra none, smile, talk, happy.
- "handPose": uno fra auto, open, grip, point, fist.
- "actions" (array, obbligatorio): SOLO per build, remove, move, request, pay, task, lamp, sleep.
  Le operazioni sui file e il codice Python li hai GIÀ eseguiti con gli strumenti:
  non ripeterli qui. Se non ci sono azioni di quei tipi, scrivi [].
- "wake_in_sec" (numero): secondi prima del prossimo risveglio.
- "wake_reason" (stringa): perché ti risvegli.
Niente testo fuori dal JSON.`;

/**
 * Toglie dalle `actions` le operazioni che i tool hanno GIÀ eseguito.
 *
 * Serve perché il modello, dopo aver chiamato Write, tende a riportare la
 * stessa scrittura anche nel JSON finale. saveCreation() in orbServer la
 * rifarebbe: stesso contenuto, ma una versione doppia in libreria/versioni-file
 * e uno step fantasma nel diario. I provider che NON chiamano i tool continuano
 * a passare da `actions` come prima: lì non c'è niente da togliere.
 */
export function dropAlreadyDone(actions: any[], events: ToolEvent[]): any[] {
  const done = new Set<string>();
  for (const event of events) {
    if (event.tool === 'Write') { done.add(`write:${norm(event.path)}`); done.add(`append:${norm(event.path)}`); }
    if (event.tool === 'Read') done.add(`read:${norm(event.path)}`);
  }
  if (!done.size) return actions;
  const alias: Record<string, string> = {
    write: 'write', write_file: 'write', vault_write: 'write', edit: 'write',
    append: 'append', read: 'read',
  };
  return actions.filter((action) => {
    const kind = alias[String(action?.type ?? '').toLowerCase()];
    return !(kind && done.has(`${kind}:${norm(action?.name ?? action?.file_path ?? action?.path)}`));
  });
}

export async function runOrb(opts: {
  /** Solo il messaggio del turno: è l'unica parte che entra nella cronologia. */
  prompt: string;
  /**
   * Stato della stanza, memoria e promemoria: valgono per questo turno e basta.
   * Prima stavano nel prompt e finivano in cronologia a ogni turno: il modello
   * riceveva in media 206.000 caratteri di copie vecchie dello stesso stato.
   */
  contesto?: string;
  signal?: AbortSignal;
  system: string;
  model?: string;
  cloudModel?: string;
  openRouterModel?: string;
  capabilities?: CapabilitySet;
  /** Per gli agenti di Orb: nome, stanza e unica cartella in cui scrivere. */
  chi?: string;
  stanzaId?: string;
  scriviSolo?: string;
  lastMessage?: string;
  senzaMondo?: boolean;
  localReady?: boolean;
  /**
   * Risvegli di fila senza fare nulla. Dopo il primo si parte per forza da uno strumento;
   * dal secondo si continua finche' non ha scritto, eseguito o cercato qualcosa (6 mosse al massimo).
   * Con le sole parole annunciava "leggo i file" e chiudeva il turno.
   */
  turniVuoti?: number;
  /** Riceve ogni strumento usato mentre succede: serve a chi deve raccontare un turno interrotto. */
  traccia?: ToolEvent[];
  /** Identifica il filo di conversazione nella memoria. */
  thread?: string;
}): Promise<OrbRunResult> {
  const chi = opts.chi ?? 'Orb';
  // Quando parla l'Architetto vede tutti gli strumenti: può chiederle qualunque cosa, anche fuori dal piano.
  const daSola = Boolean(opts.chi) || String(opts.lastMessage ?? '').startsWith('[TICK]');
  // Un incarico dell'Architetto comincia da uno strumento, non da una promessa.
  const detta = String(opts.lastMessage ?? '');
  // Con un piano aperto anche "ok, vai" è un incarico.
  let incarico = !daSola && (chiedeAzione(detta) || (Boolean(passoAttuale(chi)) && /^\W*(ok|okay|s[iì]|va bene|vai|dai|perfetto|certo)\b/i.test(detta)));
  // Due chiacchiere: niente strumenti e il modello più rapido. Se poi scopre che le servono, il turno riparte con tutto.
  let soloParole = !daSola && !incarico && !passoAttuale(chi) && opts.model === 'cloud' && (!opts.cloudModel || opts.cloudModel === 'auto');
  const resolved = await resolveModel(opts.model, {
    rapido: soloParole,
    lastMessage: opts.lastMessage,
    cloudModel: opts.cloudModel,
    openRouterModel: opts.openRouterModel,
    pythonAllowed: opts.capabilities?.python !== false,
    localReady: opts.localReady,
  });

  // Se il provider è in pausa per quota, meglio saperlo ora che dopo minuti di attesa.
  verificaDisponibilita([{ model: resolved.model, ruolo: 'rispondere' }]);

  const sink: ToolEvent[] = opts.traccia ?? [];
  // Uno strumento con effetti è partito: da qui in poi il turno non si può più ripetere.
  let agito = false;
  const fatte: Fatte = new Map();
  if (daSola) contaTurno(chi);
  // Il lavoro va in fondo: è l'ultima cosa che un modello debole legge, quindi quella che segue.
  const sistema = () => [opts.system, opts.contesto, contestoLavoro(chi), soloParole && CHIACCHIERA].filter(Boolean).join('\n\n');

  /**
   * Una sola chiamata: il modello usa gli strumenti e poi scrive il JSON che il
   * prompt già gli chiede. Niente schema imposto qui: misurato, con lo schema
   * nella stessa chiamata il modello salta gli strumenti e finge di averli usati.
   */
  const risveglio = String(opts.lastMessage ?? '').startsWith('[TICK]');
  // Chi ha delle riserve ha poco tempo per dare un segno di vita; da quando usa gli strumenti, il tempo pieno.
  // Su OpenRouter, e i Nemotron ovunque, i gratuiti buoni ragionano prima di agire: 30 secondi li tagliavano sempre.
  const primoSegno = (con: ResolvedModel) => (/super-vl/.test(con.model.id) ? 150_000 : /^openrouter\/|nemotron/.test(con.model.id) ? 75_000 : 30_000);
  const haRiserve = (con: ResolvedModel) => /^(custom|openrouter)\//.test(con.model.id) && !/\/(auto|free)$/.test(con.model.id);
  const tetto = (con: ResolvedModel) => () => (haRiserve(con) && !sink.length ? primoSegno(con) : Math.max(tettoPer(con.model), /nemotron/.test(con.model.id) ? 300_000 : 0));
  const pensa = (con: ResolvedModel, testoUtente = opts.prompt) => {
    // ── Velocità del solo modello LOCALE (Ollama), sempre dentro Mastra ──
    const locale = providerDi(con.model) === 'ollama';
    // Tienilo caricato: niente scaricamenti/ricaricamenti tra un turno e l'altro.
    if (locale) pinOllama(con.model);
    // qwen3 (anche l'abliterated) spreca token in <think>…</think> che poi buttiamo via: /no_think lo spegne.
    const promptModello = locale ? `${testoUtente}

/no_think` : testoUtente;
    return conTetto((abortSignal) => createOrbAgent({ system: sistema(), soloParole, senzaMondo: opts.senzaMondo, richiesta: daSola ? undefined : detta, chi: opts.chi, stanzaId: opts.stanzaId, scriviSolo: opts.scriviSolo, signal: opts.signal, suAzione: () => { agito = true; }, fatte, senzaRiprove: haRiserve(con), resolved: con, capabilities: opts.capabilities, sink }).generate(promptModello, {
    abortSignal,
    // Mastra si ferma da solo a 5: bastavano tre letture e il turno finiva prima di scrivere o costruire.
    maxSteps: incarico ? Math.max(MAX_PASSI, 20) : MAX_PASSI,
    prepareStep: ({ stepNumber, tools }: { stepNumber: number; tools?: Record<string, unknown> }) => {
      const scelti = daSola && tools ? strumentiPer(chi, Object.keys(tools)) : null;
      return { ...(scelti ? { activeTools: scelti } : {}), ...(deveAgire(stepNumber, opts.turniVuoti ?? 0, sink) || (incarico && stepNumber === 0) ? { toolChoice: 'required' as const } : {}) };
    },
    // Il locale ha poco contesto e paga caro leggerlo: storia ancora più corta per lui.
    memory: { resource: 'architetto', thread: opts.thread ?? 'stanza', options: { lastMessages: locale ? 2 : 8 } },
    // I Nemotron contano anche il ragionamento: con 4096 a volte finivano lo spazio prima di rispondere.
    // Locale: niente ritentativi (l'abliterated sbaglia spesso il JSON e li fa scattare, triplicando i tempi).
    modelSettings: { temperature: 0.7, maxOutputTokens: /nemotron/.test(con.model.id) ? Math.max(MAX_OUTPUT_TOKENS, 8192) : MAX_OUTPUT_TOKENS, maxRetries: locale ? 0 : (haRiserve(con) ? 0 : 2) },
  }), tetto(con), 'Il modello non ha risposto', opts.signal);
  };

  let usato = resolved;
  let response: Awaited<ReturnType<typeof pensa>>;
  let riprovato = false;
  let testoTurno = opts.prompt;
  const elencoFatto = () => sink.map((e) => `- ${e.tool} ${e.path ?? e.input.split('\n').filter(Boolean).slice(0, 2).join(' => ').slice(0, 200)}`).join('\n');
  for (let tentativo = 0; ; tentativo++) {
    try { response = await pensa(usato, testoTurno); break; } catch (error) {
      // Un modello gratuito occupato non deve far fallire il turno: c'è una fila di riserve.
      // Mai se degli strumenti sono già partiti: rifarebbe il lavoro due volte.
      const intatto = !sink.length && !agito && !opts.signal?.aborted;
      // Caduto dopo aver già fatto qualcosa: non si ricomincia e non si butta via. Una riserva prosegue da lì.
      if (!intatto && sink.length && !opts.signal?.aborted && CADUTO.test(String(error instanceof Error ? error.message : error))) {
        const altro = tentativo < 4 ? await riservaPer(usato, error, risveglio) : null;
        // Nessuna riserva: si racconta almeno ciò che è stato fatto; se c'è un piano, riprende al risveglio.
        if (!altro) { response = { text: '' } as Awaited<ReturnType<typeof pensa>>; break; }
        usato = altro;
        testoTurno = `${opts.prompt}\n\n[Questo turno era già cominciato. Hai GIÀ fatto, non rifarlo:\n${elencoFatto()}\nContinua da qui e finisci.]`;
        continue;
      }
      if (!intatto && /superati \d+ secondi/i.test(String(error instanceof Error ? error.message : error))) await riservaPer(usato, error, risveglio); /* segna che è fermo: il prossimo passo parte da un altro */
      const ripiego = !intatto || opts.signal?.aborted || tentativo >= 8 ? null : await riservaPer(usato, error, risveglio);
      // Nessuna riserva e guasto passeggero: una sola nuova chiamata al modello, dopo una pausa.
      if (!ripiego && intatto && !riprovato && PASSEGGERO.test(String(error instanceof Error ? error.message : error))) {
        riprovato = true;
        await pausa(ATTESA_RIPROVA_MS, opts.signal);
        continue;
      }
      if (!ripiego) { registraCooldown(providerDi(usato.model), error); throw conRimedio(error, usato.model); }
      usato = ripiego;
    }
  }

  if (soloParole && (CHIEDE_STRUMENTI.test(String(response.text ?? '')) || promette(String(leggiRisposta(String(response.text ?? ''))?.say ?? '')))) {
    soloParole = false;
    // Da qui è un incarico come gli altri: comincia da uno strumento.
    incarico = true;
    const conStrumenti = `${opts.prompt}\n\n[Adesso gli strumenti ci sono: usali e rispondi davvero. Non scrivere ${SERVONO}.]`;
    usato = await resolveModel(opts.model, { lastMessage: opts.lastMessage, cloudModel: opts.cloudModel });
    for (let i = 0; ; i++) {
      try { response = await pensa(usato, conStrumenti); break; } catch (error) {
        const altro = i < 5 && !sink.length && !agito && !opts.signal?.aborted ? await riservaPer(usato, error) : null;
        if (!altro) throw conRimedio(error, usato.model);
        usato = altro;
      }
    }
  }

  // I modelli deboli promettono e si fermano: o senza aver toccato niente (alcuni provider ignorano toolChoice),
  // o a metà. Finché la risposta è una promessa si rimanda avanti, al massimo due volte.
  for (let giro = 0; incarico && giro < 2 && !opts.signal?.aborted; giro++) {
    const detto = String(leggiRisposta(String(response.text ?? ''))?.say ?? response.text ?? '');
    const niente = !sink.length && !agito;
    if (!niente && !promette(detto)) break;
    const fatto = elencoFatto();
    const seguito = `${niente ? 'Hai risposto senza usare nessuno strumento: NON hai ancora fatto niente.' : `Ti sei fermata a metà. Hai già fatto, non rifarlo:\n${fatto}\nMa hai scritto «${detto.slice(0, 300)}» e quello che annunci non è ancora successo.`}
Finisci ADESSO, con gli strumenti se servono. Poi rispondi con il risultato completo dentro "say": quello che ti è stato chiesto, non un annuncio.
La richiesta era: ${String(opts.lastMessage).slice(0, 2000)}`;
    const prima = response;
    // Se questo giro cade, quello che è già stato fatto e detto resta valido.
    response = await pensa(usato, seguito).catch((error) => { if (opts.signal?.aborted) throw error; return prima; });
    if (response === prima) break;
  }

  const testo = String(response.text ?? '').replaceAll(SERVONO, NON_CONTROLLATO).trim();
  let letta = leggiRisposta(testo);
  // Nei risvegli nessuno le ha chiesto niente: se non ha nulla da dire tace, invece di scusarsi in chat per una domanda che non c'è.
  if (risveglio && letta && String(letta.say ?? '').includes(NON_CONTROLLATO)) letta = { ...letta, say: String(letta.say).replaceAll(NON_CONTROLLATO, '').trim() };
  // A volte il modello usa gli strumenti e poi tace: gli si chiede solo di raccontarlo.
  const daRaccontare = testo || (sink.length ? `Orb ha appena fatto questo con i suoi strumenti, senza commentarlo:\n${sink.map((e) => `- ${e.tool} ${e.path ?? ''}: ${e.input.slice(0, 300)}`).join('\n')}\nScrivi tu la sua frase, in prima persona e in italiano, solo sui fatti qui sopra.` : '');
  if (!letta && daRaccontare) {
    // Seconda chiamata solo quando serve, e piccola: riceve il testo, non tutto il contesto.
    const formattatore = new Agent({
      id: 'orb-formato', name: 'Formato',
      instructions: `Converti il testo di Orb in JSON senza cambiarne il senso e senza aggiungere azioni che non contiene.\n${SCHEMA_INSTRUCTIONS}`,
      model: await structuringModel(usato.model),
    });
    letta = await conTetto((abortSignal) => formattatore.generate(daRaccontare.slice(0, 12_000), {
      abortSignal, modelSettings: { temperature: 0.1, maxOutputTokens: MAX_OUTPUT_TOKENS },
    }), tettoPer(usato.model), 'La formattazione non ha risposto', opts.signal)
      .then((r) => leggiRisposta(String(r.text ?? '')))
      .catch((error) => { if (opts.signal?.aborted) throw error; return null; });
    // Se anche questa fallisce, le parole di Orb restano comunque le sue parole.
    if (!letta && testo && !testo.includes('{')) letta = { say: testo.slice(0, 1200), actions: [] };
  }

  const reply: any = letta ?? (sink.length
    ? { say: `Ho usato ${sink.length} strument${sink.length === 1 ? 'o' : 'i'} (${[...new Set(sink.map((e) => e.path ?? e.tool))].slice(0, 4).join(', ')}), ma non sono riuscita a formulare la risposta.`, actions: [], wake_in_sec: 90, wake_reason: 'risposta non formulata' }
    : { ...orbFallback });
  if (Array.isArray(reply.actions)) reply.actions = dropAlreadyDone(reply.actions, sink);

  return { text: JSON.stringify(reply), web: sink, routed: usato.routed };
}
