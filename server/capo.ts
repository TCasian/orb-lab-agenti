import { ilProgetto } from './config.ts';
import { invitati } from './ospiti.ts';

/**
 * Chi coordina il gruppo in questo progetto. Di solito Orb, con i modelli gratuiti; ma può farlo un Claude invitato.
 *
 * Capire la richiesta, dividere, controllare, decidere: sono domande che il programma fa a chi coordina. A Orb arrivano da
 * FreeLLM, a un Claude dal suo ponte, una per volta, come un messaggio qualunque. Se lui dorme o tarda risponde Orb: il gruppo non si ferma.
 */
export function nomeCapo(): string { const c = ilProgetto().capo; return c && invitati().some((o) => o.nome === c) ? c : 'Orb'; }
export const eCapo = (n: string) => n === 'Orb' || n === nomeCapo();
const pronto = (nome: string) => invitati().some((o) => o.nome === nome && o.ponte && !o.indietro && !o.dorme);

type Domanda = { testo: string; strumenti: boolean; file: string[]; preso: boolean; fatto: (t: string) => void; salta: (e: Error) => void; orologio?: NodeJS.Timeout };
const code = new Map<string, Domanda[]>(), inCorso = new Map<string, Domanda>();
const ATTESA_MS = Number(process.env.ORB_CAPO_MS) || 150_000, RISPOSTA_MS = 300_000;
function via(nome: string, d: Domanda) { clearTimeout(d.orologio); code.set(nome, (code.get(nome) ?? []).filter((x) => x !== d)); if (inCorso.get(nome) === d) inCorso.delete(nome); }
/** Una domanda al ponte di un Claude. Con `strumenti` può anche lavorarci: legge, prova e scrive nella sua cartella. */
export function chiediClaude(nome: string, testo: string, strumenti = false): Promise<{ testo: string; file: string[] }> {
  return new Promise((si, no) => {
    const d: Domanda = { testo, strumenti, file: [], preso: false, fatto: (t) => { via(nome, d); si({ testo: t, file: d.file }); }, salta: (e) => { via(nome, d); no(e); } };
    d.orologio = setTimeout(() => d.salta(new Error(`${nome} non ha risposto`)), ATTESA_MS); d.orologio.unref?.(); code.set(nome, [...(code.get(nome) ?? []), d]);
  });
}
/** Il ponte passa a prendere il prossimo messaggio: se c'è una domanda da coordinatore viene prima lei. */
export function prossimaDomanda(nome: string): { testo: string; strumenti: boolean } | null {
  const d = code.get(nome)?.find((x) => !x.preso); if (!d) return null; d.preso = true; inCorso.set(nome, d); clearTimeout(d.orologio); d.orologio = setTimeout(() => d.salta(new Error(`${nome} non ha finito`)), RISPOSTA_MS * (d.strumenti ? 2 : 1)); d.orologio.unref?.(); return d;
}
export function rispostaCapo(nome: string, testo: string, guasto: boolean): void { const d = inCorso.get(nome); if (!d) return; if (guasto || !testo.trim()) d.salta(new Error(`${nome} non può rispondere`)); else d.fatto(testo.trim()); }
export const notaFile = (nome: string, f?: string) => { const d = inCorso.get(nome); if (d && f) d.file.push(f); };

const alPosto = (system: string) => `[Adesso coordini il gruppo di questo progetto. Rispondi solo a questa domanda, nella forma che ti chiede, senza salutare.]\n${system.replace(/^Sei Orb(,| e) /, '')}`;
/** La domanda va a chi coordina. Se è un Claude e non ce la fa, ci pensa Orb. */
export async function chiediCapo(system: string, prompt: string, maxToken: number): Promise<string> {
  const c = nomeCapo(); if (c !== 'Orb' && pronto(c)) try { return (await chiediClaude(c, `${alPosto(system)}\n\n${prompt}`)).testo; } catch { /* sotto */ }
  return (await import('./mastra/parla.ts')).parla({ system, prompt, brain: 'cloud', storia: [], maxToken });
}
/** Come sopra, ma con le mani: indaga e corregge. null se coordina Orb, o se lui non può. */
export async function lavoraCapo(prompt: string): Promise<{ text: string; web: Array<{ tool: string; input: string; path?: string }> } | null> {
  const c = nomeCapo(); if (c === 'Orb' || !pronto(c)) return null;
  try { const r = await chiediClaude(c, `[Adesso coordini il gruppo e un compito non va avanti: risolvilo tu, con gli strumenti. Scrivi solo nella tua cartella: se devi correggere il file di un altro, mettine lì la versione buona. Chiudi con tre righe: «CAUSA: ...», «PROVA: ...» con il percorso del file, «SOLUZIONE: ...».]\n${prompt}`, true); return { text: JSON.stringify({ say: r.testo }), web: r.file.map((path) => ({ tool: 'Write', input: '', path })) }; } catch { return null; }
}
