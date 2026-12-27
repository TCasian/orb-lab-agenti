import { z } from 'zod';
import type { BuiltObjectPart } from './worldTypes';

/**
 * Il contratto delle forme 3D: una sola definizione, usata sia per spiegare il
 * formato al modello sia per validarlo.
 *
 * Prima erano due cose separate e divergenti. `prompt-orb.md` insegnava
 * `{ "kind": "cylinder", "scale": [1, 0.2, 1] }`, mentre sanitizeBuiltParts
 * leggeva `shape` e dimensioni esplicite. Nessuna parte corrispondeva, quindi
 * ognuna finiva nel ramo finale e diventava lo stesso cilindro di default:
 * ogni oggetto costruito da Orb era un cilindro, sempre.
 *
 * Qui il testo del prompt è GENERATO dallo schema (vedi descrizioneForme), così
 * le due cose non possono più divergere: cambi lo schema, cambia il prompt.
 */

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'colore esadecimale tipo #c9963e');

/**
 * I modelli scrivono spesso `"emissive": "true"` o `"h": "12"`: il tipo è
 * sbagliato ma l'intenzione è inequivocabile. Rifiutare la parte per questo è
 * pedanteria che costa un oggetto intero.
 *
 * Attenzione: `z.coerce.boolean()` NON va bene, perché la stringa "false" è
 * truthy e diventerebbe `true` — cioè l'opposto di quello che il modello ha
 * scritto. Qui si convertono solo le forme riconoscibili, e il resto si rifiuta.
 */
const booleanoTollerante = z.preprocess((v) => {
  if (typeof v === 'string') {
    const t = v.trim().toLowerCase();
    if (['true', 'sì', 'si', 'yes', '1'].includes(t)) return true;
    if (['false', 'no', '0', ''].includes(t)) return false;
  }
  if (typeof v === 'number') return v !== 0;
  return v;
}, z.boolean());

const numeroTollerante = (schema: z.ZodNumber) => z.preprocess((v) => {
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v.replace(',', '.'));
    if (Number.isFinite(n)) return n;
  }
  return v;
}, schema);

const base = {
  id: z.string().optional(),
  label: z.string().max(28).optional(),
  color: hex,
  emissive: booleanoTollerante.optional(),
  roughness: numeroTollerante(z.number().min(0.05).max(1)).optional(),
  metalness: numeroTollerante(z.number().min(0).max(1)).optional(),
};

/**
 * Limiti del volume locale dell'oggetto, gli stessi che usa il renderer.
 *
 * I minimi delle dimensioni sono volutamente piccoli: una lancetta d'orologio o
 * un disco sottile sono parti legittime. Il vecchio sanitizzatore li "aggiustava"
 * portandoli al minimo (h a 2), che è un altro modo di falsare in silenzio il
 * progetto del modello. Qui si accetta il sottile e si rifiuta solo il degenere.
 */
export const LIMITI = { xz: 44, y: 118 } as const;
const coordXZ = numeroTollerante(z.number().min(-LIMITI.xz).max(LIMITI.xz));
const coordY = numeroTollerante(z.number().min(0).max(LIMITI.y));

export const parteSchema = z.discriminatedUnion('shape', [
  z.object({
    ...base,
    shape: z.literal('box'),
    x0: coordXZ, y0: coordY, z0: coordXZ,
    x1: coordXZ, y1: coordY, z1: coordXZ,
  }),
  z.object({
    ...base,
    shape: z.literal('cylinder'),
    x: coordXZ, y: coordY, z: coordXZ,
    rBot: numeroTollerante(z.number().min(0.3).max(34)),
    rTop: numeroTollerante(z.number().min(0.3).max(34)),
    h: numeroTollerante(z.number().min(0.4).max(100)),
    steps: numeroTollerante(z.number().int().min(6).max(24)).optional(),
  }),
  z.object({
    ...base,
    shape: z.literal('sphere'),
    x: coordXZ, y: coordY, z: coordXZ,
    r: numeroTollerante(z.number().min(0.5).max(28)),
  }),
  z.object({
    ...base,
    shape: z.literal('cone'),
    x: coordXZ, y: coordY, z: coordXZ,
    r: numeroTollerante(z.number().min(0.5).max(32)),
    h: numeroTollerante(z.number().min(0.4).max(95)),
  }),
  z.object({
    ...base,
    shape: z.literal('torus'),
    x: coordXZ, y: coordY, z: coordXZ,
    r: numeroTollerante(z.number().min(1).max(30)),
    tube: numeroTollerante(z.number().min(0.2).max(8)),
    tiltDeg: numeroTollerante(z.number().min(-85).max(85)).optional(),
  }),
]);

export type ParteValidata = z.infer<typeof parteSchema>;

export interface EsitoValidazione {
  parti: BuiltObjectPart[];
  /** Una riga per ogni parte rifiutata, con il motivo. Da mostrare, non da ignorare. */
  errori: string[];
}

/**
 * Valida le parti e dice cosa ha scartato e perché.
 *
 * Differenza con il vecchio sanitizzatore: quello convertiva in silenzio
 * qualsiasi cosa non riconoscesse in un cilindro, e così il difetto è rimasto
 * invisibile per settimane. Qui una parte sbagliata viene rifiutata e il motivo
 * arriva fino all'Architetto e al modello, che può correggersi.
 */
