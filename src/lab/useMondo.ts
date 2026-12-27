import { useCallback, useEffect, useRef, useState } from 'react';
import type { RoomDefinition } from '../components/worldTypes';
import { impostaModelli, type Meteo, type Ora, type StatoIsola } from '../mondo/catalogo';
import type { Modello } from '../mondo/modelli';
import { differenze, type Stanza } from '../mondo/regole';
import type { PezzoImpostazioni, PezzoStanza } from './gruppi';
import { leggi, manda, messaggio } from './rete';

export type Avviso = { id: number; testo: string; tipo: 'bene' | 'male' | 'evento' };
/** Chi segue la camera: Orb, l'Architetto che cammina, o nessuno. */
export type Sguardo = 'orb' | 'io' | 'libero';
const VUOTA: StatoIsola = { versione: 0, vStanze: 0, abitanti: [], gatto: { stanza: '', x: 0, z: 0, fa: '' }, meteo: 'sereno', ora: 'vera', cronaca: [], perTe: [], ospiti: [] };

/**
 * Il filo con l'isola, che vive sul server. Le stanze arrivano da lì; ciò che si sposta o si
 * modifica qui torna indietro come differenza, così non si cancella quello che intanto ha fatto Orb.
 */
export type Cantiere = { cosa: 'terreno' | 'stanza' | 'togli'; /** Per una stanza: di che tipo, come si chiama, di chi è. */ tipo: string; nome: string; di: string };
export function useMondo(stanza: PezzoStanza, impostazioni: PezzoImpostazioni) {
  const { rooms, setRooms } = stanza;
  const [isola, setIsola] = useState<StatoIsola>(VUOTA);
  const [avvisi, setAvvisi] = useState<Avviso[]>([]);
  const [sguardo, setSguardo] = useState<Sguardo>('orb');
  const [modelli, setModelli] = useState<Record<string, Modello>>({});
  /** L'oggetto che si sta per mettere: segue il mouse finché non si clicca. */
  const [piazza, setPiazza] = useState<{ kind: string; rotDeg?: number } | null>(null);
  /** Che cosa si sta costruendo sulla griglia: terra, stanze, o si toglie. */
  const [cantiere, setCantiere] = useState<Cantiere | null>(null);
  const base = useRef<RoomDefinition[] | null>(null);
  const vStanze = useRef(0);
  const ultimoFatto = useRef('');
  const inViaggio = useRef(false), inDue = useRef(false);
  const ora = useRef(rooms); ora.current = rooms;
  const caps = useRef(impostazioni.caps); caps.current = impostazioni.caps;

  const avvisa = useCallback((testo: string, tipo: Avviso['tipo'] = 'bene') => {
    const id = Date.now() + Math.random();
    setAvvisi((a) => [...a.slice(-3), { id, testo, tipo }]);
    window.setTimeout(() => setAvvisi((a) => a.filter((x) => x.id !== id)), Math.min(45_000, (tipo === 'bene' ? 5200 : 6500) + Math.max(0, testo.length - 120) * 45));
  }, []);
  const accogli = useCallback((s: StatoIsola) => {
    const { rooms: nuove, modelli: disegni, ...resto } = s;
    if (nuove) {
      // Se qui c'è una modifica non ancora mandata si aspetta: la prossima lettura le avrà tutte e due.
      if (base.current && ora.current !== base.current) return;
      // Prima i modelli: le stanze si disegnano con quelli.
      impostaModelli(disegni); setModelli(disegni ?? {});
      base.current = nuove as RoomDefinition[]; vStanze.current = s.vStanze; setRooms(base.current);
    }
    const nuovi = s.cronaca.filter((f) => f.t > ultimoFatto.current);
    if (ultimoFatto.current) for (const f of nuovi) if (f.tipo === 'evento') avvisa(f.testo, f.tipo);
    if (s.cronaca.length) ultimoFatto.current = s.cronaca[s.cronaca.length - 1].t; else ultimoFatto.current ||= new Date(0).toISOString();
    inDue.current = s.abitanti.some((a) => a.amico);
    setIsola((p) => (p.versione === resto.versione && p.versione && JSON.stringify([p.invitati, p.lavoro, p.capo]) === JSON.stringify([resto.invitati, resto.lavoro, resto.capo]) ? p : (resto as StatoIsola)));
  }, [avvisa, setRooms]);

  useEffect(() => {
    let viva = true, timer = 0;
    const giro = async () => {
      try { const s = await leggi<StatoIsola>(`/api/mondo?vStanze=${vStanze.current}`); if (viva) accogli(s); } catch { /* il server si sta riavviando */ }
      if (viva) timer = window.setTimeout(giro, document.visibilityState !== 'visible' ? 6000 : inDue.current ? 400 : 1100);
    };
    giro();
    return () => { viva = false; window.clearTimeout(timer); };
  }, [accogli]);

  // Ciò che l'Architetto sposta, rinomina, gira o aggiunge.
  useEffect(() => {
    if (!base.current || rooms === base.current) return;
    const t = window.setTimeout(async () => {
      if (inViaggio.current || !base.current) return;
      const mandate = rooms, modifiche = differenze(base.current as unknown as Stanza[], rooms as unknown as Stanza[]);
      base.current = mandate;
      if (!modifiche.length) return;
      inViaggio.current = true;
      try { const d = await manda<{ stato: StatoIsola }>('/api/mondo/modifica', { modifiche, vStanze: 0 }); accogli(d.stato); } catch (e) { vStanze.current = 0; avvisa(messaggio(e), 'male'); } finally { inViaggio.current = false; }
    }, 200);
    return () => window.clearTimeout(t);
  }, [rooms, accogli, avvisa]);

  /** Un'azione dell'Architetto: usa, parla, costruisci, stanza, togli. */
  const fai = useCallback(async (azione: string, dati: Record<string, unknown> = {}): Promise<boolean> => {
    try {
      const d = await manda<{ esito: { ok: boolean; testo: string }; stato: StatoIsola }>('/api/mondo/fai', { azione, ...dati, capabilities: caps.current, vStanze: vStanze.current });
      accogli(d.stato);
      if (d.esito.testo) avvisa(d.esito.testo.replace(/^NON FATTO: /, '').replace(/^./, (x) => x.toUpperCase()).slice(0, azione === 'usa' ? 1500 : 420), d.esito.ok ? 'bene' : 'male');
      return d.esito.ok;
    } catch (e) { avvisa(messaggio(e), 'male'); return false; }
  }, [accogli, avvisa]);
  const regolaIsola = useCallback(async (r: { ora?: Ora; meteo?: Meteo }) => { try { accogli((await manda<{ stato: StatoIsola }>('/api/mondo/regola', { ...r, vStanze: vStanze.current })).stato); } catch (e) { avvisa(messaggio(e), 'male'); } }, [accogli, avvisa]);
  return { isola, avvisi, avvisa, faiMondo: fai, regolaIsola, sguardo, setSguardo, modelli, piazza, setPiazza, cantiere, setCantiere };
}
