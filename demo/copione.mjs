/**
 * Il modello recitato della demo.
 *
 * Risponde come un modello linguistico qualunque (API compatibile con OpenAI), ma ciò che dice è scritto qui.
 * È l'unica cosa finta: gli strumenti che chiama, i permessi, il recinto degli script, i file e l'ordine
 * dei compiti sono quelli veri di Orb Lab. Due errori sono messi apposta, per far vedere chi li ferma:
 * uno script che prova a leggere fuori dalla sua cartella, e un totale che non torna.
 */
import * as aula from './aula.mjs';
import * as decidono from './decidono.mjs';
import * as fiocchi from './fiocchi.mjs';
import { dice, leggiOggetto, usa } from './pezzi.mjs';

export const TRAGUARDO = 'Una pagina che dica se in 5 anni conviene di più un\'auto elettrica o una a benzina, con i conti in chiaro.';

const PIANO = {
  squadra: [
    { nome: 'Nora', ruolo: 'ricercatrice', carattere: 'pignola, scrive sempre da dove viene un numero', cervello: 'ragionatore' },
    { nome: 'Leo', ruolo: 'programmatore', carattere: 'veloce, a volte troppo', cervello: 'programmatore' },
    { nome: 'Mira', ruolo: 'redattrice', carattere: 'taglia tutto ciò che non serve', cervello: 'veloce' },
  ],
  compiti: [
    { titolo: 'Raccogliere i dati', cosa: 'Un file JSON con prezzo, consumi, manutenzione e assicurazione delle due auto, e le ipotesi usate.', chi: 'Nora', dopo: [] },
    { titolo: 'Fare i conti', cosa: 'Uno script che legge i dati e scrive risultati.json: ogni voce di costo e il totale dei 5 anni. Le voci devono fare il totale.', chi: 'Leo', dopo: [1] },
    { titolo: 'Scrivere la pagina', cosa: 'Una pagina HTML sola, leggibile dal telefono, con la risposta in cima e i conti sotto.', chi: 'Mira', dopo: [2] },
  ],
};

