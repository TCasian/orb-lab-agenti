import fs from 'fs';
import { cartellaLog } from './config.ts';
import pathMod from 'path';

/**
 * Il messaggio con cui Orb si risveglia.
 *
 * Prima era solo "Ti risvegli dopo 120 secondi": il 22 dicembre 2026 ha costruito
 * un totem e poi ha dormito quattro turni di fila dicendo "niente da fare", con due
 * passi scritti da lei stessa ancora aperti in vault/progetti.md. Qui le si ricorda
 * ciò che ha scritto lei; dopo due turni a vuoto le si chiede un passo concreto.
 * Quale, lo sceglie lei.
 */

const TITOLO_PASSI = /prossim[ie] (pass|azion)|da fare|in sospeso|to ?do/i;
const FATTO = /^\[x\]|^~~|^✅|\b(fatto|fatta|completat[oa]|conclus[oa])\b/i;

/** I passi ancora aperti che Orb ha elencato nel suo file dei progetti. */
export function passiInSospeso(progetti: string): string[] {
  const passi: string[] = [];
  let dentro = false;
  for (const riga of progetti.split(/\r?\n/)) {
    if (/^\s*(#{1,6}\s|\*\*[^*]+\*\*:?\s*$)/.test(riga)) { dentro = TITOLO_PASSI.test(riga); continue; }
    const voce = dentro && riga.match(/^\s*(?:[-*]|\d+[.)])\s+(.+)/);
    if (!voce || FATTO.test(voce[1].trim())) continue;
    passi.push(voce[1].replace(/^\[ \]\s*/, '').trim().slice(0, 140));
  }
  return passi.slice(0, 4);
}

const SOLO_LETTURA = new Set(['Read', 'Glob', 'Grep', 'LS', 'CercaMemoria', 'AgentiElenco', 'AccessiElenco', 'Lavoro', 'MondoGuarda']);
const NON_FA_NULLA = new Set(['none', 'sleep', 'lamp', 'read']);

/** Se il prossimo passo del turno deve essere uno strumento. */
export function deveAgire(passo: number, vuoti: number, usati: Array<{ tool?: string }>): boolean {
  if (vuoti < 1) return false;
  if (passo === 0) return true;
  return vuoti >= 2 && passo < 6 && usati.every((e) => SOLO_LETTURA.has(String(e.tool)));
}

/**
 * L'Architetto sta chiedendo di fare qualcosa, o sta solo parlando?
 * Serve perché i modelli deboli rispondono "eseguo" e chiudono il turno senza toccare uno strumento.
 */
export function chiedeAzione(testo: string): boolean {
  const t = testo.replace(/@[\p{L}\p{N}_-]+[\s,:]*/gu, '').trim().toLowerCase();
  if (/^(come|perch[eéè]|cosa|cos['’]|che cos|quando|chi|quale|spiegami|secondo te)\b/.test(t)) return false;
  // Detto a più persone, o come incarico: "andate e costruite", "il vostro compito è cercare", "dovete provare".
  if (/(^|[,.;:(!?]\s*|\b(e|poi|ora|adesso|ok|ciao|tutti|ragazzi|dai|quindi|invece|prima|non solo|orb)\s+)(andate|fate|create|costruite(vi)?|cercate|scrivete|trovate|leggete|provate|usate|preparate|esplorate|lavorate|iniziate|cominciate|continuate|procedete|finite|completate|aprite|salvate|controllate|verificate|analizzate|correggete|scaricate|aggiungete|sistemate|mettete(vi)?|organizzatevi|coordinatevi|aiutate(vi)?|chiedete|esplora|prova a|metti|vacci|andateci)(?=$|[\s,.;:!?)])/.test(t)) return true;
  if (/\b((il|la) (tuo|vostro|tua|vostra) (compito|obiettivo|lavoro|missione) (è|e'|sarà)|dev[ei]|dovete|dovresti|dovreste|puoi|potete|potresti|potreste|voglio che|vorrei che|bisogna|occupa(ti|tevi) di|(ti|vi) chiedo di)\s+(?!essere\b|sapere\b|avere\b|stare\b|dire\b|spiegare\b|raccontare\b)((prima|subito|solo|anche|ora|sempre|andare a|provare a)\s+)?[a-zà-ù]+(are|ere|ire|rre)(l[oaie]|gli|mi|ci|ne|vi|ti)?(?![a-zà-ù])/.test(t)) return true;
  return /(^|[\s,.;:(])(crea|fai|fammi|parla(ci|gli|le)? (con|a)|parlate|coordina(ti|li|tevi)?|chiedi(gli|le)?|digli|dille|avvisa(li|lo|la)?|sblocca(li|lo|la)?|aiuta(li|lo|la)?|organizza(li|ti)?|risolvi|procedi|continua|prosegui|inizia|comincia|completa|finisci|vai avanti|compila|invia|apri|usa|stampa|scrivi|riscrivi|scarica|cerca|ricerca|lancia|esegui|salva|installa|trova|correggi|modifica|aggiungi|analizza|leggi|rileggi|controlla|verifica|costruisci|prepara|riassumi|testa|calcola|converti|confronta|traduci|vai (su|nel|nella|al|alla)|dammi (il|la|i|le) (prezzo|quotazione|notizi|meteo)|sistema (il|la|lo|i|gli|le|quest))(?=$|[\s,.;:!?)])/.test(t);
}

/** La risposta annuncia qualcosa che non è successo ("lancio i test e ti aggiorno") o che manca ("ecco come funziona, in tre righe."). */
export function promette(detto: string): boolean {
  const t = detto.trim().toLowerCase();
  return /\b(ti aggiorno|ti faccio sapere|resta in attesa|in attesa (di|del)|procedo|a breve|dimmi se vuoi|se vuoi (che )?(proced|continu|lo esegu|inizi)\w*|attendo (istruzioni|conferma|il tuo)|passo ora al|sto (ancora )?\w+[aei]ndo|appena (ho|sono|i |il |la |finisc|termin)|prima devo|devo (coordinarmi|parlare|chiedere|contattare|avvisare|sentire)|(parler|contatter|coordiner|chieder|scriver|controller|verificher|sbloccher|risolver|avviser|provveder|proceder)[oòó](?![a-zà-ù])|far[òó](?![a-zà-ù])|(ora|adesso|poi|quindi) (lancio|eseguo|apro|creo|scrivo|scarico|cerco|leggo|controllo|verifico|salvo|passo)|(lancio|eseguo) (i|il|lo|la|gli) (test|script|codice)|creo (i|il|lo|la|due|tre) file)(?![a-zà-ù])/.test(t)
    || /\becco\b[^:\n]{0,90}[.:…]?$/.test(t);
}

type Turno = { t?: string; interrotto?: boolean; last?: string; reply?: { action?: { type?: string }; actions?: Array<{ type?: string }> }; web?: Array<{ tool?: string; input?: string; path?: string }> };

/** Quanti risvegli di fila, gli ultimi, sono passati senza fare nulla di concreto. */
export function turniAVuoto(turni: Turno[]): number {
  let n = 0, isola = 0;
  for (const t of [...turni].reverse()) {
    if (!String(t.last ?? '').startsWith('[TICK]')) break;
    const azioni = [...(Array.isArray(t.reply?.actions) ? t.reply.actions : []), ...(t.reply?.action ? [t.reply.action] : [])];
    if (azioni.some((a) => !NON_FA_NULLA.has(String(a?.type ?? 'none')))) break;
    const fatti = (t.web ?? []).filter((w) => !SOLO_LETTURA.has(String(w.tool)));
    // Vivere sull'isola va bene, ma dopo tre risvegli di soli giochi serve anche altro.
    if (fatti.some((w) => w.tool !== 'Mondo')) break;
    if (fatti.length) isola++; else n++;
  }
  return isola > 0 && isola <= 3 ? 0 : n + isola;
}

export function messaggioRisveglio(base: string, passi: string[], vuoti: number): string {
  const righe = [base];
  if (passi.length) righe.push(`In vault/progetti.md hai lasciato aperti questi passi: ${passi.map((p, i) => `${i + 1}) ${p}`).join(' ')} Se uno è già fatto, segnalo come fatto nel file.`);
  // Super tende a chiudere il turno con "leggo i file" senza averli letti.
  if (vuoti >= 1) righe.push('Il turno finisce quando rispondi: quello che annunci e non fai va perso. Se vuoi leggere, scrivere o provare qualcosa, usa gli strumenti prima di rispondere.');
  if (vuoti >= 2) {
    righe.push(`Negli ultimi ${vuoti} turni non hai fatto nulla di concreto. Adesso ${passi.length ? 'porta avanti uno di quei passi, o un\'idea nuova che ti interessa di più' : 'scegli un progetto nuovo che ti interessa e scrivilo in vault/progetti.md'}: decidi tu quale, ma fanne un pezzo in questo turno con gli strumenti e lascia il risultato in un file. Arredare o misurare la stanza non conta. Se aspetti una risposta dell'Architetto, intanto lavora ad altro.`);
  }
  return righe.join('\n');
}

/** Gli ultimi turni dal registro. Un reset lo svuota, quindi si riparte da zero anche qui. */
function ultimiTurni(cartella: string, quanti = 12): Turno[] {
  if (!fs.existsSync(cartella)) return [];
  const file = fs.readdirSync(cartella).filter((f) => /^orb-\d{4}-\d\d-\d\d\.jsonl$/.test(f)).sort().slice(-2);
  return file.flatMap((f) => fs.readFileSync(pathMod.join(cartella, f), 'utf8').split('\n').filter(Boolean).slice(-quanti))
    .slice(-quanti).flatMap((r) => { try { return [JSON.parse(r)]; } catch { return []; } });
}

/**
 * Gli ultimi turni con ciò che è successo davvero, dal registro. La cronologia tiene solo le parole:
 * a "a che punto eri?" Orb rispondeva di non aver compilato un modulo che aveva compilato.
 */
export function ultimeAzioni(logs = cartellaLog()): string {
  try {
    const righe = ultimiTurni(logs, 4).map((t) => {
      const fatte = (t.web ?? []).slice(-14).map((w) => {
        const [cosa, ...resto] = String(w.input ?? '').split('\n');
        const esito = w.tool === 'Browser' ? resto.find((r) => r.trim()) ?? '' : '';
        return `${w.tool} ${w.path ?? cosa.slice(0, 80)}${esito ? ` => ${esito.slice(0, 110)}` : ''}`;
      });
      return `- ${String(t.t ?? '').slice(11, 16)} UTC, richiesta "${String(t.last ?? '').slice(0, 90)}"${t.interrotto ? ' (FERMATA a metà)' : ''}: ${fatte.join('; ') || 'nessuno strumento usato'}`;
    });
    return righe.length ? `[Cosa hai fatto davvero negli ultimi turni, dal registro]\n${righe.join('\n')}` : '';
  } catch { return ''; }
}

/** Completa un "[TICK] …" leggendo stanza e registro. Se qualcosa va storto resta il messaggio semplice. */
export function risveglio(base: string, stanza: string, logs = cartellaLog()): { testo: string; vuoti: number } {
  try {
    const f = pathMod.join(stanza, 'vault', 'progetti.md');
    const vuoti = turniAVuoto(ultimiTurni(logs));
    return { testo: messaggioRisveglio(base, fs.existsSync(f) ? passiInSospeso(fs.readFileSync(f, 'utf8')) : [], vuoti), vuoti };
  } catch { return { testo: base, vuoti: 0 }; }
}
