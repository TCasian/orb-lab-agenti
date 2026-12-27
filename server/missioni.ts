import { guidaOggetti } from '../src/mondo/modelli.ts';
import { abilitaInBreve } from './abilita.ts';
import fs from 'fs';
import { percorso } from './config.ts';
import { aggiungiEsito } from './approvazioni.ts';
import { scriviBoard } from './board.ts';
import { inBreve, segno, senzaSegno } from '../src/mondo/breve.ts';
import { detto as alGruppo, novita, voce } from './gruppo.ts';
import { legami, mondo } from './mondo.ts';
import { cartellaOspite, invitati, limiti, vecchioPonte } from './ospiti.ts';

/**
 * Le missioni dei Claude invitati.
 *
 * Un agente di Orb si sveglia da solo; un Claude no, risponde solo quando il suo ponte passa a chiedere.
 * Quindi qui non ci sono timer: il passo successivo aspetta, e parte quando il ponte bussa. Se il ponte è
 * spento la missione resta ferma dov'è, anche dopo un riavvio. Ogni passo costa messaggi all'account di
 * quel Claude, perciò c'è sempre un tetto; finito quello, o finiti i suoi messaggi, si ferma e lo dice.
 * Non passa mai da sola a un altro Claude.
 */
export type Missione = {
  testo: string; da: 'Orb' | 'Architetto' | 'Obiettivo' | 'Isola'; inizio: string; stato: 'al lavoro' | 'finita' | 'bloccata' | 'in pausa'; perche?: string;
  passi: Array<{ detto: string; file: string[]; mosse: number }>; max: number;
  /** Il passo consegnato, di cui si aspetta la risposta. */ inviato?: number; mosse: number; file: string[]; prossimo: number; persi: number; dubbi: number;
  /** Ferma perché si è spento chi la faceva: quando torna riprende da sola. */ dorme?: boolean;
};
export const PASSI = 8, PASSI_MAX = 30;
const FRA_PASSI_MS = 8_000, PERSO_MS = 6 * 60_000;
const FILE = () => percorso('missioni', 'ORB_MISSIONI_FILE');
const leggi = (): Record<string, Missione> => { try { return JSON.parse(fs.readFileSync(FILE(), 'utf8')); } catch { return {}; } };
const salva = (t: Record<string, Missione>) => fs.writeFileSync(FILE(), JSON.stringify(t, null, 2), 'utf8');
const cambia = (nome: string, f: (m: Missione) => void) => { const t = leggi(), m = Object.hasOwn(t, nome) ? t[nome] : undefined; if (m) { f(m); salva(t); } return m; };

export const missioneDi = (nome: string): Missione | undefined => { const t = leggi(); return Object.hasOwn(t, nome) ? t[nome] : undefined; };
/** Per la pagina: solo ciò che si guarda. */
export function missioneBreve(nome: string) {
  const m = missioneDi(nome); if (!m) return undefined;
  return { testo: m.da === 'Isola' ? 'Farsi casa: arredare la sua stanza e scrivere chi è.' : m.testo, stato: m.stato, perche: m.perche, passo: m.passi.length, max: m.max, ultimo: m.passi.at(-1)?.detto.slice(0, 700), file: [...new Set(m.passi.flatMap((p) => p.file))].slice(-12), pensa: Boolean(m.inviato) };
}