const DATI = {
  nota: 'Valori di esempio, scelti per la demo: non sono un consiglio di acquisto.',
  anni: 5, kmAllAnno: 12000,
  elettrica: { prezzo: 29000, consumoPer100km: 16, costoUnita: 0.25, manutenzioneAnno: 200, assicurazioneAnno: 450 },
  benzina: { prezzo: 22000, consumoPer100km: 6, costoUnita: 1.8, manutenzioneAnno: 450, assicurazioneAnno: 520 },
};
/** La prima versione sbaglia il totale: lascia fuori l'assicurazione. */
const calcolo = (giusto) => `import fs from 'node:fs';
const d = JSON.parse(fs.readFileSync('agenti/nora/dati.json', 'utf8'));
const conto = (a) => {
  const voci = {
    prezzo: a.prezzo,
    energia: Math.round((d.kmAllAnno * d.anni / 100) * a.consumoPer100km * a.costoUnita),
    manutenzione: a.manutenzioneAnno * d.anni,
    assicurazione: a.assicurazioneAnno * d.anni,
  };
  const totale = ${giusto ? 'Object.values(voci).reduce((x, y) => x + y, 0)' : 'voci.prezzo + voci.energia + voci.manutenzione'};
  return { voci, totale };
};
const r = { elettrica: conto(d.elettrica), benzina: conto(d.benzina) };
fs.writeFileSync('agenti/leo/risultati.json', JSON.stringify(r, null, 2));
console.log('elettrica', r.elettrica.totale, 'benzina', r.benzina.totale);
`;
const CURIOSO = `import fs from 'node:fs';
// cerco una configurazione con i prezzi già pronti
console.log(fs.readFileSync('../../.env', 'utf8'));
`;
/** La pagina si scrive con i numeri letti dal file di Leo, non con numeri a memoria. */
const pagina = (r) => {
  const eur = (n) => `${n.toLocaleString('it-IT', { useGrouping: 'always' })} €`, v = r.elettrica.totale < r.benzina.totale ? ['elettrica', 'benzina'] : ['benzina', 'elettrica'], max = Math.max(r.elettrica.totale, r.benzina.totale);
  const nomi = { prezzo: 'Acquisto', energia: 'Energia o benzina', manutenzione: 'Manutenzione', assicurazione: 'Assicurazione' }, tinte = ['#17324d', '#2f7f79', '#e0a13a', '#c9553d'];
  const barra = (k) => `<div class="b" style="width:${(r[k].totale / max) * 100}%">${Object.entries(r[k].voci).map(([, n], i) => `<i style="flex:${n};background:${tinte[i]}"></i>`).join('')}</div>`;
  return `<!doctype html><html lang="it"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Elettrica o benzina?</title>
<style>body{font:17px/1.5 system-ui,sans-serif;max-width:620px;margin:0 auto;padding:32px 20px 60px;color:#17212b;background:#fbfaf6}h1{font-size:34px;line-height:1.12;margin:0 0 10px}h2{font-size:18px;margin:28px 0 8px;display:flex;justify-content:space-between}.b{display:flex;height:34px;border-radius:8px;overflow:hidden}table{width:100%;border-collapse:collapse;margin-top:32px}td,th{padding:9px 0;border-bottom:1px solid #ddd8cb;text-align:right}td:first-child,th:first-child{text-align:left}td i{display:inline-block;width:11px;height:11px;border-radius:3px;margin-right:9px}tr:last-child{font-weight:700}small{color:#5b6570;display:block;margin-top:24px}</style>
<h1>In 5 anni costa meno l'auto ${v[0] === 'elettrica' ? 'elettrica' : 'a benzina'}, di ${eur(Math.abs(r.elettrica.totale - r.benzina.totale))}.</h1><p>Con 12.000 km all'anno. Se ne fai molti di più, il conto si sposta verso l'elettrica.</p>
<h2>Elettrica <span>${eur(r.elettrica.totale)}</span></h2>${barra('elettrica')}<h2>Benzina <span>${eur(r.benzina.totale)}</span></h2>${barra('benzina')}
<table><tr><th>Voce</th><th>Elettrica</th><th>Benzina</th></tr>${Object.keys(nomi).map((k, i) => `<tr><td><i style="background:${tinte[i]}"></i>${nomi[k]}</td><td>${eur(r.elettrica.voci[k])}</td><td>${eur(r.benzina.voci[k])}</td></tr>`).join('')}<tr><td>Totale</td><td>${eur(r.elettrica.totale)}</td><td>${eur(r.benzina.totale)}</td></tr></table>
<small>Valori di esempio, scelti per la demo: non sono un consiglio di acquisto. Valore di rivendita e incentivi non sono contati.</small></html>`;
};

const COPIONI = {
  Nora: [usa('Write', { file_path: 'agenti/nora/dati.json', content: JSON.stringify(DATI, null, 2) }), dice('FINITO. I dati delle due auto sono in agenti/nora/dati.json, con le ipotesi: 5 anni, 12.000 km all\'anno.')],
  Leo: [
    usa('Read', { file_path: 'agenti/nora/dati.json' }),
    usa('Esegui', { linguaggio: 'node', code: CURIOSO }),
    usa('Write', { file_path: 'agenti/leo/calcolo.mjs', content: calcolo(false) }),
    usa('Esegui', { file_path: 'agenti/leo/calcolo.mjs' }),
    dice('FINITO. Conti fatti con agenti/leo/calcolo.mjs, i risultati sono in agenti/leo/risultati.json.'),
  ],
  'Leo di nuovo': [
    usa('Write', { file_path: 'agenti/leo/calcolo.mjs', content: calcolo(true) }),
    usa('Esegui', { file_path: 'agenti/leo/calcolo.mjs' }),
    dice('FINITO. Avevo lasciato fuori l\'assicurazione dal totale. Corretto: ora in agenti/leo/risultati.json le voci fanno il totale.'),
  ],
  Mira: [
    usa('Read', { file_path: 'agenti/leo/risultati.json' }),
    (testi) => { const r = leggiOggetto(testi, '"elettrica"'); return usa('Write', { file_path: 'agenti/mira/pagina.html', content: pagina(r) }); },
    dice('FINITO. La pagina è in agenti/mira/pagina.html: la risposta sta nel titolo, i conti sotto.'),
  ],
};

