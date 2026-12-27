/** Una voce sola per tutti, e un tono a testa: chi parla si riconosce a orecchio. Quello di Orb è il suo, gli altri si dividono il resto. */
export const TONO_ORB = 1.4, PASSO_VOCE = 1.18;
const TONI = [0.75, 1.05, 1.68, 0.9, 1.22, 0.62, 1.55, 0.5, 1.13];
/** I nomi in ordine, così il tono di ognuno non cambia da un'apertura all'altra. Finché ci sono toni liberi due non sono mai uguali. */
export function tonoDi(nome: string, tutti: string[]): number {
  if (nome === 'Orb') return TONO_ORB; const presi = new Map<number, string>();
  for (const n of [...new Set([...tutti, nome])].filter((x) => x !== 'Orb').sort()) {
    let i = 0; for (const c of n) i = (i * 31 + c.charCodeAt(0)) >>> 0; i %= TONI.length; for (let k = 0; k < TONI.length && presi.has(i); k++) i = (i + 1) % TONI.length;
    if (n === nome) return TONI[i]; presi.set(i, n);
  }
  return 1;
}
/** Ciò che si può dire ad alta voce: senza segni, codice e indirizzi, a frasi corte perché alcune voci si fermano dopo quindici secondi. */
export function daLeggere(testo: string): string[] {
  const t = testo.replace(/^Passo \d+ di \d+\.\s*/, '').replace(/```[\s\S]*?```/g, ' ').replace(/`([^`]*)`/g, (_, x: string) => x.split('/').at(-1) ?? '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/https?:\/\/\S+/g, 'un link').replace(/\b0x[0-9a-f]{8,}\b/gi, 'un indirizzo').replace(/[*_#>|~]/g, ' ').replace(/^\s*[-\d.]+\s+/gm, '');
  const out: string[] = [];
  for (const f of t.split(/\n+|(?<=[.!?:;])\s+/).map((x) => x.replace(/\s+/g, ' ').trim()).filter((x) => /[\p{L}\d]/u.test(x))) { const u = out[out.length - 1]; if (u && u.length + f.length < 170) out[out.length - 1] = `${u} ${f}`; else for (let i = 0; i < f.length; i += 220) out.push(f.slice(i, i + 220)); }
  return out;
}
