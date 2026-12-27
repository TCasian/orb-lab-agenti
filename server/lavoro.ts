import { guidaOggetti } from '../src/mondo/modelli.ts';
import fs from 'fs';
import { percorso } from './config.ts';

/**
 * Il lavoro in corso, tenuto dal server e non dalla testa del modello.
 *
 * I modelli gratuiti sanno fare bene UN passo; perdono il filo quando devono
 * ricordare il piano, capire a che punto sono e decidere se hanno finito. Qui
 * quelle tre cose le fa il programma: il modello vede solo il passo attuale, con
 * i pochi strumenti che servono, e un passo si chiude solo se c'è una prova.
 */
export const TIPI = ['ricerca', 'codice', 'web', 'scrittura'] as const;
export type Tipo = (typeof TIPI)[number];
export type Passo = {
  testo: string; tipo: Tipo; stato: 'da fare' | 'fatto' | 'saltato'; esito?: string;
  /** Risvegli spesi su questo passo. */
  turni: number;
  /** Strumenti con effetto riusciti durante il passo, in ordine. */
  prove: string[];
};
export type Lavoro = { obiettivo: string;
  /** Le parole esatte dell'Architetto: il riassunto del modello ne perde dei pezzi. */
  richiesta?: string; passi: Passo[]; inizio: string; fine?: string;
  /** Prima di chiudere l'ultimo passo Orb ha riletto l'obiettivo: i modelli deboli ne perdono dei pezzi già nel piano. */
  riletto?: boolean;
  /** Le è già stato chiesto di guardare la pagina: una volta basta, i modelli che vedono possono essere occupati. */
  guardato?: boolean };

const MAX_PASSI = 8;
const TROPPI_TURNI = 4;
const file = () => percorso('lavoro', 'ORB_LAVORO_FILE');

function tutti(): Record<string, Lavoro> { try { return JSON.parse(fs.readFileSync(file(), 'utf8')); } catch { return {}; } }
function salva(chi: string, l: Lavoro | null) {
  const t = tutti();
  if (l) t[chi] = l; else delete t[chi];
  fs.writeFileSync(file(), JSON.stringify(t, null, 2), 'utf8');
}

export const leggiLavori = () => tutti();
export const lavoroDi = (chi: string): Lavoro | null => { const l = Object.hasOwn(tutti(), chi) ? tutti()[chi] : null; return l && !l.fine ? l : null; };
export const passoAttuale = (chi: string): Passo | null => lavoroDi(chi)?.passi.find((p) => p.stato === 'da fare') ?? null;
export const svuotaLavori = () => fs.rmSync(file(), { force: true });

const tipoDi = (t: unknown, testo: string): Tipo => {
  if (TIPI.includes(t as Tipo)) return t as Tipo;
  if (/codic|script|program|python|\.py|bug|test|funzion/i.test(testo)) return 'codice';
  if (/cerca|ricerc|trova|confront|fonti|github/i.test(testo)) return 'ricerca';
  if (/sito|pagina|modulo|browser|clicc/i.test(testo)) return 'web';
  return 'scrittura';
};

const elenco = (l: Lavoro) => l.passi.map((p, i) => `${p.stato === 'fatto' ? '[x]' : p.stato === 'saltato' ? '[-]' : '[ ]'} ${i + 1}. ${p.testo}`).join('\n');

export function inizia(chi: string, obiettivo: string, passi: Array<{ testo: string; tipo?: string }>, richiesta = ''): string {
  const aperto = lavoroDi(chi);
  if (aperto) return `NON INIZIATO: hai già un lavoro aperto, "${aperto.obiettivo}". Finiscilo, o chiudilo con azione "abbandona".\n${elenco(aperto)}`;
  const buoni = passi.map((p) => ({ testo: String(p?.testo ?? '').trim().slice(0, 300), tipo: p?.tipo })).filter((p) => p.testo).slice(0, MAX_PASSI);
  if (!obiettivo.trim() || !buoni.length) return 'NON INIZIATO: servono "obiettivo" e almeno un passo in "passi", per esempio [{"testo":"Scrivi progetti/meteo/meteo.py che stampa la temperatura di Roma","tipo":"codice"}].';
  const l: Lavoro = { obiettivo: obiettivo.trim().slice(0, 300), ...(richiesta.trim() ? { richiesta: richiesta.trim().slice(0, 1500) } : {}), inizio: new Date().toISOString(), passi: buoni.map((p) => ({ testo: p.testo, tipo: tipoDi(p.tipo, p.testo), stato: 'da fare', turni: 0, prove: [] })) };
  salva(chi, l);
  return `Lavoro iniziato: "${l.obiettivo}".\n${elenco(l)}\n${l.richiesta ? `L'Architetto ha chiesto: "${l.richiesta}". Se manca un passo per qualcosa che ha chiesto, aggiungilo con azione "aggiungi".\n` : ''}Fai adesso il passo 1.`;
}

