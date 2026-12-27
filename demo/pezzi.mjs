/** Ciò che serve a tutti i copioni della demo. */
export const usa = (nome, dati) => ({ strumento: nome, dati }), dice = (say) => ({ testo: JSON.stringify({ say, thought: '', mood: 'calm', mouth: 'talk', handPose: 'auto', actions: [], wake_in_sec: 60, wake_reason: '' }) });
/** Tira fuori il primo oggetto JSON che contiene quella parola, da un testo qualunque. */
export function leggiOggetto(t, parola) {
  for (let i = t.lastIndexOf('{', t.indexOf(parola)); i >= 0; i = t.lastIndexOf('{', i - 1)) { let n = 0; for (let j = i; j < t.length; j++) { if (t[j] === '{') n++; else if (t[j] === '}' && !--n) { try { return JSON.parse(t.slice(i, j + 1)); } catch { break; } } } if (!i) break; }
  throw new Error(`nel testo non c'è un oggetto con ${parola}`);
}
