import { tempoInApprovazione } from '../approvazioni.ts';
import { TurnoAnnullato } from '../annulla.ts';
import { servizio } from '../../cloudBrain.ts';
import { dentro, nomiModelli } from '../centralino.ts';
import { LOCAL_MODEL } from '../../localBrain.ts';

/**
 * Model router: sostituisce cloudBrain / localBrain / openRouterBrain.
 * I provider qui sono CONFIGURAZIONE, non codice: Mastra parla a qualsiasi
 * endpoint OpenAI-compatible passando { id, url, apiKey }.
 *
 * I nomi dei modelli ('auto', 'cloud:x', 'openrouter', 'locale', 'haiku'...)
 * restano quelli che la UI manda già oggi: il frontend non cambia.
 */

/**
 * Deve combaciare con OpenAICompatibleConfig di @mastra/core:
 * `id` è un template literal `provider/modello`, non una stringa qualsiasi.
 */
export type ModelConfig = {
  id: `${string}/${string}`;
  url?: string;
  apiKey?: string;
  headers?: Record<string, string>;
};

export type ResolvedModel = {
  /** Da passare come `model` all'Agent. */
  model: ModelConfig;
  /** Etichetta per recordMetric(), stesso formato di prima: 'auto:cloud', 'openrouter'... */
  routed: string;
  /**
   * I provider free spesso non supportano structured output nativo:
   * in quel caso lo schema va iniettato nel prompt.
   */
  jsonPromptInjection: boolean;
};

const OPENROUTER_URL = process.env.ORB_OPENROUTER_URL || 'https://openrouter.ai/api/v1';
const OLLAMA_URL = process.env.ORB_OLLAMA_URL || 'http://127.0.0.1:11434';

const ANTHROPIC_MODELS: Record<string, string> = {
  haiku: 'claude-haiku-5-5',
  sonnet: 'claude-sonnet-5-5',
  opus: 'claude-opus-5-5',
};

/** I modelli gratuiti: il centralino di Orb (server/centralino.ts), o un FreeLLMAPI a parte. Stesso formato. */
async function freeLlm(model: string): Promise<ResolvedModel> {
  const { url, key } = await servizio();
  return {
    model: { id: `custom/${model}`, url: `${url}/v1`, apiKey: key },
    routed: `cloud:${model}`,
    jsonPromptInjection: true,
  };
}

/** Il router gratuito di OpenRouter: sceglie da solo un modello a costo zero che sta rispondendo. */
export const OPENROUTER_GRATIS = 'openrouter/free';

/** I router ("openrouter/free") tengono il prefisso; gli altri sono "autore/modello". */
function openRouter(scelto: string): ResolvedModel {
  const model = ['auto', 'free'].includes(scelto) ? `openrouter/${scelto}` : scelto;
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) throw new Error('OpenRouter non configurato: imposta OPENROUTER_API_KEY nel file .env.');
  return {
    model: {
      id: `openrouter/${model}`,
      url: OPENROUTER_URL,
      apiKey,
      headers: { 'HTTP-Referer': 'http://localhost:3000', 'X-Title': 'Orb Lab' },
    },
    routed: `openrouter:${model}`,
    jsonPromptInjection: true,
  };
}

/**
 * I gratuiti di OpenRouter in ordine di forza. Gare del 22 dicembre 2026.
 *
 * GLM-5.3 e INTELLECT-4 sono i soli davvero forti, ma quasi sempre pieni (0
 * risposte su 9 tentativi ciascuno). Si provano lo stesso per primi: il rifiuto
 * arriva in mezzo secondo e non consuma le 50 richieste del giorno. Poi quelli
 * che ci sono davvero: Nemotron 3 Ultra (compito perfetto in 15 s, ma a volte
 * irraggiungibile) e Nemotron 3.5 Super (perfetto e con più carattere, 82 s), e in fondo il router, che trova sempre qualcuno.
 */
export const OPENROUTER_PREFERITI = ['z-ai/glm-5.3:free', 'prime-intellect/intellect-4:free', 'nvidia/nemotron-3-ultra-550b-a55b:free', 'nvidia/nemotron-3.5-super-vl:free', 'nvidia/nemotron-3.5-lightning:free', OPENROUTER_GRATIS];