/** Lo chiamano gli strumenti quando riescono: è l'unica prova che conta. */
export function segnaProva(chi: string, prova: string) {
  const l = lavoroDi(chi);
  const p = l?.passi.find((x) => x.stato === 'da fare');
  if (!l || !p) return;
  p.prove = [...p.prove, prova].slice(-30);
  salva(chi, l);
}

/** Il passo in corso ha già tutte le prove? Gli strumenti lo ricordano al modello appena succede. */
export function promemoriaFatto(chi: string): string {
  const p = passoAttuale(chi);
  return p && p.prove.length && !mancanza(p) ? `\nSe con questo il passo "${p.testo.slice(0, 80)}" è completo, usa adesso Lavoro con azione "fatto".` : '';
}

/** Cosa manca perché il passo sia davvero fatto; null se è a posto. */
/** Un passo che si fa sull'isola: la prova è l'azione riuscita, non un file. */
export const SULL_ISOLA = /\b(isol[ae]|isolott[oi]|mondo|giardin\w*|stagno|fal[oò]|piazza|cavalletto|dipin\w*|panchin\w*|osservatorio|telescopio|salut\w*|biglietto|arred\w*)(?![\w])/i;
function mancanza(p: Passo): string | null {
  const ha = (re: RegExp) => p.prove.some((x) => re.test(x));
  const scritto = ha(/^scritto /);
  // Creare o incaricare un agente, e leggere i propri file, sono passi veri anche se non scrivono niente.
  if (SULL_ISOLA.test(p.testo) && ha(/^isola /)) return null;
  if (/\b(access[oi]|account|chiave)\b/i.test(p.testo) && ha(/^accesso /)) return null;
  if (/\bagent[ei]\b/i.test(p.testo) && ha(/^agente /)) return null;
  if (/\b(legg|rilegg|esamin)\w*/i.test(p.testo) && !/\b(web|internet|online|github|sit[oi])\b/i.test(p.testo) && ha(/^letto /)) return null;
  if (p.tipo === 'codice') {
    const ultimo = (re: RegExp) => p.prove.reduce((trovato, x, i) => (re.test(x) ? i : trovato), -1);
    const ultimoPy = ultimo(/^scritto .*\.(py|mjs|cjs|ts|go|rs|java|sh|ps1)$/);
    const eseguito = ultimo(/^eseguito ok$/);
    if (ultimoPy >= 0 && eseguito < ultimoPy) return 'hai scritto uno script ma dopo l\'ultima modifica non è mai stato eseguito senza errori. Lancialo con Esegui e controlla l\'output';
    if (!scritto && eseguito < 0 && !ha(/^(scaricato|pacchetti)/)) return 'non hai scritto né eseguito niente';
    return null;
  }
  if (p.tipo === 'ricerca') {
    if (!ha(/^(web|github|browser|scaricato|eseguito ok)/)) return 'non hai consultato nessuna fonte. Usa WebSearch, WebFetch o GitHub';
    return scritto ? null : 'non hai salvato ciò che hai trovato. Scrivilo in un file con Write, con gli indirizzi delle fonti';
  }
  if (p.tipo === 'web') return ha(/^(browser|guardato)/) ? null : 'non hai usato il browser';
  return scritto ? null : 'non hai scritto nessun file';
}

function avanza(chi: string, l: Lavoro, fatto: string): string {
  const prossimo = l.passi.findIndex((p) => p.stato === 'da fare');
  if (prossimo < 0) l.fine = new Date().toISOString();
  salva(chi, l);
  if (prossimo < 0) return `${fatto}\nLAVORO FINITO: "${l.obiettivo}".\n${elenco(l)}\nOra racconta all'Architetto il risultato e dove sono i file.`;
  return `${fatto}\nProssimo passo (${prossimo + 1} di ${l.passi.length}): ${l.passi[prossimo].testo}`;
}