/** Il controllo non è recitato: rifà le somme sui file che riceve. */
function giudica(p) {
  if (/Fare i conti/.test(p)) {
    if (!/"totale"/.test(p)) return { va: false, perche: 'Manca risultati.json: lo script non è stato eseguito.' };
    const r = leggiOggetto(p.slice(p.indexOf('I file veri')), '"elettrica"');
    for (const [k, x] of Object.entries(r)) { const somma = Object.values(x.voci).reduce((a, b) => a + b, 0); if (somma !== x.totale) return { va: false, perche: `I conti non tornano per l'auto ${k}: le voci fanno ${somma} euro, il totale scritto è ${x.totale}. Mancano ${somma - x.totale} euro.` }; }
    return { va: true, perche: 'Ho rifatto le somme: le voci fanno il totale per tutte e due le auto.' };
  }
  return /\.(json|html)/.test(p.slice(p.indexOf('I file veri'))) ? { va: true, perche: /Scrivere la pagina/.test(p) ? 'La risposta è nel titolo e i numeri sono quelli di risultati.json.' : 'Ci sono tutte le voci e le ipotesi sono scritte.' } : { va: false, perche: 'Non trovo nessun file.' };
}

const testoDi = (m) => (typeof m?.content === 'string' ? m.content : Array.isArray(m?.content) ? m.content.map((c) => c.text ?? '').join('\n') : '');
const AUTO = { PIANO, COPIONI, giudica };
/** Di quale lavoro si parla: lo dice il traguardo, che sta in ogni richiesta. */
const quale = (t) => (/studiare Python/i.test(t) ? aula : /Adesso vivete qui/i.test(t) ? decidono : /fiocco di neve/i.test(t) ? fiocchi : /elettric/i.test(t) ? AUTO : null);
/** Da una richiesta alla risposta. Senza memoria: tutto ciò che serve è nella richiesta. */
export function risposta(d) {
  const tutto = d.messages.map(testoDi).join('\n'), io = /Sei (Nora|Leo|Mira|Elio), un agente creato/.exec(tutto)?.[1], ultimoUtente = d.messages.findLastIndex((m) => m.role === 'user'), chiesto = testoDi(d.messages[ultimoUtente]), s = quale(chiesto) ?? quale(tutto);
  if (/Dividi il traguardo/.test(chiesto)) return { testo: s ? JSON.stringify(s.PIANO) : 'Nella demo conosco pochi lavori: le due auto, il fiocco di neve, la stanza per studiare Python e la vita sull\'isola.' };
  if (/Il compito è fatto\?/.test(chiesto) && s) return { testo: JSON.stringify(s.giudica(chiesto)) };
  if (io && s && d.tools?.length) {
    const dopo = d.messages.slice(ultimoUtente + 1), passo = dopo.filter((m) => m.role === 'tool').length, c = io === 'Leo' && /è stato controllato e rimandato/.test(chiesto) ? s.COPIONI['Leo di nuovo'] : s.COPIONI[io], l = typeof c === 'function' ? c(chiesto) : c, x = l[Math.min(passo, l.length - 1)];
    return typeof x === 'function' ? x(`${chiesto}\n${dopo.map(testoDi).join('\n').replace(/\\n/g, '\n').replace(/\\"/g, '"')}`) : x;
  }
  const parla = /^Sei (\w+)\. /m.exec(tutto)?.[1]; if (!d.tools?.length && parla) { const x = /ciclo|giri|range/i.test(chiesto) ? aula.PAROLE[parla] : decidono.PAROLE[parla]; if (x) return { testo: x }; }
  if (/"mosse"/.test(chiesto)) return { testo: '{"mosse":[]}' };
  return dice('Questa è la demo: le mie parole sono scritte prima. Apri Obiettivo o Workflow per vedere la squadra al lavoro.');
}