export function affidaClaude(nome: string, testo: string, da: Missione['da'], max = PASSI): string {
  const o = invitati().find((x) => x.nome === nome), t = leggi(), gia = missioneDi(nome); if (!o) return `NON AFFIDATO: ${nome} non è fra gli invitati.`;
  if (!testo.trim()) return 'NON AFFIDATO: scrivi la missione.';
  if (gia?.stato === 'al lavoro') return `NON AFFIDATO: ${nome} sta già lavorando a "${gia.testo.slice(0, 120)}", passo ${gia.passi.length + 1} di ${gia.max}.`;
  if (!o.ponte) return `NON AFFIDATO: il ponte di ${nome} è spento. L'Architetto deve accenderlo, poi riprova.`;
  t[nome] = { testo: testo.trim().slice(0, 6000), da, inizio: new Date().toISOString(), stato: 'al lavoro', passi: [], max: Math.max(1, Math.min(PASSI_MAX, Math.round(max) || PASSI)), mosse: 0, file: [], prossimo: 0, persi: 0, dubbi: 0 }; salva(t);
  if (da === 'Orb') voce('Orb', inBreve(testo, 260), { a: nome });
  mondo()?.racconta(nome, `Ha una missione: ${titolo({ da, testo }, 160)}`, 'evento');
  return `${nome} ha ricevuto la missione e la porta avanti un passo alla volta, al massimo ${t[nome].max}. ${vecchioPonte(nome) ? "Ha ancora il ponte vecchio: può lavorare sull'isola ma non scrivere file." : `I suoi file finiscono in ${cartellaOspite(nome)}/.`}${limiti(nome) ? ` ${limiti(nome)}.` : ''}`;
}
export function fermaMissione(nome: string, perche = "Fermata dall'Architetto."): string { const m = cambia(nome, (x) => { if (x.stato === 'al lavoro') { x.stato = 'in pausa'; x.dorme = false; x.perche = perche; x.inviato = undefined; } }); return m ? `${nome} si è fermato.` : `${nome} non ha una missione.`; }
export function riprendiMissione(nome: string, altri = PASSI): string {
  const o = invitati().find((x) => x.nome === nome); if (!missioneDi(nome)) return `${nome} non ha una missione.`; if (!o?.ponte) return `Il ponte di ${nome} è spento: accendilo, poi riprendi.`;
  cambia(nome, (m) => { m.stato = 'al lavoro'; m.dorme = false; m.perche = undefined; m.inviato = undefined; m.persi = m.dubbi = 0; m.prossimo = 0; m.max = Math.min(m.passi.length + Math.max(1, Math.min(PASSI_MAX, altri)), 200); }); return `${nome} riprende la missione.`;
}
/** Chi la faceva è tornato: un passo rimasto a metà si rifà, una missione addormentata riparte. Quelle fermate dall'Architetto no. */
export function svegliaMissione(nome: string) {
  const m = missioneDi(nome); if (!m || !(m.stato === 'al lavoro' ? m.inviato : m.stato === 'in pausa' && m.dorme)) return;
  cambia(nome, (x) => { x.stato = 'al lavoro'; x.perche = undefined; x.inviato = undefined; x.dorme = false; x.persi = 0; x.prossimo = 0; }); mondo()?.racconta(nome, `Riprende la missione da dov'era: ${m.testo.slice(0, 120)}`, 'evento');
}
export function dimenticaMissione(nome: string, nuovo?: string) { const t = leggi(); if (!Object.hasOwn(t, nome)) return; if (nuovo) t[nuovo] = t[nome]; delete t[nome]; salva(t); }

/** Il ponte ha bussato e non c'è posta: c'è un passo da fare? */
export function passoPer(nome: string): string | null {
  const m = missioneDi(nome), ora = Date.now(); if (!m || m.stato !== 'al lavoro' || ora < m.prossimo) return null;
  if (m.inviato) {
    if (ora - m.inviato < PERSO_MS) return null;
    // La risposta non è mai arrivata: la finestra è stata chiusa a metà, o la rete è caduta.
    if (m.persi >= 1) { chiudi(nome, 'in pausa', 'Due passi di fila non hanno avuto risposta. Controlla la finestra del ponte.', true); return null; }
  }
  cambia(nome, (x) => { if (x.inviato) x.persi++; x.inviato = ora; x.mosse = 0; x.file = []; });
  const n = m.passi.length + 1, file = [...new Set(m.passi.flatMap((p) => p.file))], fatti = m.passi.slice(-4).map((p, i, l) => `${m.passi.length - l.length + i + 1}. ${p.detto.replace(/\s+/g, ' ').slice(0, i === l.length - 1 ? 900 : 260)}`);
  const conFile = !vecchioPonte(nome);
  return [
    `[MISSIONE, passo ${n} di ${m.max}. Te l'ha data ${m.da === 'Orb' ? 'Orb' : m.da === 'Obiettivo' ? 'il gruppo' : m.da === 'Isola' ? "l'isola, per il tuo arrivo" : "l'Architetto"}]`, m.testo, guidaOggetti(m.testo), '',
    fatti.length ? `Cosa hai già fatto:\n${fatti.join('\n')}` : 'È il primo passo.',
    file.length ? `File tuoi: ${file.slice(-12).join(', ')}` : '',
    inGruppo(m) ? novita(nome) : '',
    abilitaInBreve(),
    m.dubbi ? 'ATTENZIONE: hai detto di aver finito, ma non risulta che tu abbia fatto niente con gli strumenti. Fallo davvero adesso.' : '',
    `Fai ORA un passo concreto con ${conFile ? 'i tuoi strumenti' : 'lo strumento "isola"'}, poi fermati: al resto pensi nei prossimi passi. ${conFile ? 'Ciò che scopri o produci scrivilo in un file: è quello che resta agli altri. ' : ''}${n === m.max ? "È l'ultimo passo: chiudi con ciò che hai." : ''}`,
    'Rispondi così: una prima frase con il risultato, poi solo i dettagli che servono, poche righe. Niente premesse su cosa stai per fare. La prima parola è FINITO solo se la missione è tutta compiuta, ' + (inGruppo(m) ? "BLOCCATO solo se senza una risposta dell'Architetto non puoi consegnare niente: se ti serve un dato ma puoi andare avanti, chiedilo in una riga «@Architetto: ...» e continua." : 'BLOCCATO se ti serve qualcosa da una persona.'),
  ].filter((x, i) => x || i === 2).join('\n');
}
/** Uno strumento usato con successo durante il passo: è la prova che conta. */
export function mossa(nome: string, file?: string) { if (missioneDi(nome)?.inviato) cambia(nome, (m) => { m.mosse++; if (file && !m.file.includes(file)) m.file.push(file); }); }