export function chiudiPasso(chi: string, esito: string, saltato = false, controlli: { browser?: boolean; vista?: boolean; obiettivo?: boolean } = {}): string {
  const l = lavoroDi(chi);
  const p = l?.passi.find((x) => x.stato === 'da fare');
  if (!l || !p) return 'Non hai un lavoro aperto. Iniziane uno con azione "inizia".';
  if (saltato) {
    if (!esito.trim()) return 'NON SALTATO: scrivi in "nota" perché il passo non si può fare.';
  } else {
    const manca = mancanza(p);
    if (manca) return `NON ANCORA FATTO: ${manca}. Se è impossibile usa azione "salta" e spiega perché.`;
    // Ultimo passo di un sito: "i file ci sono" non vuol dire che la pagina funziona.
    const pagina = l.passi.flatMap((x) => x.prove).filter((x: string) => /^scritto .*\.html?$/.test(x)).at(-1)?.slice(8);
    const ultimo = l.passi.filter((x) => x.stato === 'da fare').length === 1;
    if (controlli.browser && ultimo && pagina && !p.prove.includes('browser apri')) return `NON ANCORA FATTO: non hai mai aperto la pagina finita. Usa Browser con azione "apri" e url "${pagina}", guarda se si vede tutto e se ci sono errori, poi chiudi il passo.`;
    if (controlli.vista && ultimo && pagina && !p.prove.includes('guardato') && !l.guardato) { l.guardato = true; salva(chi, l); return `NON ANCORA FATTO: non sai com'è venuta. Usa Guarda con percorso "${pagina}", correggi i difetti gravi, poi chiudi il passo.`; }
    if (controlli.obiettivo && ultimo && l.passi.length > 1 && !l.riletto) {
      l.riletto = true; salva(chi, l);
      return `ULTIMO CONTROLLO prima di finire. La richiesta era: "${l.richiesta ?? l.obiettivo}". Guarda parola per parola: hai fatto TUTTO, o manca qualcosa? Se manca, fallo ADESSO e provalo. Se c'è tutto, ripeti Lavoro "fatto".`;
    }
  }
  p.stato = saltato ? 'saltato' : 'fatto';
  p.esito = esito.trim().slice(0, 300);
  return avanza(chi, l, saltato ? 'Passo saltato.' : 'Passo fatto, con prova.');
}

/**
 * "Passo completato", detto a parole ma senza usare lo strumento: se le prove ci sono lo chiude il server.
 * Visto con un modello vero: tre risvegli di fila a ripetere che era fatto. Sull'ultimo passo prima le si fa rileggere l'obiettivo.
 */
export function chiudiSeDetto(chi: string, passo: Passo | null, detto: string, conBrowser = false): boolean {
  const l = lavoroDi(chi); const p = passoAttuale(chi);
  if (!l || !p || !passo || p.testo !== passo.testo || mancanza(p)) return false;
  if (!/\b(passo|script|file|pagina)\b[^.!?]{0,120}\b(completat|conclus|finit|fatt)[oa]\b|\bho (completato|finito|concluso)\b/i.test(detto) || /\bnon (è |ho )?(ancora )?(stat[oa] )?(completat|finit|fatt)/i.test(detto)) return false;
  // Sull'ultimo passo la prima volta non basta: al risveglio dopo rilegge l'obiettivo, e se conferma si chiude.
  if (l.passi.length > 1 && l.passi.filter((x) => x.stato === 'da fare').length === 1 && !l.riletto) { l.riletto = true; salva(chi, l); return false; }
  return !chiudiPasso(chi, detto, false, { browser: conBrowser }).startsWith('NON ');
}

export function aggiungiPasso(chi: string, testo: string, tipo?: string): string {
  const l = lavoroDi(chi);
  if (!l) return 'Non hai un lavoro aperto. Iniziane uno con azione "inizia".';
  if (!testo.trim()) return 'NON AGGIUNTO: scrivi il passo in "nota".';
  if (l.passi.filter((p) => p.stato === 'da fare').length >= MAX_PASSI) return 'NON AGGIUNTO: ci sono già troppi passi aperti. Finisci quelli.';
  l.passi.push({ testo: testo.trim().slice(0, 300), tipo: tipoDi(tipo, testo), stato: 'da fare', turni: 0, prove: [] });
  salva(chi, l);
  return `Aggiunto.\n${elenco(l)}`;
}

export function abbandona(chi: string, motivo: string): string {
  const l = lavoroDi(chi);
  if (!l) return 'Non hai un lavoro aperto.';
  salva(chi, null);
  return `Lavoro "${l.obiettivo}" chiuso${motivo.trim() ? `: ${motivo.trim().slice(0, 200)}` : ''}. I file restano.`;
}

/** Toglie il lavoro dalla vista, finito o no. */
export const togliLavoro = (chi: string) => salva(chi, null);

export const statoLavoro = (chi: string) => { const l = lavoroDi(chi); return l ? `"${l.obiettivo}"\n${elenco(l)}` : 'Nessun lavoro aperto.'; };

/** Un risveglio in più sul passo attuale: serve ad accorgersi di chi gira a vuoto. */
export function contaTurno(chi: string) {
  const l = lavoroDi(chi);
  const p = l?.passi.find((x) => x.stato === 'da fare');
  if (l && p) { p.turni++; salva(chi, l); }
}

