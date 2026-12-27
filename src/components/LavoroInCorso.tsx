import { useEffect, useState } from 'react';
import { Check, ChevronUp, Minus } from 'lucide-react';
import { useLab } from '../lab/contesto';
import { leggi, manda } from '../lab/rete';

type Passo = { testo: string; tipo: string; stato: 'da fare' | 'fatto' | 'saltato'; esito?: string };
type Lavoro = { obiettivo: string; passi: Passo[]; fine?: string };

/** Il piano di Orb, appoggiato sopra la casella: a che punto è e cosa ha già provato di aver fatto. */
export function LavoroInCorso({ chat }: { chat: string }) {
  const [lavoro, setLavoro] = useState<Lavoro | null>(null);
  const [aperto, setAperto] = useState(false), gruppo = useGruppo(chat);
  useEffect(() => {
    let vivo = true;
    const prendi = () => leggi<{ lavori?: Record<string, Lavoro> }>('/api/lavoro').then((d) => { if (vivo) setLavoro((p) => { const n = d.lavori?.Orb ?? null; return JSON.stringify(p) === JSON.stringify(n) ? p : n; }); }).catch(() => {});
    prendi();
    const timer = window.setInterval(prendi, 4000);
    return () => { vivo = false; window.clearInterval(timer); };
  }, []);
  // Un lavoro finito resta in vista dieci minuti, poi si toglie da solo: il racconto è nella conversazione.
  // Finché lavora il gruppo c'è un riquadro solo: due stati diversi sullo stesso lavoro non si capivano.
  if (gruppo || !lavoro || (lavoro.fine && Date.now() - new Date(lavoro.fine).getTime() > 600_000)) return null;
  const chiusi = lavoro.passi.filter((p) => p.stato !== 'da fare').length;
  const attuale = lavoro.passi.find((p) => p.stato === 'da fare');
  const chiudi = () => manda('/api/lavoro/chiudi', { chi: 'Orb' }).then(() => setLavoro(null)).catch(() => {});
  return (
    <section aria-label="Piano di Orb" className="entra mx-3 rounded-t-2xl border border-b-0 border-slate-700 bg-piano text-[15px] sm:mx-5">
      <button type="button" aria-expanded={aperto} onClick={() => setAperto((v) => !v)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left cursor-pointer">
        <span className="flex shrink-0 gap-1" aria-hidden>{lavoro.passi.map((p, i) => <span key={i} className={`h-1.5 w-1.5 rounded-full ${p.stato === 'fatto' ? 'bg-emerald-500' : p.stato === 'saltato' ? 'bg-amber-500' : p === attuale ? 'respira bg-sky-500' : 'bg-slate-600'}`} />)}</span>
        <span className="min-w-0 flex-1 truncate text-slate-200">{attuale ? attuale.testo : 'Orb ha finito il suo piano'}</span>
        <span className="shrink-0 text-sm tabular-nums text-slate-500">{chiusi} di {lavoro.passi.length}</span>
        <ChevronUp className={`h-4 w-4 shrink-0 text-slate-500 transition-transform ${aperto ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      {aperto && (
        <div className="max-h-[38vh] overflow-y-auto border-t border-slate-800 px-4 pb-4 pt-3">
          <p className="mb-3 font-voce text-lg leading-snug text-slate-100">{lavoro.obiettivo}</p>
          <ol className="space-y-2.5">
            {lavoro.passi.map((p, i) => (
              <li key={i} className="flex gap-3">
                <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[11px] tabular-nums ${p.stato === 'fatto' ? 'border-emerald-500 bg-emerald-500 text-slate-950' : p.stato === 'saltato' ? 'border-amber-500 text-amber-300' : p === attuale ? 'border-sky-500 text-sky-300' : 'border-slate-600 text-slate-500'}`}>{p.stato === 'fatto' ? <Check className="h-3 w-3" strokeWidth={3} /> : p.stato === 'saltato' ? <Minus className="h-3 w-3" strokeWidth={3} /> : i + 1}</span>
                <span className="min-w-0"><span className={p === attuale ? 'text-slate-100' : 'text-slate-300'}>{p.testo}</span>{p.stato === 'saltato' && <span className="text-sm text-amber-300"> · saltato</span>}{p.esito && <span className="mt-0.5 line-clamp-2 text-sm text-slate-500">{p.esito}</span>}</span>
              </li>
            ))}
          </ol>
          <button type="button" onClick={chiudi} className="mt-4 text-sm text-slate-400 underline decoration-slate-600 underline-offset-4 hover:text-slate-100 cursor-pointer">{lavoro.fine ? 'Togli da qui' : 'Chiudi questo lavoro'}</button>
        </div>
      )}
    </section>
  );
}

