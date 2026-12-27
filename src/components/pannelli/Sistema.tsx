import { useEffect, useState } from 'react';
import { Bottone, Corpo, Sezione, Vuoto } from '../pannello';
import { leggi } from '../../lab/rete';

/** Tempi dei modelli ed errori. */
export function Sistema() {
  const [tempi, setTempi] = useState<Array<{ id: number; model: string; duration_ms: number }>>([]);
  const [errori, setErrori] = useState<Array<{ id: number; message: string; created_at: string }>>([]);
  const carica = async () => { const [a, b] = await Promise.all([leggi('/api/memory/metrics'), leggi('/api/memory/errors')]); setTempi(a.metrics); setErrori(b.errors); };
  useEffect(() => { carica().catch(() => {}); }, []);
  return (
    <Corpo>
      <Sezione titolo="Ultimi turni" azione={<Bottone onClick={() => void carica()}>Aggiorna</Bottone>}>
        {tempi.length === 0 && <Vuoto>Nessun turno registrato.</Vuoto>}
        {tempi.slice(0, 8).map((m) => <p key={m.id} className="flex justify-between gap-3 text-[13px]"><span className="truncate">{m.model.replace(/^mastra:/, '')}</span><span className="shrink-0 tabular-nums text-slate-400">{(m.duration_ms / 1000).toFixed(1)} s</span></p>)}
      </Sezione>
      <Sezione titolo="Errori recenti">
        {errori.length === 0 && <Vuoto>Nessun errore.</Vuoto>}
        {errori.slice(0, 5).map((e) => <p key={e.id} className="break-words text-[13px] leading-relaxed text-red-300"><span className="text-slate-500">{new Date(e.created_at).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' })} </span>{e.message.slice(0, 300)}</p>)}
      </Sezione>
    </Corpo>
  );
}
