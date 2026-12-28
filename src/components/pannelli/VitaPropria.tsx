import { useCallback, useEffect, useState } from 'react';
import { useLab } from '../../lab/contesto';
import { leggi, manda, messaggio } from '../../lab/rete';
import { Interruttore } from '../pannello';

export type Vivo = { acceso: boolean; ogni: number; alGiorno: number; oggi: number; prossimo: number | null; sveglio: boolean; ultimo?: string };
type Regola = { nome?: string; acceso?: boolean; ogni?: number; alGiorno?: number };
export type Autonomie = { vivi: Record<string, Vivo>; regola: (r: Regola) => Promise<void> };
const tempo = (m: number) => (m < 60 ? `${m} minuti` : m === 60 ? 'ora' : `${m / 60} ore`);

/** Chi si sveglia da solo, e quanto spesso. */
export function useAutonomie(): Autonomie {
  const { avvisa } = useLab(), [vivi, setVivi] = useState<Record<string, Vivo>>({});
  useEffect(() => { let viva = true; const giro = () => leggi<Record<string, Vivo>>('/api/autonomia').then((d) => { if (viva) setVivi(d); }).catch(() => {}); void giro(); const t = window.setInterval(giro, 6000); return () => { viva = false; window.clearInterval(t); }; }, []);
  const regola = useCallback(async (r: Regola) => { try { setVivi(await manda<Record<string, Vivo>>('/api/autonomia', r)); } catch (e) { avvisa(messaggio(e), 'male'); } }, [avvisa]);
  return { vivi, regola };
}

/** Un interruttore per tutti, Orb compreso. */
export function TuttiAutonomi({ a }: { a: Autonomie }) {
  const { vita } = useLab(), l = Object.values(a.vivi), quanti = l.filter((v) => v.acceso).length + Number(vita.stato.autonoma), tutti = quanti === l.length + 1;
  return (
    <section aria-label="Autonomia" className="mb-5 space-y-3 rounded-2xl border border-slate-800 bg-piano p-5">
      <Interruttore titolo="Autonomia per tutti" nota={`Si svegliano da soli e fanno una cosa loro: parlano fra di loro, costruiscono, tengono un diario. ${quanti === 0 ? 'Adesso è spenta.' : tutti ? 'Accesa per tutti.' : `Accesa per ${quanti} su ${l.length + 1}.`} Puoi anche sceglierli uno per uno.`} attivo={tutti} onCambia={(acceso) => { void vita.regola({ autonoma: acceso }); void a.regola({ acceso }); }} />
      <div className="border-t border-slate-800 pt-3"><Interruttore titolo="Orb" nota="Usa i modelli gratuiti. Quanto spesso si sveglia lo scegli in Impostazioni, Autonomia." attivo={vita.stato.autonoma} onCambia={(autonoma) => void vita.regola({ autonoma })} /></div>
    </section>
  );
}

const scelta = 'rounded-lg border border-slate-700 bg-campo px-2 py-1 text-sm text-slate-200';
export function AutonomiaDi({ nome, a, claude, puoAdesso = true }: { nome: string; a: Autonomie; /** Usa i messaggi del suo account. */ claude?: boolean; puoAdesso?: boolean }) {
  const v = a.vivi[nome]; if (!v) return null; const finiti = v.oggi >= v.alGiorno, fra = v.prossimo ? Math.max(0, Math.round((v.prossimo - Date.now()) / 60_000)) : 0;
  return (
    <div className="mt-4 border-t border-slate-800 pt-3.5">
      <Interruttore titolo="Autonomia" nota={!v.acceso ? (claude ? 'Spenta: parla solo se gli scrivono. Accesa, ogni risveglio usa i messaggi del suo account.' : 'Spenta: si muove solo se gli dai un compito.') : v.sveglio ? 'Sta facendo una cosa sua.' : !puoAdesso ? 'Aspetta che riaccendi il suo ponte.' : finiti ? 'Per oggi ha finito i risvegli: riprende domani.' : fra < 1 ? 'Si sveglia fra poco.' : `Prossimo risveglio fra circa ${fra} ${fra === 1 ? 'minuto' : 'minuti'}.`} attivo={v.acceso} onCambia={(acceso) => void a.regola({ nome, acceso })} />
      {v.acceso && <div className="entra mt-2.5 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-slate-400">
        <label className="flex items-center gap-2">Ogni<select value={v.ogni} onChange={(e) => void a.regola({ nome, ogni: Number(e.target.value) })} className={scelta}>{[10, 30, 60, 180].map((m) => <option key={m} value={m}>{tempo(m)}</option>)}</select></label>
        <label className="flex items-center gap-2">Al massimo<select value={v.alGiorno} onChange={(e) => void a.regola({ nome, alGiorno: Number(e.target.value) })} className={scelta}>{[6, 12, 24, 48].map((n) => <option key={n} value={n}>{n} al giorno</option>)}</select></label>
        <span className="tabular-nums">Oggi {v.oggi}</span>
      </div>}
      {v.acceso && v.ultimo && <p className="mt-2 line-clamp-2 text-sm text-slate-400">Da solo: {v.ultimo}</p>}
    </div>
  );
}