/**
 * L'ordine dei modelli di FreeLLM, invece del suo "auto".
 *
 * Misurato il 22 dicembre 2026 su 45 turni di vita autonoma: "auto" ha mandato
 * quasi tutto a nemotron-3.5-lightning, che ripete, inventa dati e perde il
 * carattere di Orb. Nei pochi turni finiti su Gemini la qualità era un'altra.
 * Ogni Gemini gratuito ha però 20 richieste al giorno: i migliori si tengono per
 * quando scrive l'Architetto; davanti a tutti sta Nemotron 3.5 Super, il migliore nelle prove. "auto" resta in fondo.
 */
// Il primo risponde in circa 3 secondi; gli altri due sono spesso sovraccarichi e stanno in coda.
const GEMINI_FORTI = ['gemini-3-flash-preview', 'gemini-3.6-flash', 'gemini-3.7-flash'];
const GEMINI_LITE = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-flash-lite'];
// Nemotron 3 Ultra passa da Kilo o da NVIDIA (chiave aggiunta il 22 dicembre 2026), senza un tetto
// giornaliero noto: regge lui la vita autonoma, così i Gemini restano per quando scrive l'Architetto.
// Super e' il primo ovunque: compito completo 4 volte su 4 (Ultra salta a volte un pezzo). E' lento, circa 80 s.
const SUPER = 'nvidia/nemotron-3.5-super-vl-120b-a12b';
const ULTRA = 'nvidia/nemotron-3-ultra-550b-a55b';
const LIGHTNING = 'nvidia/nemotron-3.5-lightning-30b-a3b';
// NVIDIA sempre prima (Super è veloce e affidabile), poi qwen, Ultra (lento) e Lightning; gemini solo come ultima spiaggia.
/** Con il centralino si chiede per nome solo ciò che un servizio collegato ha davvero. */
const conosciuti = (l: string[]) => { if (!dentro()) return l; const c = new Set(nomiModelli()); return l.filter((m) => m === 'auto' || c.has(m)); };
export const catenaCloud = (_risveglio: boolean) => conosciuti([SUPER, 'qwen3.8-27b', ULTRA, LIGHTNING, ...GEMINI_FORTI, ...GEMINI_LITE, 'auto']);

/** Per due chiacchiere basta chi risponde subito: misurato, Qwen in un secondo contro i quattordici di Super. */
export const catenaRapida = () => conosciuti(['qwen3.8-27b', LIGHTNING, SUPER, ...GEMINI_LITE, 'auto']);

/** Modelli che hanno appena rifiutato: per un po' si passa oltre senza riprovarli. */
const occupati = new Map<string, number>();
const libero = (m: string) => (occupati.get(m) ?? 0) < Date.now();

/** Il nome che usa il provider: "openrouter/a/b:free" -> "a/b:free", "custom/x" -> "x". */
const nomeDi = (m: ResolvedModel) => m.model.id.replace(/^(openrouter|custom)\//, '');

function openRouterGratis(): ResolvedModel {
  return openRouter(OPENROUTER_PREFERITI.find(libero) ?? OPENROUTER_GRATIS);
}

/**
 * Il prossimo modello da provare quando uno rifiuta, oppure null se insistere
 * non serve. Vale per FreeLLM e OpenRouter; locale e Claude non hanno riserve.
 */
export async function riservaPer(usato: ResolvedModel, error: unknown, risveglio = false): Promise<ResolvedModel | null> {
  const provider = providerDi(usato.model);
  if (provider !== 'cloud' && provider !== 'openrouter') return null;
  const messaggio = error instanceof Error ? error.message : String(error);
  // Su OpenRouter la quota giornaliera vale per tutti i gratuiti insieme.
  if (provider === 'openrouter' && /free-models-per-day|per.?day/i.test(messaggio)) return null;
  const quota = /429|rate.?limit|quota|402|credit|paused/i.test(messaggio);
  const altro = /40[04]|bad.?request|rejected the request|not found|no endpoints|413|too large|50[0234]|provider returned error|unavailable|overloaded|high demand|aborted|superati \d+ secondi/i.test(messaggio);
  if (!quota && !altro) return null;
  const nome = nomeDi(usato);
  // Pieno per tutti ("upstream") passa in fretta; una quota nostra esaurita no.
  occupati.set(nome, Date.now() + (quota && provider === 'cloud' ? 30 : 5) * 60_000);
  const catena = provider === 'openrouter' ? OPENROUTER_PREFERITI : catenaCloud(risveglio);
  const ultimo = catena[catena.length - 1];
  if (nome === ultimo) return null;
  const prossimo = catena.find((m) => m !== nome && libero(m)) ?? ultimo;
  return provider === 'openrouter' ? openRouter(prossimo) : freeLlm(prossimo);
}

/** Ollama espone /v1 OpenAI-compatible: nessuna chiave. */
function ollama(model: string): ResolvedModel {
  return {
    model: { id: `ollama/${model}`, url: `${OLLAMA_URL}/v1`, apiKey: 'ollama' },
    routed: 'locale',
    jsonPromptInjection: true,
  };
}

/**
 * Tiene un modello locale sempre caricato in RAM (keep_alive: -1), così non si
 * scarica tra un turno e l'altro e non paga il "cold start". Fire-and-forget:
 * non blocca il turno. Vale solo per Ollama. Resta fuori dal giro di Mastra:
 * è solo manutenzione del server locale, non una chiamata al modello.
 */
export function pinOllama(model: { id: string; url?: string }): void {
  if (!model.id.startsWith('ollama/')) return;
  const name = model.id.slice('ollama/'.length);
  const base = (model.url || `${OLLAMA_URL}/v1`).replace(/\/v1\/?$/, '');
  fetch(`${base}/api/generate`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model: name, keep_alive: -1, prompt: '', stream: false }) }).catch(() => {});
}

