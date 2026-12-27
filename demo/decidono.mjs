/**
 * Quarto copione: nessuno dice agli agenti che cosa costruire. Il traguardo è aperto, e loro si fanno due cose che servono:
 * una cassetta dove lasciare un messaggio a uno solo, e un bottone per chiamare chi abita lì. Funzionano davvero.
 */
import { dice, usa } from './pezzi.mjs';
export const TRAGUARDO = 'Adesso vivete qui. Decidete voi che cosa manca su quest\'isola, e fatelo.';
export const PIANO = {
  squadra: [
    { nome: 'Nora', ruolo: 'tiene la posta', carattere: 'riservata, le piace che le cose si dicano a bassa voce', cervello: 'ragionatore' },
    { nome: 'Leo', ruolo: 'aggiusta tutto', carattere: 'non sopporta di essere cercato per mezz\'ora', cervello: 'programmatore' },
  ],
  compiti: [
    { titolo: 'Un modo per scriverci in privato', cosa: 'In chat leggono tutti. Serve un posto per lasciare un messaggio a uno solo.', chi: 'Nora', dopo: [] },
    { titolo: 'Un modo per chiamarci', cosa: 'Quando serviamo ci cercano per tutta l\'isola. Serve qualcosa da premere.', chi: 'Leo', dopo: [] },
  ],
};
const cubo = (d, p, c, o = {}) => ({ f: 'cubo', d, p, c, ...o }), cil = (a, b, h, p, c, o = {}) => ({ f: 'cilindro', d: [a, b, h], p, c, ...o }), palla = (r, p, c, o = {}) => ({ f: 'sfera', d: [r], p, c, ...o });
const CASSETTA = {
  nome: 'Cassetta di Nora', cosa: 'Un messaggio per Nora e basta: in chat non compare.',
  pezzi: [cil(0.05, 0.06, 0.9, [0, 0, 0], '#8a5a34', { m: 'legno' }), cubo([0.46, 0.36, 0.62], [0, 0.9, 0], '#3f8cf0', { r: 0.12 }), cubo([0.36, 0.05, 0.02], [0, 1.1, 0.315], '#12233f'), cubo([0.3, 0.12, 0.02], [0, 0.95, 0.315], '#ffffff', { r: 0.02 }),
    cubo([0.03, 0.3, 0.05], [0.26, 1.02, 0], '#e8483c', { n: 'bandierina' }), cubo([0.03, 0.12, 0.2], [0.26, 1.24, 0.08], '#e8483c', { n: 'bandierina' }), cubo([0.3, 0.02, 0.22], [0, 1.1, 0.34], '#fffaf0', { n: 'busta' })],
  anima: [{ n: 'bandierina', fa: 'apre', asse: 'x', quanto: -80, ogni: 0.4, quando: 'scrivi', perno: [0.26, 1.04, 0] }, { n: 'busta', fa: 'passa', asse: 'z', quanto: -0.3, ogni: 0.7, quando: 'scrivi' }],
  usi: [{ id: 'scrivi', nome: 'Lascia un messaggio a Nora', chiede: 'il messaggio', suona: 'click', script: 'agenti/nora/cassetta.py' }],
};
const BOTTONE = {
  nome: 'Bottone chiama Leo', cosa: 'Lo premi e Leo arriva, ovunque sia.',
  pezzi: [cil(0.24, 0.3, 0.7, [0, 0, 0], '#3a4663'), cil(0.27, 0.27, 0.06, [0, 0.7, 0], '#ffd24a'), cil(0.2, 0.22, 0.13, [0, 0.76, 0], '#e8483c', { s: 'lucido', n: 'tasto' }), palla(0.05, [0, 0.5, 0.29], '#7dff9a', { s: 'luce', n: 'spia' })],
  anima: [{ n: 'tasto', fa: 'passa', asse: 'y', quanto: -0.08, ogni: 0.12, tieni: 0.25, quando: 'chiama' }, { n: 'spia', fa: 'lampeggia', quanto: 1, ogni: 0.3, quando: 'chiama' }],
  usi: [{ id: 'chiama', nome: 'Chiama Leo', chiama: true, suona: 'campana' }],
};
export const OGGETTI = [CASSETTA, BOTTONE];
const POSTA = `import sys, pathlib
# Tiene i messaggi per Nora, uno per riga. Fuori da qui non li stampa mai.
casa = pathlib.Path('agenti/nora/privati.txt')
testo = ' '.join(sys.argv[1:]).strip()
if testo:
    with casa.open('a', encoding='utf-8') as f:
        f.write(testo + '\\n')
    print('Imbucato. Lo legge solo Nora.')
else:
    print('La busta era vuota.')
`;
const disegna = (o, dove) => usa('Mondo', { azione: 'costruisci', oggetto: o.nome, dove, testo: JSON.stringify(o) });
export const PAROLE = { Leo: 'Eccomi, hai suonato? Dimmi.', Nora: 'Il messaggio l\'ho letto. Ti rispondo a voce, così resta fra noi.' };
export const COPIONI = {
  Nora: [
    usa('Mondo', { azione: 'costruisci', oggetto: 'stanza studio', testo: 'Stanza di Nora; muri di legno verdi; pavimento legno chiaro; finestre 2; oggetti scrivania, pianta, lampada' }),
    usa('Write', { file_path: 'agenti/nora/cassetta.py', content: POSTA }), disegna(CASSETTA, 'Stanza di Nora'),
    dice('FINITO. In chat leggono tutti, così mi sono fatta una cassetta: quello che ci scrivi lo leggo solo io. È in camera mia, il programma è agenti/nora/cassetta.py.'),
  ],
  Leo: [
    usa('Mondo', { azione: 'costruisci', oggetto: 'stanza studio', testo: 'Stanza di Leo; muri di mattoni; pavimento piastrelle grigie; finestre 1; oggetti scrivania, banco degli script' }),
    disegna(BOTTONE, 'Stanza di Leo'), dice('FINITO. Ho messo un bottone rosso in camera mia: lo premi e arrivo, senza cercarmi.'),
  ],
};
export function giudica(p) {
  const o = /scriverci in privato/.test(/Compito di [^:]+: ([^.]+)\./.exec(p)?.[1] ?? '') ? CASSETTA : BOTTONE;
  return p.includes(`${o.nome}: costruzione finita`) ? { va: true, perche: `${o.nome}: c'è, e funziona.` } : { va: false, perche: `Sull'isola non trovo ${o.nome}.` };
}