const RICETTE: Record<Tipo, string> = {
  codice: 'Ricetta: 1) se esiste già un progetto che lo fa, cercalo con GitHub; 2) scrivi un file piccolo con Write; 3) lancialo con Esegui; 4) se dà errore leggi l\'ultima riga, correggi con Edit e rilancia (una pagina HTML invece si prova con Browser "apri", url = il suo percorso); 5) quando funziona, Lavoro "fatto".',
  ricerca: 'Ricetta: 1) WebSearch o GitHub con parole precise; 2) apri 1-3 risultati con WebFetch; 3) scrivi con Write i fatti trovati, con gli indirizzi; 4) Lavoro "fatto".',
  web: 'Ricetta: 1) Browser "apri"; (per una pagina tua, url = il suo percorso nella stanza); 2) leggi gli elementi; per i moduli usa "compila" con tutti i campi insieme; 3) se la pagina ha una ricerca o dei pulsanti provali davvero (scrivi, clicca) e controlla cosa cambia; 4) Lavoro "fatto".',
  scrittura: 'Ricetta: 1) leggi solo i file che ti servono; 2) scrivi il file completo con Write; 3) Lavoro "fatto".',
};

/** Il blocco che entra nel contesto: un solo passo, mai tutto il piano da rileggere. */
export function contestoLavoro(chi: string): string {
  const l = lavoroDi(chi);
  if (!l) return '';
  const i = l.passi.findIndex((p) => p.stato === 'da fare');
  if (i < 0) return '';
  const p = l.passi[i];
  const fatti = l.passi.slice(0, i).map((x) => `- ${x.testo.slice(0, 100)}${x.esito ? `: ${x.esito.slice(0, 160)}` : ''}${x.stato === 'saltato' ? ' (saltato)' : ''}`);
  return [
    `[Lavoro in corso] Obiettivo: ${l.obiettivo}`,
    fatti.length ? `Già fatto, non rifarlo:\n${fatti.join('\n')}` : '',
    `PASSO ATTUALE (${i + 1} di ${l.passi.length}, ${p.tipo}): ${p.testo}`,
    p.prove.length ? `In questo passo hai già: ${[...new Set(p.prove)].slice(-8).join(', ')}.` : '',
    // Le prove ci sono ma il passo è ancora aperto: di solito si è solo scordato di chiuderlo.
    mancanza(p) ? RICETTE[p.tipo] : l.riletto && i === l.passi.length - 1 ? `ULTIMO CONTROLLO. Confronta i file con la richiesta parola per parola: "${l.richiesta ?? l.obiettivo}". Se manca qualcosa fallo ORA e provalo. Se c'è tutto, la PRIMA cosa da fare è Lavoro "fatto".` : 'Le prove ci sono già. Se il passo è completo la PRIMA cosa da fare è Lavoro "fatto", senza rifare niente; poi vai al prossimo.',
    p.turni >= TROPPI_TURNI ? `ATTENZIONE: sei su questo passo da ${p.turni} turni. Quello che stai provando non funziona: cambia strada, fai una versione più semplice, oppure usa Lavoro "salta" spiegando perché.` : '',
  ].filter(Boolean).join('\n');
}

const SEMPRE = ['Read', 'Write', 'Append', 'Edit', 'Glob', 'Grep', 'Memoria', 'Lavoro', 'Guarda'];
const PER_TIPO: Record<Tipo, string[]> = {
  codice: ['Browser', 'Esegui', 'Pacchetti', 'GitHub', 'WebSearch', 'WebFetch'],
  ricerca: ['WebSearch', 'WebFetch', 'GitHub', 'Esegui'],
  web: ['Browser', 'Accessi', 'WebSearch', 'WebFetch'],
  scrittura: ['WebSearch', 'Browser'],
};
/** Gli strumenti da mostrare adesso: meno sono, meno un modello debole sbaglia scelta. `null` = tutti. */
export function strumentiPer(chi: string, disponibili: string[]): string[] | null {
  const p = passoAttuale(chi);
  if (!p) return null;
  const vuole = new Set([...SEMPRE, ...PER_TIPO[p.tipo], ...(/\bagent[ei]\b/i.test(p.testo) ? ['Agenti'] : []), /* chi inventa un oggetto dell'isola ne ha bisogno a ogni passo, anche se il passo parla solo dello script */ ...(SULL_ISOLA.test(p.testo) || /\bmondo\b|\bstanz[ae]\b/i.test(p.testo) || guidaOggetti(lavoroDi(chi)?.obiettivo ?? '') || SULL_ISOLA.test(lavoroDi(chi)?.obiettivo ?? '') ? ['Mondo'] : [])]);
  return disponibili.filter((n) => vuole.has(n));
}