function anthropic(key: string): ResolvedModel {
  const id = ANTHROPIC_MODELS[key] || key;
  if (!process.env.ANTHROPIC_API_KEY) throw new Error(`Modello "${id}" richiede ANTHROPIC_API_KEY nel file .env.`);
  return {
    model: { id: `anthropic/${id}`, apiKey: process.env.ANTHROPIC_API_KEY },
    routed: id,
    // Anthropic supporta structured output nativo: niente iniezione nel prompt.
    jsonPromptInjection: false,
  };
}

/**
 * Registro dei cooldown dei provider.
 *
 * Nasce da un caso reale: un turno a due menti ha girato 719 secondi — dieci
 * minuti di modello locale — per poi fallire sull'esecutore con "le chiavi sono
 * in pausa, la prima torna fra 13 ore". Il lavoro era già stato speso quando si
 * è scoperto che il provider non era disponibile.
 *
 * Quando un provider risponde con un limite di quota, qui si annota fino a
 * quando. Prima di iniziare un percorso lungo si controlla: se è in cooldown si
 * fallisce subito, con il tempo mancante, invece di scoprirlo alla fine.
 */
const cooldowns = new Map<string, number>();

/** Riconosce un errore di quota e ne ricava, dove possibile, l'ora di sblocco. */
export function registraCooldown(provider: string, error: unknown): boolean {
  const messaggio = error instanceof Error ? error.message : String(error);
  if (!/rate.?limit|429|paused by provider|more credits|quota|insufficient/i.test(messaggio)) return false;
  // FreeLLMAPI espone retryAtMs nel corpo; altrimenti si stima dal testo.
  const esplicito = messaggio.match(/"retryAtMs"\s*:\s*(\d+)/);
  const ore = messaggio.match(/about (\d+) hours?/i);
  const minuti = messaggio.match(/about (\d+) minutes?/i);
  const fino = esplicito ? Number(esplicito[1])
    : ore ? Date.now() + Number(ore[1]) * 3_600_000
    : minuti ? Date.now() + Number(minuti[1]) * 60_000
    // Senza credito aspettare un minuto non serve: ci vuole una ricarica.
    : /more credits|insufficient credits|never purchased/i.test(messaggio) ? Date.now() + 6 * 3_600_000
    : Date.now() + 60_000;
  cooldowns.set(provider, fino);
  return true;
}

/** Millisecondi mancanti allo sblocco, 0 se il provider è utilizzabile. */
export function cooldownResiduo(provider: string): number {
  const fino = cooldowns.get(provider);
  if (!fino) return 0;
  if (Date.now() >= fino) { cooldowns.delete(provider); return 0; }
  return fino - Date.now();
}

