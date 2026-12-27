import { useCallback, useEffect, useState } from 'react';
import { leggi, manda, messaggio } from './rete';

export type VistaProgetto = {
  id: string; nome: string; descrizione: string; colore: string; creato: string; aperto: string; claude: string[] | null; capo?: string | null; soloChat?: boolean;
  stanze: Array<{ x: number; z: number; luogo: string; tema: string }>; agenti: Array<{ nome: string; colore: string; lavora: boolean }>; chat: number; file: number;
  obiettivo?: { traguardo: string; fatti: number; tutti: number; stato: string };
};
type Elenco = { attivo: string; progetti: VistaProgetto[] };
/** I progetti: ognuno la sua isola. Aprirne uno ricarica la pagina su quello. */
export function useProgetti() {
  const [d, setD] = useState<Elenco>({ attivo: '', progetti: [] });
  const [apre, setApre] = useState(''), [pronto, setPronto] = useState(false);
  const aggiorna = useCallback(() => leggi<Elenco>('/api/progetti').then(setD).catch(() => {}).finally(() => setPronto(true)), []);
  useEffect(() => { void aggiorna(); }, [aggiorna]);
  const apri = async (id: string, forza = false): Promise<void> => {
    if (id === d.attivo) return; setApre(id);
    try { await manda('/api/progetti/apri', { id, forza }); window.location.reload(); } catch (e) {
      const chi = /^OCCUPATI: (.+)/.exec(messaggio(e))?.[1]; setApre('');
      if (!chi) throw e;
      if (confirm(`${chi} sta lavorando proprio adesso. Se apri un altro progetto il turno in corso si perde; il resto riprende quando torni qui. Apro lo stesso?`)) return apri(id, true);
    }
  };
  const aperto = d.progetti.find((p) => p.id === d.attivo);
  /** `conIsola`: vero solo quando si sa che questo progetto ce l'ha. Prima non si carica niente di 3D. */
  return { elenco: d, setElenco: setD, apre, apri, aggiorna, aperto, soloChat: aperto?.soloChat === true, conIsola: pronto && !aperto?.soloChat };
}
