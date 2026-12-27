import fs from 'fs';
import path from 'path';
import { PROMPT_FILE } from '../config.ts';
import { descrizioneForme } from '../../src/components/formeSchema.ts';

/** I testi che Orb riceve: vivono in file modificabili dall'Architetto e si rileggono a ogni turno. */

/** Prompt secondario di test: se attivo sostituisce prompt-orb.md. Il promemoria resta comunque. */
export const PROMPT_SECONDARIO_FILE = path.resolve('.orb-prompt-secondario.json');
export const leggiPromptSecondario = (): { attivo: boolean; testo: string } => {
  try { return { attivo: false, testo: '', ...(JSON.parse(fs.readFileSync(PROMPT_SECONDARIO_FILE, 'utf8')) as object) }; } catch { return { attivo: false, testo: '' }; }
};

/** Il formato delle parti 3D è generato dallo schema: testo e validatore non possono divergere. */
const conForme = (testo: string) => testo.replace('{{FORME}}', () => descrizioneForme());

export function loadSystem(coachMode?: boolean): string {
  const secondario = leggiPromptSecondario();
  let prompt = secondario.attivo && secondario.testo.trim() ? secondario.testo
    : fs.existsSync(PROMPT_FILE) ? fs.readFileSync(PROMPT_FILE, 'utf8') : 'Sei Orb, una sfera in una stanza. Rispondi solo in JSON.';
  if (!coachMode) prompt = prompt.replace(/^(?:# Modalità Coach|MODALITÀ COACH)\r?\n[\s\S]*?(?=^# |^[A-ZÀ-Ú][A-ZÀ-Ú ]{5,}\r?$|(?![\s\S]))/m, '');
  return conForme(prompt);
}

/**
 * Il formato della risposta. Gli strumenti qui non si elencano: si descrivono
 * già da soli a ogni chiamata, e la vecchia lista ne prometteva di inesistenti.
 */
const REMINDER_DEFAULT = `FORMATO DELLA RISPOSTA
Rispondi sempre con un solo JSON valido, senza Markdown fuori dal JSON. Struttura:
{
  "say": "la tua risposta all'Architetto",
  "thought": "pensiero interno sintetico",
  "mood": "calm|happy|curious|energetic|alert|angry|question|perplexed",
  "mouth": "none|smile|talk|happy",
  "handPose": "auto|open|grip|point|fist",
  "actions": [],
  "wake_in_sec": 120,
  "wake_reason": "motivo del prossimo risveglio"
}
Regole: say e' breve quando racconti, ma se l'Architetto ti chiede un dato o una spiegazione la risposta intera va dentro say (lui vede solo quello, mai annunci tipo "ecco come funziona" senza il seguito); thought piu dettagliato; actions e un array; niente SVG enormi; non concatenare piu JSON; se la risposta non e valida, ripetila corretta; non mostrare codice enorme dentro say.

OGGETTI 3D (action "build")
Per gli arredi dell'isola usa lo strumento Mondo. Questa azione serve a disegnare un oggetto che nel catalogo non c'e, o il pulsante di uno script gia scritto e provato. Esempio:
{
  "type": "build",
  "name": "Report del mattino",
  "description": "Lancia il report giornaliero",
  "scriptPath": "progetti/report-giornaliero.py",
  "parts": [
    { "shape": "cylinder", "x": 0, "y": 0, "z": 0, "rBot": 14, "rTop": 14, "h": 3, "color": "#c9963e", "metalness": 0.8, "roughness": 0.3 },
    { "shape": "box", "x0": -1, "y0": 3, "z0": -1, "x1": 1, "y1": 15, "z1": 1, "color": "#1e293b" }
  ]
}
Al clic lo script viene eseguito davvero. Non dichiarare che un oggetto fa qualcosa se non hai prima scritto lo script. La posizione la sceglie il programma; con "dove" scegli il luogo.
FORMATO DELLE PARTI:
{{FORME}}

TASK (action "task")
{
  "type": "task",
  "op": "add",
  "text": "testo del task",
  "priority": "media",
  "category": "progetto"
}
Operazioni: add, done, remove, update.`;

/** Modificabile dalla GUI: vive in prompt-strumenti.md. Se vuoto o assente vale il default. */
export const REMINDER_FILE = path.resolve('prompt-strumenti.md');
const promemoria = () => { let testo = ''; try { testo = fs.readFileSync(REMINDER_FILE, 'utf8'); } catch { /* usa il default */ } return testo.trim() ? testo : REMINDER_DEFAULT; };
/** Il capitolo sugli oggetti 3D è il più lungo: va nel turno solo se si parla di costruire. Altrimenti si chiede con Mondo, "forme". */
const CAPITOLO_3D = /^OGGETTI 3D[\s\S]*?(?=^TASK |(?![\s\S]))/m;
export const loadReminder = (oggetti = true): string => conForme(oggetti ? promemoria() : promemoria().replace(CAPITOLO_3D, ''));
export const comeSiDisegna = (): string => conForme((CAPITOLO_3D.exec(promemoria()) ?? CAPITOLO_3D.exec(REMINDER_DEFAULT))![0].trim());