/** Il provider dietro una configurazione di modello: 'cloud', 'openrouter', 'ollama', 'anthropic'. */
export function providerDi(model: ModelConfig): string {
  if (model.id.startsWith('ollama/')) return 'ollama';
  if (model.id.startsWith('openrouter/')) return 'openrouter';
  if (model.id.startsWith('anthropic/')) return 'anthropic';
  return 'cloud';
}

function durataLeggibile(ms: number): string {
  const minuti = Math.ceil(ms / 60_000);
  if (minuti < 60) return `${minuti} minut${minuti === 1 ? 'o' : 'i'}`;
  const ore = Math.round(minuti / 60);
  return `${ore} or${ore === 1 ? 'a' : 'e'}`;
}

/**
 * Da chiamare PRIMA di un percorso lungo, per ogni modello che vi partecipa.
 * Fallisce subito se uno dei provider è in cooldown noto.
 */
export function verificaDisponibilita(modelli: Array<{ model: ModelConfig; ruolo: string }>): void {
  for (const { model, ruolo } of modelli) {
    const provider = providerDi(model);
    const residuo = cooldownResiduo(provider);
    if (residuo > 0) {
      throw new Error(`${provider} è in pausa per limiti di quota e torna fra ${durataLeggibile(residuo)} (serve per: ${ruolo}). Il turno non è stato avviato: scegli un altro cervello invece di aspettare.`);
    }
  }
}

/**
 * Esegue un passo con un tetto di tempo, e lo ferma davvero.
 *
 * Il passo riceve un AbortSignal da girare a Mastra: scatta sia allo scadere del
 * tetto sia allo stop dell'Architetto. Prima il tetto smetteva solo di
 * aspettare, e il modello continuava a lavorare. Il tempo passato ad aspettare
 * un'approvazione non conta: è colpa dell'umano, non del modello.
 */
export async function conTetto<T>(passo: (signal: AbortSignal) => Promise<T>, limite: number | (() => number), cosa: string, stop?: AbortSignal): Promise<T> {
  const controller = new AbortController();
  const ferma = () => controller.abort();
  if (stop?.aborted) throw new TurnoAnnullato();
  stop?.addEventListener('abort', ferma, { once: true });
  // Il limite può cambiare in corsa: chi sta già lavorando con gli strumenti merita più tempo di chi tace.
  const quanto = typeof limite === 'function' ? limite : () => limite;
  const inizio = Date.now();
  const attesaIniziale = tempoInApprovazione();
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      passo(controller.signal),
      new Promise<never>((_, rifiuta) => {
        timer = setInterval(() => {
          if (stop?.aborted) { rifiuta(new TurnoAnnullato()); return; }
          const ms = quanto();
          if (Date.now() - inizio - (tempoInApprovazione() - attesaIniziale) < ms) return;
          rifiuta(new Error(`${cosa}: superati ${Math.round(ms / 1000)} secondi senza risposta. Il passo è stato interrotto.`));
          controller.abort();
        }, Math.min(250, quanto()));
      }),
    ]);
  } catch (error) {
    if (stop?.aborted) throw new TurnoAnnullato();
    throw error;
  } finally {
    clearInterval(timer);
    stop?.removeEventListener('abort', ferma);
  }
}

/**
 * Tetto di tempo per un singolo passo, diverso per cloud e locale.
 *
 * Un numero solo non funziona, e si vede dalle misure su questa macchina: un
 * modello cloud risponde in meno di un secondo, un 8B locale genera a 4–7
 * token/s perché solo ~2 GB su 5 stanno in VRAM e il resto gira su CPU. Con 420
 * secondi uguali per tutti, il cloud resta appeso troppo a lungo quando si
 * blocca, e il locale viene interrotto mentre sta ancora lavorando.
 */
export const STEP_TIMEOUT_MS = Math.max(30_000, Number(process.env.ORB_STEP_TIMEOUT_MS) || 180_000);
export const STEP_TIMEOUT_LOCALE_MS = Math.max(60_000, Number(process.env.ORB_STEP_TIMEOUT_LOCAL_MS) || 900_000);

