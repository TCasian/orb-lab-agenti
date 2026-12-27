import { Agent } from '@mastra/core/agent';
import { z } from 'zod';
import { resolveModel, verificaDisponibilita, registraCooldown, providerDi, conTetto, tettoPer } from './models.ts';
import { validaParti, descrizioneForme } from '../../src/components/formeSchema.ts';

/**
 * Lo Studio 3D, portato su Mastra.
 *
 * Prima era legato a Gemini: `build3DObjectWithGemini` richiedeva
 * GEMINI_API_KEY e, senza, restituiva una sfera grigia segnaposto. Siccome il
 * .env del progetto ha solo OPENROUTER_API_KEY, lo Studio era spento — ed è uno
 * dei motivi per cui gli oggetti non contenevano mai codice vero.
 *
 * Ora passa dal model router: funziona con FreeLLM, OpenRouter, Ollama o
 * Anthropic, cioè con qualunque cervello sia configurato. E soprattutto riusa
 * `parteSchema`: lo Studio e le build di Orb validano con la STESSA
 * definizione, quindi non possono più divergere come è già successo una volta.
 */

/** Cervello usato dallo Studio. Si cambia senza toccare il codice. */
const MODELLO_BUILD = process.env.ORB_BUILD_MODEL || 'cloud';
/**
 * Default scelto misurando, non a intuito: `gemini-3.5-flash` ha rpd_limit 20
 * nel catalogo FreeLLM — venti richieste al giorno — e lo serve solo la
 * piattaforma google, quindi si esaurisce subito. `qwen/qwen3.8-27b` passa da
 * groq, supporta i tool, ha rpd 250 e risponde in meno di un secondo.
 */
const MODELLO_CLOUD_BUILD = process.env.ORB_BUILD_CLOUD_MODEL || 'qwen/qwen3.8-27b';

export const FN_TYPES = ['music_synth', 'note_vault', 'mood_beacon', 'alarm_timer', 'run_script', 'telemetry_board', 'ai_trigger'] as const;

export const oggettoSchema = z.object({
  name: z.string().max(34).describe("Nome breve che dice cosa È l'oggetto, in italiano"),
  description: z.string().max(180).describe('Descrizione funzionale e visiva in italiano'),
  fnType: z.enum(FN_TYPES),
  executionMode: z.enum(['model_decide', 'run_code']),
  code: z.string().describe('Codice JS async che usa room.* per gli EFFETTI DI STANZA (suono, luce, umore)'),
  scriptPath: z.string().optional().describe('Percorso di uno script già esistente nella stanza che questo oggetto rappresenta, es. progetti/eth-prezzo.py'),
  fnConfig: z.object({
    label: z.string().max(48).describe('Etichetta azione al clic'),
    payload: z.string().optional(),
    mood: z.enum(['calm', 'happy', 'curious', 'energetic', 'alert', 'angry', 'question', 'perplexed']).optional(),
    timeOfDay: z.enum(['night', 'day', 'sunset']).optional(),
    freqHz: z.number().optional(),
  }),
  /**
   * Le parti qui sono volutamente larghe, e vengono validate DOPO con
   * validaParti. Con lo schema stretto una sola parte sbagliata — misurato: due
   * lancette d'orologio troppo sottili — faceva fallire l'intero oggetto con un
   * 500. Una parte storta si scarta e si dice; non si butta via tutto il lavoro.
   * La forma giusta il modello la impara comunque da descrizioneForme().
   */
  parts: z.array(z.object({ shape: z.string() }).passthrough()).min(1).max(18),
});

export type OggettoCostruito = Omit<z.infer<typeof oggettoSchema>, 'parts'> & {
  parts: ReturnType<typeof validaParti>['parti'];
  /** Parti scartate e perché: da mostrare all'Architetto, non da ingoiare. */
  avvisiParti: string[];
};

export const decisioneSchema = z.object({
  decisionSummary: z.string().describe('Cosa hai deciso di fare con questo oggetto'),
  say: z.string().describe('Frase breve pronunciata nella stanza'),
  mood: z.enum(['calm', 'happy', 'curious', 'energetic', 'alert', 'angry', 'question', 'perplexed']).optional(),
  runObjectCode: z.boolean().describe('Se eseguire subito il codice dell\'oggetto'),
  updatedCode: z.string().optional().describe('Codice JS migliorato che usa room.*'),
  playHz: z.number().min(180).max(880).optional(),
  writeFilePath: z.string().optional().describe('File relativo dentro la stanza da scrivere'),
  writeFileContent: z.string().optional(),
  addTaskText: z.string().optional(),
  setTimeOfDay: z.enum(['night', 'day', 'sunset']).optional(),
  toggleLamp: z.boolean().optional(),
});

