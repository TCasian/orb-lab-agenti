/** Ciò che fanno gli agenti, detto come lo direbbe una persona. */
export type Genere = 'scrive' | 'legge' | 'esegue' | 'cerca' | 'naviga' | 'isola' | 'squadra' | 'pensa' | 'parla' | 'chiede' | 'evento' | 'accesso';
type Uso = { cosa: string; azione?: string; su?: string[]; testo?: string; a?: string; ok?: boolean };
const nomeFile = (p = '') => p.split('/').slice(-2).join('/'), corto = (t = '', n = 90) => { const s = t.replace(/\s+/g, ' ').trim(); return s.length > n ? `${s.slice(0, n - 1)}…` : s; };
const MONDO: Record<string, string> = { costruisci: 'costruisce', vai: 'va in', usa: 'usa', guarda: 'si guarda intorno', sposta: 'sposta', togli: 'toglie', disegna: 'disegna', catalogo: 'sfoglia il catalogo', forme: 'studia come si disegna' };
const BROWSER: Record<string, string> = { apri: 'apre', clicca: 'clicca su', scrivi: 'scrive in', leggi: 'legge la pagina', scorri: 'scorre la pagina', foto: 'fotografa la pagina', indietro: 'torna indietro', chiudi: 'chiude il browser', guarda: 'guarda la pagina', premi: 'preme' };
const LAVORO: Record<string, string> = { inizia: 'si fa un piano', fatto: 'chiude un passo', salta: 'salta un passo', aggiungi: 'aggiunge un passo', abbandona: 'lascia perdere il lavoro', stato: 'rilegge il piano' };
export function VOCI_AZIONI(r: Uso): { genere: Genere; frase: string } | null {
  const s = (r.su ?? []).map((x) => x.trim()).filter(Boolean), uno = s[0] ?? '', a = r.azione ?? '';
  switch (r.cosa) {
    case 'Write': return { genere: 'scrive', frase: `scrive ${nomeFile(uno)}` };
    case 'Append': return { genere: 'scrive', frase: `aggiunge a ${nomeFile(uno)}` };
    case 'Edit': return { genere: 'scrive', frase: `corregge ${nomeFile(uno)}` };
    case 'Read': return { genere: 'legge', frase: `legge ${nomeFile(uno)}` };
    case 'Guarda': return { genere: 'legge', frase: `guarda ${nomeFile(uno) || 'il risultato'}` };
    case 'Glob': case 'Grep': return { genere: 'legge', frase: `cerca nei file${uno ? ` «${corto(uno, 50)}»` : ''}` };
    case 'Esegui': return { genere: 'esegue', frase: `lancia ${corto(nomeFile(uno) || r.testo || 'un programma', 80)}` };
    case 'Pacchetti': return { genere: 'esegue', frase: `installa ${corto(s.join(' ').replace(/[[\]"]/g, ''), 80) || 'dei pacchetti'}` };
    case 'WebSearch': return { genere: 'cerca', frase: `cerca «${corto(uno, 80)}»` };
    case 'WebFetch': return { genere: 'cerca', frase: `legge ${corto(uno.replace(/^https?:\/\/(www\.)?/, ''), 70)}` };
    case 'GitHub': return { genere: 'cerca', frase: `GitHub: ${a} ${corto(uno, 60)}` };
    case 'Browser': return { genere: 'naviga', frase: corto(`${BROWSER[a] ?? a} ${uno.replace(/^https?:\/\/(www\.)?/, '') || (/^(clicca|scrivi)$/.test(a) ? r.testo ?? '' : '')}`, 90) };
    case 'Mondo': return a === 'parla' ? null : { genere: 'isola', frase: corto(`${MONDO[a] ?? a} ${/^(guarda|catalogo|forme)$/.test(a) ? '' : s.join(', ')}`, 90) };
    case 'Agenti': return { genere: 'squadra', frase: corto(a === 'crea' ? `crea l'agente ${uno}` : a === 'affida' ? `dà un compito a ${uno}` : `${a || 'guarda'} ${uno || 'la squadra'}`, 90) };
    case 'Memoria': return { genere: 'pensa', frase: a === 'ricorda' ? 'prende un appunto' : 'cerca nei ricordi' };
    case 'Lavoro': return { genere: 'pensa', frase: LAVORO[a] ?? 'guarda il piano' };
    case 'Accessi': return { genere: 'accesso', frase: corto(`accessi: ${a} ${uno}`, 80) };
    default: return { genere: 'pensa', frase: corto(`${r.cosa} ${a} ${uno}`, 80) };
  }
}
