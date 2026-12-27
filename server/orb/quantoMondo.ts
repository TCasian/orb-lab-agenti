import { guidaOggetti } from '../../src/mondo/modelli.ts';
import { SULL_ISOLA } from '../lavoro.ts';
import { soloChat } from '../config.ts';
import { chiedeAzione } from '../risveglio.ts';
import { LUOGHI, OGGETTI } from '../../src/mondo/catalogo.ts';

/**
 * Quanta isola entra nel contesto di un turno. I modelli gratuiti hanno poca attenzione: mentre si lavora
 * il mondo non deve occuparne nessuna.
 *   no     niente riga, niente strumento, niente istruzioni per costruire
 *   poco   una riga e lo strumento
 *   tutto  anche il formato degli oggetti 3D nella risposta: solo per i pulsanti che lanciano uno script, o quando
 *          gli oggetti sono proposte da approvare. Per il resto le istruzioni le dà lo strumento, a chi le chiede.
 */
export type QuantoMondo = 'no' | 'poco' | 'tutto';

// Parole che nei lavori veri vogliono dire altro: una libreria Python, uno studio di settore, una bottiglia da vendere.
const AMBIGUE = new Set(['studio', 'camera', 'cucina', 'laboratorio', 'salotto', 'biblioteca', 'libreria', 'tavolo', 'antenna', 'bacheca', 'banco', 'cassetta', 'bottiglia', 'macchina', 'pianta', 'letto', 'albero', 'prato', 'statua']);
const NOMI = [...new Set([...Object.values(OGGETTI), ...Object.values(LUOGHI)].map((v) => v.nome.toLowerCase().split(' ')[0]))].filter((n) => !AMBIGUE.has(n));
const DEL_MONDO = new RegExp(`(?<!\\p{L})(${NOMI.join('|')})(?!\\p{L})`, 'iu');
const DISEGNA = /(?<!\p{L})(3d|oggett[oi]|scultur[ae]|mobil[ei]|arred\p{L}*|costrui\p{L}*)(?!\p{L})/iu;
const DI_LAVORO = /(?<!\p{L})(file|script|codice|programma|python|javascript|html|css|json|csv|sito|web|pagin[ae]|browser|github|repo|cerca|ricerca|notizi[ae]|prezz[oi]|report|riassunto|test|progett[oi]|appunt[oi]|tabella|dati|mail|account)(?!\p{L})|\.(py|js|ts|html?|css|json|csv|md)\b/iu;

const PARLARE = /(?<!\p{L})(parla(re|te|ne)? con|parlatene|discut\p{L}*|mett\p{L}* d'accordo|consult\p{L}*|chied\p{L}* (a|ad|agli|al|alla|ai) (altri|collegh\p{L}*|agent[ei]|qualcuno))(?!\p{L})/iu;

/** `testo` è ciò che si chiede in questo turno: il messaggio, il passo del piano o la missione. `lavora`: c'è un incarico aperto. */
export function quantoMondo(detto: string, lavora = false, proposte = false, abitanti: string[] = []): QuantoMondo {
  // "Le notizie dal mondo" e "la salute" non sono l'isola.
  const testo = detto.replace(/(?<!\p{L})((dal|nel|del|al|il) mondo|salut\p{L}*)(?!\p{L})/giu, ' ');
  const lavoro = DI_LAVORO.test(testo), altri = () => PARLARE.test(testo) || abitanti.some((n) => new RegExp(`(?<!\\p{L})${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?!\\p{L})`, 'iu').test(testo));
  // In un progetto di sola chat lo strumento serve soltanto per scrivere a qualcuno.
  if (soloChat()) return altri() ? 'poco' : 'no';
  if (/(?<!\p{L})(oggetto|pulsante|bottone)(?!\p{L})/iu.test(testo) && /(?<!\p{L})(script|programma)(?!\p{L})/iu.test(testo)) return 'tutto';
  // Inventare un oggetto dell'isola è lavoro sull'isola, anche se dentro c'è uno script.
  if (!proposte && guidaOggetti(detto)) return 'poco';
  if (DISEGNA.test(testo) && !lavoro) return proposte ? 'tutto' : 'poco';
  if (SULL_ISOLA.test(testo) || DEL_MONDO.test(testo) || /(?<!\p{L})(oggetto|modello) 3d(?!\p{L})/iu.test(testo)) return proposte && DISEGNA.test(testo) ? 'tutto' : 'poco';
  // Per parlare con qualcuno lo strumento serve anche nel mezzo di un lavoro.
  if (altri()) return 'poco';
  return lavora || (lavoro && chiedeAzione(testo)) ? 'no' : 'poco';
}
