import { useCallback, useEffect, useRef, useState } from 'react';
import type { OrbRequest } from '../types';
import type { Consegna, StatoVita } from './tipi';
import { leggi, manda } from './rete';

const PAGINA = (() => { try { return crypto.randomUUID(); } catch { return `${Date.now()}-${Math.random()}`; } })();
const SPENTA: StatoVita = { capo: null, versione: 0, autonoma: false, lavoro: false, prossimo: null, motivo: '', pausaMassima: 180, maxRisvegli: 0, inCoda: 0, occupata: null, consegne: [] };

/**
 * Il filo con la vita di Orb, che sta sul server.
 * Se questa pagina guida applica ciò che Orb ha fatto e salva la stanza; altrimenti la guarda,
 * e al primo tocco prende la guida ripartendo dall'ultima fotografia.
 */
export function useVita(o: { pronta: boolean; progetto: string; idrata: (istantanea: any) => void; ricevi: (c: Consegna, vecchia: boolean) => void; istantanea: unknown; richiesta: Omit<OrbRequest, 'messages'> }) {
  const [stato, setStato] = useState<StatoVita>(SPENTA);
  const [collegata, setCollegata] = useState(false);
  const versione = useRef(0);
  const guida = useRef(false);
  const ricevuta = useRef(0);
  const ref = useRef(o); ref.current = o;

  const prendi = useCallback(async () => {
    const d = await manda<{ istantanea: any; versione: number }>('/api/vita/guida', { pagina: PAGINA });
    // La stanza cambiata altrove vale più di quella rimasta in questa scheda.
    if (d.istantanea && d.versione !== versione.current) ref.current.idrata(d.istantanea);
    versione.current = d.versione;
    guida.current = true;
    setStato((s) => ({ ...s, capo: 'io' }));
  }, []);

  const aggiorna = useCallback(async () => {
    const s = await leggi<StatoVita>(`/api/vita?pagina=${PAGINA}&versione=${versione.current}`);
    setCollegata(true);
    // Il progetto si cambia per tutte le pagine insieme: questa riparte da capo su quello nuovo, senza salvare niente del vecchio.
    if (s.progetto && ref.current.progetto && s.progetto !== ref.current.progetto) { guida.current = false; window.location.reload(); return; }
    if (s.capo === null && document.visibilityState === 'visible') { await prendi(); return; }
    guida.current = s.capo === 'io';
    if (s.istantanea && !guida.current) { versione.current = s.versione; ref.current.idrata(s.istantanea); }
    const nuove = s.consegne.filter((c) => c.id > ricevuta.current);
    if (guida.current && nuove.length) {
      ricevuta.current = nuove[nuove.length - 1].id;
      // Ciò che è successo a pagina chiusa si mette a posto in silenzio, senza rileggerlo ad alta voce.
      for (const c of nuove) ref.current.ricevi(c, Date.now() - new Date(c.t).getTime() > 20_000);
      await manda('/api/vita/ricevute', { pagina: PAGINA, fino: ricevuta.current });
    }
    const { istantanea: _i, consegne: _c, ...resto } = s;
    setStato((prima) => (JSON.stringify({ ...prima, consegne: [] }) === JSON.stringify({ ...resto, consegne: [] }) ? prima : { ...resto, consegne: [] }));
  }, [prendi]);

  useEffect(() => {
    if (!o.pronta) return;
    let viva = true, timer = 0;
    const giro = async () => {
      try { await aggiorna(); } catch { if (viva) setCollegata(false); }
      if (viva) timer = window.setTimeout(giro, document.visibilityState === 'visible' ? 1200 : 4000);
    };
    giro();
    return () => { viva = false; window.clearTimeout(timer); };
  }, [o.pronta, aggiorna]);

  // Chi tocca la pagina la guida.
  useEffect(() => {
    const tocco = () => { if (ref.current.pronta && !guida.current) prendi().catch(() => {}); };
    window.addEventListener('pointerdown', tocco, true);
    window.addEventListener('keydown', tocco, true);
    return () => { window.removeEventListener('pointerdown', tocco, true); window.removeEventListener('keydown', tocco, true); };
  }, [prendi]);

  useEffect(() => {
    const via = () => { if (!guida.current) return; guida.current = false; void fetch('/api/vita/lascia', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json', 'X-Orb-Architetto': '1' }, body: JSON.stringify({ pagina: PAGINA }) }).catch(() => {}); };
    window.addEventListener('pagehide', via);
    return () => window.removeEventListener('pagehide', via);
  }, []);

  const salva = useCallback(async () => {
    if (!guida.current) return;
    const { istantanea, richiesta } = ref.current;
    const d = await manda<{ versione: number }>('/api/vita/stato', { pagina: PAGINA, istantanea, richiesta });
    versione.current = d.versione;
  }, []);
  // Dopo un cambiamento si aspetta un attimo: trascinando un mobile ne arrivano cento.
  useEffect(() => {
    if (!o.pronta) return;
    const t = window.setTimeout(() => { salva().catch(() => {}); }, 700);
    return () => window.clearTimeout(t);
  }, [o.pronta, o.istantanea, o.richiesta, stato.capo, salva]);

  const scrivi = useCallback(async (testo: string, chat?: string) => {
    if (!guida.current) await prendi();
    await salva();
    await manda('/api/vita/messaggio', { testo, chat });
    await aggiorna().catch(() => {});
  }, [aggiorna, prendi, salva]);
  const regola = useCallback(async (r: { autonoma?: boolean; pausaMassima?: number; maxRisvegli?: number; sveglia?: boolean }) => {
    setStato((s) => ({ ...s, ...(r.autonoma === undefined ? {} : { autonoma: r.autonoma }), ...(r.pausaMassima ? { pausaMassima: r.pausaMassima } : {}), ...(r.maxRisvegli === undefined ? {} : { maxRisvegli: r.maxRisvegli }) }));
    await salva().catch(() => {});
    await manda('/api/vita/regola', r);
    await aggiorna().catch(() => {});
  }, [aggiorna, salva]);
  const ferma = useCallback(async () => { await manda('/api/vita/ferma'); await aggiorna().catch(() => {}); }, [aggiorna]);

  /** La fotografia che la pagina ha già in mano: evita di rileggerla, o di farsi sostituire la stanza appena recuperata. */
  const conosce = useCallback((v: number) => { versione.current = v; }, []);

  return { stato, collegata, scrivi, regola, ferma, salva, conosce };
}
