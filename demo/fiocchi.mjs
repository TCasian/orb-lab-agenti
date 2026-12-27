/**
 * Secondo copione: un esperimento. Tre agenti fanno crescere un fiocco di neve, cella per cella.
 * La simulazione gira davvero (modello di Reiter su una griglia esagonale) e il risultato dipende dall'umidità scelta:
 * per questo si presta a diventare un workflow, da rifare con numeri diversi.
 */
import { dice, leggiOggetto, usa } from './pezzi.mjs';
export const TRAGUARDO = 'Fai crescere un fiocco di neve con umidità [umidità], e mostrami come si forma.';

export const PIANO = {
  squadra: [
    { nome: 'Nora', ruolo: 'ricercatrice', carattere: 'pignola, scrive sempre da dove viene un numero', cervello: 'ragionatore' },
    { nome: 'Leo', ruolo: 'programmatore', carattere: 'veloce, a volte troppo', cervello: 'programmatore' },
    { nome: 'Mira', ruolo: 'redattrice', carattere: 'taglia tutto ciò che non serve', cervello: 'veloce' },
  ],
  compiti: [
    { titolo: 'Scegliere le regole', cosa: 'Un file JSON con le regole della crescita e umidità [umidità].', chi: 'Nora', dopo: [] },
    { titolo: 'Far crescere il fiocco', cosa: 'Uno script che simula la crescita e scrive misure.json, con la lunghezza dei sei bracci. Un fiocco vero è uguale da tutti e sei i lati.', chi: 'Leo', dopo: [1] },
    { titolo: 'Mostrarlo', cosa: 'Una pagina che fa vedere il fiocco mentre cresce.', chi: 'Mira', dopo: [2] },
  ],
};
/** Umidità da 0 a 100: è il vapore già presente nell'aria prima che il fiocco cominci. */
const regole = (umidita) => ({ modello: 'Reiter 2005, automa cellulare su griglia esagonale', umidita, vapore: Math.round((0.3 + umidita * 0.006) * 1000) / 1000, vaporeAggiunto: 0.001, passiMassimi: 2400, raggio: 78 });
/** La prima versione confonde i vicini: su una griglia esagonale obliqua due dei sei sono sbagliati, e i bracci vengono diversi. */
const simula = (giusto) => `import fs from 'node:fs';
const r = JSON.parse(fs.readFileSync('agenti/nora/regole.json', 'utf8')), R = r.raggio, L = 2 * R + 5, C = R + 2;
// Griglia esagonale in coordinate oblique: ogni cella ha sei vicini.
const VICINI = ${giusto ? '[[1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]]' : '[[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1]]'};
const qui = (q, s) => (q + C) * L + (s + C), dentro = (q, s) => Math.max(Math.abs(q), Math.abs(s), Math.abs(q + s)) <= R;
const celle = []; for (let q = -R; q <= R; q++) for (let s = -R; s <= R; s++) if (dentro(q, s)) celle.push([q, s, qui(q, s)]);
let acqua = new Float64Array(L * L).fill(r.vapore); acqua[qui(0, 0)] = 1;
const nata = new Int32Array(L * L).fill(-1); nata[qui(0, 0)] = 0;
let passo = 0, largo = 0;
while (passo < r.passiMassimi && largo < R - 4) {
  passo++;
  const attiva = new Uint8Array(L * L); for (const [q, s, i] of celle) if (nata[i] >= 0) { attiva[i] = 1; for (const [a, b] of VICINI) attiva[qui(q + a, s + b)] = 1; }
  const libera = new Float64Array(L * L).fill(r.vapore), poi = new Float64Array(L * L).fill(r.vapore);
  for (const [, , i] of celle) libera[i] = attiva[i] ? 0 : acqua[i];
  for (const [q, s, i] of celle) {
    let m = 0; for (const [a, b] of VICINI) m += libera[qui(q + a, s + b)];
    poi[i] = (attiva[i] ? acqua[i] + r.vaporeAggiunto : 0) + libera[i] / 2 + m / 12;
  }
  for (const [q, s, i] of celle) if (nata[i] < 0 && poi[i] >= 1) { nata[i] = passo; largo = Math.max(largo, Math.abs(q), Math.abs(s), Math.abs(q + s)); }
  acqua = poi;
}
// Quanto è lungo ogni braccio, nelle sei direzioni vere.
const braccio = ([a, b]) => { let n = 0; for (let k = 1; k <= R; k++) if (nata[qui(a * k, b * k)] >= 0) n = k; return n; };
const bracci = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]].map(braccio), ghiaccio = celle.filter(([, , i]) => nata[i] >= 0);
fs.writeFileSync('agenti/leo/misure.json', JSON.stringify({ umidita: r.umidita, passi: passo, celleDiGhiaccio: ghiaccio.length, bracci }));
fs.writeFileSync('agenti/leo/fiocco.json', JSON.stringify(ghiaccio.map(([q, s, i]) => [q, s, nata[i]])));
console.log('umidità', r.umidita, 'passi', passo, 'celle', ghiaccio.length, 'bracci', bracci.join(' '));
`;
/** Mira non riscrive i dati a mano: lancia uno script che li mette nella pagina. */
const PAGINA = `import fs from 'node:fs';
const f = fs.readFileSync('agenti/leo/fiocco.json', 'utf8'), m = JSON.parse(fs.readFileSync('agenti/leo/misure.json', 'utf8'));
fs.writeFileSync('agenti/mira/fiocco.html', \`<!doctype html><html lang="it"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Fiocco di neve</title>
<style>html,body{margin:0;height:100%;background:#0b2239;color:#eaf4ff;font:16px/1.45 system-ui,sans-serif}main{height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px}canvas{width:min(88vw,74vh);aspect-ratio:1}p{margin:0;text-align:center;padding:0 16px}button{font:inherit;color:inherit;background:none;border:1px solid #6f93b5;border-radius:8px;padding:6px 14px;cursor:pointer}</style>
<main><canvas width="900" height="900"></canvas><p>Umidità \${m.umidita}: \${m.celleDiGhiaccio.toLocaleString('it-IT', { useGrouping: 'always' })} celle di ghiaccio in \${m.passi} passi. I sei bracci sono lunghi \${m.bracci[0]} celle.</p><button>Fallo ricrescere</button></main>
<script>const F=\${f},T=Math.max(...F.map(c=>c[2])),R=Math.max(...F.map(c=>Math.max(Math.abs(c[0]),Math.abs(c[1]),Math.abs(c[0]+c[1]))))+2,k=document.querySelector('canvas'),x=k.getContext('2d'),u=450/(R*1.74);F.sort((a,b)=>a[2]-b[2]);let i=0,da=0;
function cella(c){const X=450+u*1.732*(c[0]+c[1]/2),Y=450+u*1.5*c[1],e=c[2]/T;x.fillStyle='hsl('+(200+18*e)+' '+(70-25*e)+'% '+(97-30*e)+'%)';x.beginPath();for(let a=0;a<6;a++)x.lineTo(X+u*1.04*Math.sin(a*1.0472),Y+u*1.04*Math.cos(a*1.0472));x.fill()}
function giro(t){da||=t;const q=Math.min(1,(t-da)/7000)*T;while(i<F.length&&F[i][2]<=q)cella(F[i++]);if(i<F.length)requestAnimationFrame(giro)}
document.querySelector('button').onclick=()=>{x.clearRect(0,0,900,900);i=0;da=0;requestAnimationFrame(giro)};requestAnimationFrame(giro);</script></html>\`);
console.log('pagina pronta');
`;
export const COPIONI = {
  Nora: [(t) => usa('Write', { file_path: 'agenti/nora/regole.json', content: JSON.stringify(regole(Math.max(0, Math.min(100, Number(/umidità (\d{1,3})/.exec(t)?.[1] ?? 35)))), null, 2) }), dice('FINITO. Le regole sono in agenti/nora/regole.json: cambiando l\'umidità cambia la forma.')],
  Leo: [
    usa('Read', { file_path: 'agenti/nora/regole.json' }), usa('Write', { file_path: 'agenti/leo/simula.mjs', content: simula(false) }), usa('Esegui', { file_path: 'agenti/leo/simula.mjs' }),
    dice('FINITO. Il fiocco è cresciuto: misure in agenti/leo/misure.json.'),
  ],
  'Leo di nuovo': [
    usa('Write', { file_path: 'agenti/leo/simula.mjs', content: simula(true) }), usa('Esegui', { file_path: 'agenti/leo/simula.mjs' }),
    dice('FINITO. Avevo sbagliato due dei sei vicini di ogni cella. Corretto: in agenti/leo/misure.json i bracci sono tutti uguali.'),
  ],
  Mira: [
    usa('Read', { file_path: 'agenti/leo/misure.json' }), usa('Write', { file_path: 'agenti/mira/componi.mjs', content: PAGINA }), usa('Esegui', { file_path: 'agenti/mira/componi.mjs' }),
    dice('FINITO. La pagina è in agenti/mira/fiocco.html: si vede il fiocco crescere dal centro.'),
  ],
};
/** Il controllo misura: un cristallo di ghiaccio ha sei bracci uguali. */
export function giudica(p) {
  const file = p.slice(p.indexOf('I file veri'));
  if (/Compito di [^:]+: Far crescere/.test(p)) {
    if (!/"bracci"/.test(file)) return { va: false, perche: 'Manca misure.json: lo script non è stato eseguito.' };
    const { bracci } = leggiOggetto(file, '"bracci"');
    return bracci.every((b) => b === bracci[0]) ? { va: true, perche: `I sei bracci sono lunghi uguali, ${bracci[0]} celle: è un cristallo.` } : { va: false, perche: `I bracci non sono uguali: ${bracci.join(', ')} celle. Un fiocco di neve ha sei lati identici, quindi c'è un errore nei vicini.` };
  }
  return /\.(json|html)/.test(file) ? { va: true, perche: /: Mostrarlo/.test(p) ? 'La pagina c\'è e disegna le celle calcolate da Leo.' : 'Le regole ci sono e l\'umidità è quella chiesta.' } : { va: false, perche: 'Non trovo nessun file.' };
}
export const PAGINA_FINALE = 'agenti/mira/fiocco.html';