/**
 * Aggiunge all'errore il rimedio, quando c'è.
 *
 * Caso reale: chiedendo `gemini-3.8-flash` a FreeLLM si ottengono 38 s, poi 26,
 * poi un timeout a 60 e il cooldown — mentre `auto` risponde in 1-2 secondi
 * instradando su un modello libero. Un messaggio che dice solo "superati 180
 * secondi" lascia pensare che sia rotto tutto FreeLLM, e invece è rotto un
 * modello solo. Il rimedio va detto dove si vede l'errore.
 */
export function conRimedio(error: unknown, model: ModelConfig): Error {
  const messaggio = error instanceof Error ? error.message : String(error);
  const id = model.id;
  const eCloudSpecifico = id.startsWith('custom/') && !id.endsWith('/auto');
  const eQuotaOLento = /rate.?limit|429|paused|quota|superati \d+ secondi|timeout/i.test(messaggio);
  if (eCloudSpecifico && eQuotaOLento) {
    const nome = id.slice('custom/'.length);
    return new Error(`${messaggio}\n\nRimedio: il modello "${nome}" è in difficoltà, non tutti i modelli gratuiti. Nel pannello Cervello scegli "auto": instrada da solo su un modello libero.`);
  }
  return error instanceof Error ? error : new Error(messaggio);
}

/** Il tetto giusto per un dato modello: generoso col locale, severo col cloud. */
export function tettoPer(model: ModelConfig): number {
  return providerDi(model) === 'ollama' ? STEP_TIMEOUT_LOCALE_MS : STEP_TIMEOUT_MS;
}

/** Probe di Ollama, fatto una volta sola per processo. */
let ollamaUp: boolean | null = null;
async function ollamaAvailable(): Promise<boolean> {
  if (ollamaUp !== null) return ollamaUp;
  try {
    const response = await fetch(`${OLLAMA_URL}/api/tags`, { signal: AbortSignal.timeout(1500) });
    ollamaUp = response.ok;
  } catch { ollamaUp = false; }
  return ollamaUp;
}

/**
 * Modello per il secondo passo, quello che traduce in JSON la risposta dell'agente.
 *
 * Di norma è lo stesso modello del turno. Mandarlo sempre al locale costava
 * decine di secondi a ogni turno cloud. Se un account senza credito rifiuta
 * questo passo (402 su OpenRouter), ORB_STRUCTURING_MODEL lo sposta su Ollama.
 */
export async function structuringModel(main: ModelConfig): Promise<ModelConfig> {
  if (main.id.startsWith('ollama/')) return main;
  const local = process.env.ORB_STRUCTURING_MODEL;
  if (!local) return main;
  return (await ollamaAvailable()) ? ollama(local).model : main;
}

/**
 * Traduce il nome di modello che arriva dalla UI in una configurazione Mastra.
 * `auto` sceglie in base al compito, come faceva il dispatch in orbServer.
 */
const cloudMigliore = (messaggio: string, rapido = false) => freeLlm((rapido ? catenaRapida() : catenaCloud(messaggio.startsWith('[TICK]'))).find(libero) ?? 'auto');

export async function resolveModel(
  model: string | undefined,
  opts: { lastMessage?: string; cloudModel?: string; openRouterModel?: string; pythonAllowed?: boolean; localReady?: boolean; rapido?: boolean } = {},
): Promise<ResolvedModel> {
  const name = model || 'auto';
  const last = opts.lastMessage ?? '';

  if (name === 'auto') {
    if (/verifica|controlla|test|python|file|saldo/i.test(last) && opts.pythonAllowed && opts.localReady) {
      return { ...ollama(LOCAL_MODEL), routed: 'auto:locale' };
    }
    return cloudMigliore(last, opts.rapido);
  }

  if (name === 'locale') return ollama(LOCAL_MODEL);
  if (name === 'openrouter') return !opts.openRouterModel || opts.openRouterModel === OPENROUTER_GRATIS ? openRouterGratis() : openRouter(opts.openRouterModel);
  if (name === 'cloud' || name.startsWith('cloud:')) {
    const picked = opts.cloudModel && opts.cloudModel !== 'auto' ? opts.cloudModel : (name === 'cloud' ? 'auto' : name.slice(6));
    // Il cervello scelto ha appena rifiutato o non rispondeva: per qualche minuto lavora un altro, invece di sbatterci ogni volta.
    return picked === 'auto' || !libero(picked) ? cloudMigliore(last, opts.rapido) : await freeLlm(picked);
  }
  return anthropic(name);
}