type Compito = { id: number; titolo: string; chi: string; stato: 'da fare' | 'in corso' | 'da controllare' | 'fatto' | 'bloccato'; dopo: number[]; domanda?: string };
type Gruppo = { chat?: string; stato: string; compiti: Compito[] };
/** Che cosa succede a un compito adesso, detto intero: chi aspetta dice chi aspetta, chi è fermo dice perché. */
const come = (c: Compito, o: Gruppo, capo: string) => (c.stato === 'fatto' ? 'fatto' : c.stato === 'in corso' ? 'ci lavora' : c.stato === 'da controllare' ? `${capo} controlla` : c.stato === 'bloccato' ? (c.domanda ? 'aspetta una tua risposta' : `${capo} lo sistema`) : (() => { const m = [...new Set(o.compiti.filter((x) => c.dopo.includes(x.id) && x.stato !== 'fatto').map((x) => x.chi))]; return m.length ? `parte dopo ${m.join(' e ')}` : 'sta per partire'; })());
/** Il gruppo che lavora in questa chat, se c'è. */
function useGruppo(chat: string): Gruppo | null {
  const [o, setO] = useState<Gruppo | null>(null);
  useEffect(() => {
    let vivo = true;
    const prendi = () => leggi<{ obiettivo: Gruppo | null }>('/api/obiettivo').then((d) => { if (vivo) setO((p) => (JSON.stringify(p) === JSON.stringify(d.obiettivo) ? p : d.obiettivo)); }).catch(() => {});
    void prendi(); const timer = window.setInterval(prendi, 3000); return () => { vivo = false; window.clearInterval(timer); };
  }, []);
  return o && o.chat === chat && (o.stato === 'al lavoro' || o.stato === 'in pausa') ? o : null;
}
/** Il lavoro diviso fra più persone, nella chat dove è nato: chi sta facendo cosa adesso, e il modo per fermarli. */
export function LavoroDiGruppo({ chat }: { chat: string }) {
  const [attesa, setAttesa] = useState(false), o = useGruppo(chat), { isola } = useLab();
  if (!o) return null;
  const fermo = o.stato === 'in pausa', fai = (azione: string) => { setAttesa(true); manda<{ obiettivo: Gruppo | null }>('/api/obiettivo', { azione }).catch(() => {}).finally(() => setAttesa(false)); };
  return (
    <section aria-label="Lavoro del gruppo" className="entra mx-3 rounded-t-2xl border border-b-0 border-slate-700 bg-piano px-4 py-3 text-[15px] sm:mx-5">
      <div className="mb-2 flex items-center gap-3"><span className="flex-1 text-slate-300">{fermo ? 'Il gruppo è fermo' : 'Il gruppo ci sta lavorando'}</span><span className="text-sm tabular-nums text-slate-500">{o.compiti.filter((c) => c.stato === 'fatto').length} di {o.compiti.length} compiti</span>
        <button type="button" disabled={attesa} onClick={() => fai(fermo ? 'avvia' : 'pausa')} className="rounded-lg border border-slate-700 px-2.5 py-1 text-sm text-slate-200 hover:bg-slate-800 cursor-pointer disabled:opacity-50">{fermo ? 'Riprendi' : 'Ferma'}</button></div>
      <ol className="space-y-1">{o.compiti.map((c) => <li key={c.id} className="flex items-baseline gap-2.5"><i aria-hidden className={`h-1.5 w-1.5 shrink-0 -translate-y-0.5 rounded-full ${c.stato === 'fatto' ? 'bg-emerald-500' : c.stato === 'in corso' ? 'respira bg-sky-500' : c.stato === 'da controllare' ? 'respira bg-amber-500' : c.stato === 'bloccato' ? (c.domanda ? 'bg-red-500' : 'respira bg-amber-500') : 'bg-slate-600'}`} /><b className="shrink-0 font-semibold text-slate-200">{c.chi}</b><span className="min-w-0 flex-1 truncate text-slate-400">{c.titolo}</span><span className="shrink-0 text-sm text-slate-500">{come(c, o, isola.capo ?? 'Orb')}</span></li>)}</ol>
    </section>
  );
}