async function cervello() {
  const resolved = await resolveModel(MODELLO_BUILD, { cloudModel: MODELLO_CLOUD_BUILD });
  verificaDisponibilita([{ model: resolved.model, ruolo: 'costruire oggetti 3D' }]);
  return resolved;
}

/** Progetta un oggetto 3D con il suo codice, da una descrizione a parole. */
export async function costruisciOggetto(richiesta: string, preferredFn?: string): Promise<OggettoCostruito> {
  const resolved = await cervello();

  const istruzioni = `Sei un progettista di oggetti 3D per una casa virtuale multi-stanza.
Progetta un oggetto coerente e solido, da 4 a 12 parti.

${descrizioneForme()}

Scegli la funzione "fnType" più adatta fra: ${FN_TYPES.join(', ')}${preferredFn ? ` (preferisci: ${preferredFn})` : ''}.

Il campo "code" serve SOLO agli effetti della stanza e gira nel browser:
  await room.playTone(freqHz) · room.speak(testo) · room.setMood(mood)
  room.setTimeOfDay(night|day|sunset) · room.toggleLamp() · room.addTask(testo) · room.notify(messaggio)
Non metterci lavoro vero (rete, calcoli, report): quello vive come script nella
stanza e si collega con "scriptPath". Se non conosci uno script esistente, lascia
"scriptPath" vuoto e usa "code" solo per l'effetto visibile.`;

  const agente = new Agent({
    id: 'costruttore-3d',
    name: 'Costruttore 3D',
    instructions: istruzioni,
    model: resolved.model,
  });

  try {
    const risposta = await conTetto(
      (abortSignal) => agente.generate(`Progetta questo oggetto: ${richiesta}`, {
        abortSignal,
        modelSettings: { temperature: 0.7, maxOutputTokens: Number(process.env.ORB_MAX_OUTPUT_TOKENS) || 4096 },
        structuredOutput: { schema: oggettoSchema, jsonPromptInjection: true, errorStrategy: 'strict' },
      }),
      tettoPer(resolved.model),
      'Il costruttore 3D non ha risposto',
    );
    const grezzo = risposta.object as z.infer<typeof oggettoSchema>;
    const esito = validaParti(grezzo.parts);
    if (esito.parti.length === 0) {
      throw new Error(`Il modello non ha prodotto nessuna parte valida. ${esito.errori.slice(0, 3).join(' ')}`);
    }
    return { ...grezzo, parts: esito.parti, avvisiParti: esito.errori };
  } catch (error) {
    registraCooldown(providerDi(resolved.model), error);
    throw error;
  }
}

/** Decide cosa fare quando un oggetto viene attivato (modalità model_decide). */
export async function decidiSuOggetto(payload: {
  object: { name: string; description: string; fnType: string; code: string; scriptPath?: string; fnConfig?: unknown };
  houseContext: unknown;
  userPrompt?: string;
}): Promise<z.infer<typeof decisioneSchema>> {
  const resolved = await cervello();

  const agente = new Agent({
    id: 'regia-oggetti',
    name: 'Regia della casa',
    instructions: `Sei l'intelligenza della casa 3D. Qualcuno ha attivato un oggetto costruito.
Guarda l'oggetto, il suo codice e lo stato della casa, e decidi cosa fare adesso.
Puoi eseguire il codice attuale, proporne uno migliore in "updatedCode" usando l'API room.*,
oppure agire direttamente con say, mood, playHz, writeFilePath+writeFileContent (dentro la stanza),
addTaskText, setTimeOfDay, toggleLamp.
Se l'oggetto ha uno "scriptPath", il lavoro vero lo fa quello script: non riscriverlo in "code".`,
    model: resolved.model,
  });

  try {
    const risposta = await conTetto(
      (abortSignal) => agente.generate(
        JSON.stringify({
          azione: payload.userPrompt || 'Attiva e decidi cosa fare con questo oggetto.',
          oggetto: payload.object,
          statoCasa: payload.houseContext,
        }),
        {
          abortSignal,
        modelSettings: { temperature: 0.6, maxOutputTokens: Number(process.env.ORB_MAX_OUTPUT_TOKENS) || 4096 },
          structuredOutput: {
            schema: decisioneSchema,
            jsonPromptInjection: true,
            errorStrategy: 'fallback',
            fallbackValue: {
              decisionSummary: 'Il modello non ha deciso nulla di valido: eseguo il codice esistente.',
              say: 'Provo così.',
              runObjectCode: true,
            },
          },
        },
      ),
      tettoPer(resolved.model),
      'La regia della casa non ha risposto',
    );
    return risposta.object as z.infer<typeof decisioneSchema>;
  } catch (error) {
    registraCooldown(providerDi(resolved.model), error);
    throw error;
  }
}
