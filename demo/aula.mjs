/**
 * Terzo copione: «crea una stanza per studiare Python». Gli agenti costruiscono sull'isola con lo strumento vero:
 * la stanza, un professore che ci abita, tre oggetti disegnati da loro che si muovono e lanciano script Python veri.
 * L'errore messo apposta è quello che fanno tutti all'inizio: range(1, 5) fa quattro giri, non cinque.
 */
import { dice, usa } from './pezzi.mjs';
export const TRAGUARDO = 'Crea una stanza per studiare Python, con un professore e oggetti che si muovono e insegnano qualcosa.';

export const PIANO = {
  squadra: [
    { nome: 'Leo', ruolo: 'programmatore', carattere: 'veloce, a volte troppo', cervello: 'programmatore' },
    { nome: 'Elio', ruolo: 'professore di Python', carattere: 'paziente, spiega con le cose che si toccano', cervello: 'ragionatore' },
  ],
  compiti: [
    { titolo: 'Scrivere gli esercizi', cosa: 'Due script Python brevi, da far partire toccando un oggetto: ciclo.py conta cinque giri, variabile.py mostra che una variabile può cambiare valore.', chi: 'Leo', dopo: [] },
    { titolo: 'Costruire l\'aula', cosa: 'La stanza, con tre oggetti da usare: un ciclo, una variabile e un pitone. Gli oggetti lanciano gli script di Leo.', chi: 'Elio', dopo: [1] },
    { titolo: 'Fare la prima lezione', cosa: 'Provare gli oggetti davanti a tutti e lasciare una lezione scritta, corta, con gli esercizi.', chi: 'Elio', dopo: [2] },
  ],
};
const ciclo = (giusto) => `# Un ciclo ripete le stesse righe, una volta per ogni numero.
for giro in range(1, ${giusto ? 6 : 5}):
    print("giro", giro)
print("fine: ho fatto", giro, "giri")
`;
const VARIABILE = `# Una variabile e' una scatola con un nome: dentro ci sta un valore, e si puo' cambiare.
eta = 10
print("nella scatola eta c'e'", eta)
eta = eta + 1
print("e' passato un compleanno: adesso c'e'", eta)
`;
const cubo = (d, p, c, o = {}) => ({ f: 'cubo', d, p, c, ...o }), palla = (r, p, c, o = {}) => ({ f: 'sfera', d: [r], p, c, ...o }), cil = (a, b, h, p, c, o = {}) => ({ f: 'cilindro', d: [a, b, h], p, c, ...o });
const TINTE = ['#e8483c', '#f0a21e', '#3dbb62', '#3f8cf0', '#9a5cf0'];
/** Cinque palline che saltano una dopo l'altra: è quello che fa un ciclo. */
const CICLO = {
  nome: 'Ciclo for', cosa: 'Cinque palline, un salto per ogni giro del ciclo.',
  pezzi: [cubo([1.7, 0.16, 0.5], [0, 0, 0], '#2f4a7a', { r: 0.05 }), cubo([1.7, 0.05, 0.5], [0, 0.16, 0], '#ffd43b', { r: 0.02 }), ...TINTE.flatMap((c, i) => [cil(0.12, 0.14, 0.12, [-0.64 + i * 0.32, 0.21, 0], '#e9eef2'), palla(0.12, [-0.64 + i * 0.32, 0.46, 0], c, { n: `giro-${i + 1}`, s: 'lucido' })])],
  anima: TINTE.flatMap((_, i) => [{ n: `giro-${i + 1}`, fa: 'passa', asse: 'y', quanto: 0.62, ogni: 0.28, dopo: 0.3 + i * 0.5, tieni: 0.2, quando: 'esegui' }]),
  usi: [{ id: 'esegui', nome: 'Esegui il ciclo', suona: 'pop', script: 'agenti/leo/ciclo.py' }, { id: 'spiega', nome: 'Che cos\'è un ciclo?', dice: ['Dici una cosa sola e Python la ripete: for giro in range(1, 6). Si ferma prima del 6, per questo i giri sono cinque.'] }],
};
/** Una scatola col coperchio: dentro c'è il valore. */
const SCATOLA = {
  nome: 'Scatola variabile', cosa: 'Una variabile è una scatola con un nome sopra.',
  pezzi: [cubo([0.8, 0.07, 0.8], [0, 0, 0], '#8a5a34', { m: 'legno' }), ...[[-0.37, 0, 0.07, 0.8], [0.37, 0, 0.07, 0.8], [0, -0.37, 0.8, 0.07], [0, 0.37, 0.8, 0.07]].map(([x, z, w, p]) => cubo([w, 0.55, p], [x, 0.05, z], '#c98f55', { m: 'legno' })), cubo([0.5, 0.2, 0.02], [0, 0.22, 0.42], '#ffd43b', { r: 0.02 }),
    cubo([0.84, 0.07, 0.84], [0, 0.6, 0], '#8a5a34', { m: 'legno', n: 'coperchio' }), cubo([0.36, 0.36, 0.36], [0, 0.14, 0], '#3f8cf0', { r: 0.06, n: 'valore' }), palla(0.07, [0, 0.52, 0], '#ffffff', { n: 'valore', s: 'luce' })],
  anima: [{ n: 'coperchio', fa: 'apre', asse: 'x', quanto: -105, ogni: 0.6, quando: 'apri', perno: [0, 0.62, -0.4] }, { n: 'valore', fa: 'sposta', asse: 'y', quanto: 0.75, ogni: 0.9, quando: 'apri' }],
  usi: [{ id: 'apri', nome: 'Guarda che cosa c\'è dentro', suona: 'magia', script: 'agenti/leo/variabile.py' }, { id: 'spiega', nome: 'Che cos\'è una variabile?', dice: ['Un nome che ricorda un valore. eta = 10 mette 10 nella scatola eta; domani può esserci 11.'] }],
};
const CURVE = [[-0.75, 0.3], [-0.52, 0.12], [-0.28, 0.2], [-0.05, 0.42], [0.2, 0.4], [0.42, 0.18], [0.62, 0.05]];
/** Il pitone: Python però prende il nome dai Monty Python, e lui te lo dice. */
const PITONE = {
  nome: 'Pitone', cosa: 'Il serpente di casa: striscia, e racconta da dove viene il nome.',
  pezzi: [cil(1.0, 1.05, 0.08, [0, 0, 0.2], '#e2c98f'), ...CURVE.flatMap(([x, z], i) => [palla(0.15 + Math.min(i, 3) * 0.012, [x, 0.22, z], i % 2 ? '#ffd43b' : '#3776ab', { n: `anello-${i + 1}` })]),
    ...[[0.72, 0.36], [0.76, 0.54]].map(([x, y]) => palla(0.15, [x, y, 0.02], '#3776ab', { n: 'testa' })), { f: 'sfera', d: [0.24, 0.17, 0.2], p: [0.86, 0.72, 0.04], c: '#3776ab', n: 'testa' }, ...[-0.1, 0.18].map((z) => palla(0.055, [0.96, 0.82, z], '#ffffff', { n: 'testa', s: 'lucido' })), ...[-0.1, 0.18].map((z) => palla(0.028, [1.005, 0.83, z], '#141414', { n: 'testa' })), cubo([0.2, 0.015, 0.04], [1.14, 0.68, 0.04], '#e8483c', { n: 'lingua' })],
  anima: [...CURVE.map((_, i) => ({ n: `anello-${i + 1}`, fa: 'sale', asse: 'z', quanto: 0.12, ogni: 1.5 + (i % 3) * 0.35, quando: 'sempre' })), { n: 'testa', fa: 'oscilla', asse: 'y', quanto: 16, ogni: 2.4, quando: 'sempre', perno: [0.7, 0.3, 0.02] }, { n: 'lingua', fa: 'lampeggia', quanto: 1, ogni: 0.8, quando: 'sempre' }],
  usi: [{ id: 'nome', nome: 'Perché ti chiami così?', suona: 'pop', dice: ['Python non viene dal serpente: chi l\'ha creato guardava i Monty Python, un gruppo di comici inglesi.'] }],
};
export const OGGETTI = [CICLO, SCATOLA, PITONE];
const AULA = 'Aula di Python', disegna = (o) => usa('Mondo', { azione: 'costruisci', oggetto: o.nome, dove: AULA, testo: JSON.stringify(o) });
const LEZIONE = `# Prima lezione

**Una variabile** è una scatola con un nome. Tocca la scatola: dentro c'è 10, poi 11.

**Un ciclo** ripete le stesse righe. Tocca le palline: ogni salto è un giro.

## Adesso tu
1. Apri \`ciclo.py\` e fagli fare otto giri. Che numero metti al posto del 6?
2. In \`variabile.py\` cambia \`eta\` con la tua, e fai passare due compleanni.
3. Difficile: fai un ciclo che stampa solo i numeri pari fino a 10.
`;
/** Se qualcuno scende sull'isola e gli parla. */
export const PAROLE = { Elio: 'Perché range parte da 1 e si ferma prima del 6: 1, 2, 3, 4, 5. Contali sulle palline: cinque salti, cinque giri.' };
export const COPIONI = {
  Leo: [usa('Write', { file_path: 'agenti/leo/ciclo.py', content: ciclo(false) }), usa('Write', { file_path: 'agenti/leo/variabile.py', content: VARIABILE }), usa('Esegui', { file_path: 'agenti/leo/variabile.py' }), dice('FINITO. Due esercizi pronti: agenti/leo/ciclo.py e agenti/leo/variabile.py.')],
  'Leo di nuovo': [usa('Write', { file_path: 'agenti/leo/ciclo.py', content: ciclo(true) }), usa('Esegui', { file_path: 'agenti/leo/ciclo.py' }), dice('FINITO. range si ferma prima dell\'ultimo numero: per cinque giri ci vuole 6. Corretto agenti/leo/ciclo.py.')],
  Elio: (chiesto) => (/Fare la prima lezione/.test(/IL TUO COMPITO: ([^\n]*)/.exec(chiesto)?.[1] ?? '') ? [
    usa('Mondo', { azione: 'usa', oggetto: 'Scatola variabile', uso: 'apri' }), usa('Mondo', { azione: 'usa', oggetto: 'Ciclo for', uso: 'esegui' }), usa('Mondo', { azione: 'usa', oggetto: 'Pitone', uso: 'nome' }),
    usa('Write', { file_path: 'agenti/elio/lezione.md', content: LEZIONE }), dice('FINITO. Prima lezione pronta in agenti/elio/lezione.md: si comincia toccando la scatola.'),
  ] : [
    usa('Mondo', { azione: 'costruisci', oggetto: 'stanza laboratorio', testo: `${AULA}; muri di legno azzurri; pavimento legno chiaro; finestre 3; oggetti scrivania, banco degli script, pianta, tappeto` }),
    disegna(CICLO), disegna(SCATOLA), disegna(PITONE),
    dice('FINITO. L\'aula è pronta: un ciclo che salta, una scatola che si apre e un pitone. I primi due lanciano gli script di Leo.'),
  ]),
};
/** Il controllo conta i giri leggendo il codice, e guarda se le cose sono davvero sull'isola. */
export function giudica(p) {
  const titolo = /Compito di [^:]+: ([^.]+)\./.exec(p)?.[1] ?? '';
  if (/esercizi/.test(titolo)) {
    const r = /range\((\d+), (\d+)\)/.exec(p.slice(p.indexOf('I file veri'))); if (!r) return { va: false, perche: 'Non trovo il ciclo in ciclo.py.' };
    const giri = r[2] - r[1]; return giri === 5 ? { va: true, perche: 'Il ciclo fa cinque giri e la variabile cambia valore.' } : { va: false, perche: `ciclo.py fa ${giri} giri invece di 5: range(${r[1]}, ${r[2]}) si ferma prima del ${r[2]}.` };
  }
  if (/aula/.test(titolo)) { const manca = OGGETTI.filter((o) => !p.includes(`${o.nome}: costruzione finita`)).map((o) => o.nome); return manca.length ? { va: false, perche: `Sull'isola mancano: ${manca.join(', ')}.` } : { va: true, perche: 'La stanza c\'è, e i tre oggetti sono al loro posto.' }; }
  return /lezione\.md/.test(p.slice(p.indexOf('I file veri'))) ? { va: true, perche: 'La lezione è corta, parte dagli oggetti e finisce con tre esercizi.' } : { va: false, perche: 'Manca la lezione scritta.' };
}