export function rispostaPasso(nome: string, detto: string, errore = false): void {
  const m = missioneDi(nome); if (!m || m.stato !== 'al lavoro') return;
  if (errore) { chiudi(nome, 'in pausa', detto.slice(0, 300), true); return; }
  const finito = segno(detto, 'FINITO'), bloccato = !finito && segno(detto, 'BLOCCATO'), fatto = m.mosse > 0 || m.passi.some((p) => p.mosse > 0);
  cambia(nome, (x) => { x.passi.push({ detto: detto.trim().slice(0, 4000), file: x.file, mosse: x.mosse }); x.inviato = undefined; x.persi = 0; x.prossimo = Date.now() + FRA_PASSI_MS; x.dubbi = finito && !fatto ? x.dubbi + 1 : 0; });
  if (inGruppo(m)) alGruppo(nome, detto, titolo(m), [...new Set([...m.passi.flatMap((p) => p.file), ...m.file])]);
  if (m.da !== 'Isola') scriviBoard(nome, `[missione, passo ${m.passi.length + 1}] ${detto}`);
  const ultimo = (finito && (fatto || m.dubbi >= 1)) || bloccato || m.passi.length + 1 >= m.max;
  // Chi ha dato la missione legge in chat ogni passo; l'ultimo arriva con il resoconto.
  if (!ultimo && (m.da === 'Architetto' || m.da === 'Isola')) mondo()?.scriviGli(nome, `Passo ${m.passi.length + 1} di ${m.max}. ${detto.trim().slice(0, 3000)}`);
  if (finito && (fatto || m.dubbi >= 1)) chiudi(nome, fatto ? 'finita' : 'bloccata', fatto ? undefined : 'Dice di aver finito, ma non ha usato nessuno strumento.');
  else if (bloccato) chiudi(nome, 'bloccata', senzaSegno(detto).slice(0, 300));
  else if (m.passi.length + 1 >= m.max) chiudi(nome, 'in pausa', `Ha usato tutti i ${m.max} passi senza finire. Puoi farlo continuare.`);
}
/** Il compito d'arrivo è lungo e uguale per tutti: a leggerlo basta il nome. */
const titolo = (m: Pick<Missione, 'da' | 'testo'>, n = 120) => (m.da === 'Isola' ? 'farsi casa' : (/IL TUO COMPITO: (.+)/.exec(m.testo)?.[1] ?? m.testo).trim().slice(0, n));
/** Chi lavora per Orb o per l'obiettivo sa degli altri e può scrivergli. */
const inGruppo = (m: Missione) => m.da === 'Obiettivo' || m.da === 'Orb';
/** La missione si ferma, per qualunque motivo: chi l'ha data lo viene a sapere. */
function chiudi(nome: string, stato: Missione['stato'], perche?: string, dorme = false) {
  const m = cambia(nome, (x) => { x.stato = stato; x.perche = perche; x.inviato = undefined; x.dorme = dorme; }); if (!m) return;
  if (stato === 'finita') legami.annota(nome, `ho finito "${titolo(m, 110)}"`);
  const file = [...new Set(m.passi.flatMap((p) => p.file))], ultimo = senzaSegno(m.passi.at(-1)?.detto ?? ''), testo = `${stato === 'finita' ? 'Missione finita' : stato === 'bloccata' ? 'Sono bloccato' : 'Missione in pausa'} (${m.passi.length} passi): «${titolo(m)}».\n${stato === 'finita' ? ultimo : [perche, ultimo && ultimo !== perche ? `Ultimo passo: ${ultimo}` : ''].filter(Boolean).join('\n')}${file.length ? `\n\nFile: ${file.join(', ')}` : ''}`;
  if (m.da === 'Architetto' || m.da === 'Isola') mondo()?.scriviGli(nome, testo); else if (m.da === 'Orb') aggiungiEsito(`${nome}. ${testo.slice(0, 1600)}\nControlla prima di fidarti.`);
  mondo()?.racconta(nome, stato === 'finita' ? `Ha finito la missione: ${titolo(m)}` : `Missione ferma: ${titolo(m)}`, 'evento');
}
