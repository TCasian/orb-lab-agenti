/** Ridurre un resoconto a una frase: lo usano il server, per dire al gruppo chi sta facendo cosa, e la chat, per non mostrare muri di testo. */
const APRE = /^(parto|comincio|inizio|prima (di|vado|leggo|controllo)|provo|controllo|scrivo|apro|vado|procedo|ora |passo \d|passo concreto|il passo \d|il passo non|il prossimo passo|(la )?missione non|non ho ancora finito|ho fatto (il|questo) (primo )?passo( \d+)?\b(?! e ho)|ho riletto|dentro ci sono)/i;
/** FINITO o BLOCCATO: all'inizio, oppure in maiuscolo in testa a una riga. Molti scrivono prima una frase di apertura. */
export const segno = (t: string, s: 'FINITO' | 'BLOCCATO') => new RegExp(`^\\W*${s}\\b`, 'i').test(t) || new RegExp(`^[^\\p{L}\\n]*${s}\\b`, 'mu').test(t);
export const senzaSegno = (t: string) => t.replace(/^\W*(FINITO|BLOCCATO)\b[\s.:*,;-]*/i, '').replace(/^[^\p{L}\n]*(FINITO|BLOCCATO)\b[\s.:*,;-]*/mu, '').trim();
export function inBreve(testo: string, max = 170): string {
  const t = senzaSegno(testo.replace(/^Passo \d+ di \d+\.\s*/, '')).replace(/```[\s\S]*?```/g, ' ');
  const frasi = t.split(/\n+/).flatMap((r) => r.replace(/^[\s>*#-]+/, '').replace(/[*_`]/g, '').split(/(?<=[.!?])\s+(?=[\p{Lu}\d])/u)).map((x) => x.trim()).filter((x) => x.length > 8 && !/:$/.test(x));
  const f = frasi.find((x) => !APRE.test(x)) ?? frasi[0] ?? t.trim();
  return f.length > max ? `${f.slice(0, max).replace(/\s\S*$/, '')}…` : f;
}