export function validaParti(raw: unknown): EsitoValidazione {
  const parti: BuiltObjectPart[] = [];
  const errori: string[] = [];
  const lista = Array.isArray(raw) ? raw : [];

  if (!Array.isArray(raw)) {
    return { parti, errori: ['"parts" non è un elenco.'] };
  }

  lista.slice(0, 18).forEach((grezza, i) => {
    const esito = parteSchema.safeParse({ id: `part-${i + 1}`, ...(grezza as object) });
    if (esito.success) {
      parti.push(esito.data as unknown as BuiltObjectPart);
      return;
    }
    const campo = (grezza as { shape?: unknown; kind?: unknown } | null)?.shape
      ?? (grezza as { kind?: unknown } | null)?.kind;
    const motivo = esito.error.issues
      .slice(0, 3)
      .map((p) => `${p.path.join('.') || 'parte'}: ${p.message}`)
      .join('; ');
    errori.push(
      campo && !['box', 'cylinder', 'sphere', 'cone', 'torus'].includes(String(campo))
        ? `parte ${i + 1}: forma "${String(campo)}" non esiste. Usa box, cylinder, sphere, cone o torus.`
        : `parte ${i + 1}: ${motivo}`,
    );
  });

  if (lista.length > 18) errori.push(`Ho usato solo le prime 18 parti su ${lista.length}.`);
  return { parti, errori };
}

/**
 * Il testo che spiega il formato al modello, generato dallo schema.
 * Viene inserito in prompt-orb.md al posto del segnaposto {{FORME}}.
 */
export function descrizioneForme(): string {
  return `Ogni parte è un oggetto JSON con un campo "shape" (NON "kind") e le sue
dimensioni esplicite in unità della stanza. Non esiste "scale": le dimensioni si
scrivono per intero. Coordinate: X e Z da -${LIMITI.xz} a ${LIMITI.xz}, Y da 0 (pavimento) a ${LIMITI.y}.

- {"shape":"box","x0","y0","z0","x1","y1","z1"} — angoli opposti
- {"shape":"cylinder","x","y","z","rBot","rTop","h"} — y è la BASE
- {"shape":"sphere","x","y","z","r"} — y è il CENTRO
- {"shape":"cone","x","y","z","r","h"} — y è la BASE
- {"shape":"torus","x","y","z","r","tube","tiltDeg"} — y è il CENTRO

Ogni parte vuole anche "color" esadecimale (es. "#c9963e"), e può avere
"label", "emissive", "roughness" (0.05–1), "metalness" (0–1).

Regole: la base parte da y=0, niente parti sospese nel vuoto, da 4 a 12 parti.
Una forma diversa da queste cinque viene RIFIUTATA e te ne viene detto il motivo:
non inventare nomi di forme.

Dai all'oggetto un "name" breve e descrittivo di cosa È (es. "Orologio di ottone",
"Terminale dei prezzi"), mai generico come "Modulo" o "Oggetto AI".`;
}

/**
 * Come si rapportano `fnType` e `scriptPath`.
 *
 * I due campi si sovrapponevano: `fnType: 'run_script'` prometteva un'esecuzione
 * che però nessuno faceva, e `scriptPath` è arrivato dopo a farla davvero. La
 * regola, in un posto solo:
 *
 * - `scriptPath` presente → l'oggetto è l'avatar di un artefatto. È il campo che
 *   decide: `fnType` diventa 'run_script' per coerenza, e `code` resta ignorato
 *   perché il lavoro lo fa il file nella stanza.
 * - `fnType: 'run_script'` senza `scriptPath` → l'oggetto dichiara di eseguire
 *   qualcosa che non esiste. Non viene accettato in silenzio: si declassa a
 *   'ai_trigger' e lo si dice.
 * - tutti gli altri `fnType` → effetti di stanza, `code` nel browser.
 */
export type ModalitaOggetto = 'artefatto' | 'effetto';

export interface FunzioneNormalizzata {
  fnType: string;
  scriptPath?: string;
  modalita: ModalitaOggetto;
  avvisi: string[];
}

export function normalizzaFunzione(input: { fnType?: unknown; scriptPath?: unknown }): FunzioneNormalizzata {
  const avvisi: string[] = [];
  const percorso = typeof input.scriptPath === 'string' && input.scriptPath.trim() ? input.scriptPath.trim() : undefined;
  const richiesto = String(input.fnType ?? '');
  const noti = ['music_synth', 'note_vault', 'mood_beacon', 'alarm_timer', 'run_script', 'telemetry_board', 'ai_trigger'];

  if (percorso) {
    if (richiesto && richiesto !== 'run_script') {
      avvisi.push(`L'oggetto punta a "${percorso}", quindi la sua funzione è run_script (era "${richiesto}").`);
    }
    return { fnType: 'run_script', scriptPath: percorso, modalita: 'artefatto', avvisi };
  }

  if (richiesto === 'run_script') {
    avvisi.push('Funzione "run_script" senza scriptPath: non c\'è nessuno script da eseguire. Declassata a ai_trigger. Scrivi prima lo script nella stanza, poi collegalo con scriptPath.');
    return { fnType: 'ai_trigger', modalita: 'effetto', avvisi };
  }

  return { fnType: noti.includes(richiesto) ? richiesto : 'ai_trigger', modalita: 'effetto', avvisi };
}
