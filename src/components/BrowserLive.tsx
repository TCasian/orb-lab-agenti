import { useRef, useState } from 'react';
import type React from 'react';
import type { BrowserVivo } from '../lab/tipi';

/** Il riquadro con il browser di Orb, e i comandi per guidarlo. */
export function BrowserLive({ live, big, onClose, onExpand, onControllo, onTocca }: { live: BrowserVivo | null; big?: boolean; onClose: () => void; onExpand?: () => void; onControllo: (prendi: boolean) => void; onTocca: (t: Record<string, unknown>) => void }) {
  const guida = !!live?.attivo && !!live.manuale;
  const premuto = useRef(false);
  const ultimaMossa = useRef(0);
  const [testo, setTesto] = useState('');
  /** Il punto toccato come frazione della pagina: l'immagine può avere bande vuote ai lati. */
  const punto = (e: React.PointerEvent | React.WheelEvent) => {
    const img = e.currentTarget as HTMLImageElement;
    const r = img.getBoundingClientRect();
    const k = Math.min(r.width / (img.naturalWidth || 1), r.height / (img.naturalHeight || 1));
    const w = img.naturalWidth * k, h = img.naturalHeight * k;
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left - (r.width - w) / 2) / w)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / h)) };
  };
  const acts = live?.azioni ?? [];
  const last = acts.at(-1);
  const fresh = last?.punto && Date.now() - new Date(last.t).getTime() < 5000;
  const VERBI: Record<string, string> = { apri: 'Apre', clicca: 'Clicca', scrivi: 'Scrive', invia: 'Invia', inviato: 'Inviato a', scorri: 'Scorre', indietro: 'Torna indietro', leggi: 'Legge', chiudi: 'Esce da' };
  return (
    <div className={`flex ${big ? 'flex-1 min-h-0 gap-3' : 'flex-col'} rounded-2xl border border-slate-700 bg-piano overflow-hidden shadow-alto`}>
      <div className={`flex flex-col min-w-0 ${big ? 'flex-1' : ''}`}>
        <div className="flex items-center gap-2 px-3.5 py-2.5 border-b border-slate-800 text-sm">
          <span className={`w-2 h-2 rounded-full ${live?.attivo ? 'bg-emerald-500 respira' : 'bg-slate-500'}`} />
                    <span className="truncate text-slate-300 flex-1">{live?.attivo ? (live.url ?? '').replace(/^https?:\/\//, '') : 'browser spento: si accende quando Orb naviga'}</span>
          {live?.attivo && (
            <button onClick={() => onControllo(!live.manuale)} className={`px-2 py-1 rounded-md border whitespace-nowrap cursor-pointer ${live.manuale ? 'border-emerald-400 bg-emerald-500/25 text-emerald-100' : live.captcha ? 'border-amber-400 bg-amber-500/25 text-amber-100 animate-pulse' : 'border-slate-600 text-slate-200 hover:text-slate-50'}`}>
              {live.manuale ? 'Ridai a Orb' : 'Prendi il controllo'}
            </button>
          )}
          {onExpand && <button onClick={onExpand} className="text-slate-300 hover:text-slate-50 cursor-pointer" title="Ingrandisci">⤢</button>}
          <button onClick={onClose} className="text-slate-300 hover:text-slate-50 cursor-pointer" title="Chiudi">×</button>
        </div>
        {(live?.manuale || live?.captcha) && (
          <div className={`px-3 py-1.5 text-xs ${live.manuale ? 'bg-emerald-500/15 text-emerald-100' : 'bg-amber-500/15 text-amber-100'}`}>
            {live.manuale ? 'Guidi tu: clicca, trascina e scorri qui sotto. Orb aspetta che glielo ridai.' : "C'è un CAPTCHA: prendi il controllo e risolvilo qui sotto."}
          </div>
        )}
        {guida && (
          <form className="flex gap-2 px-3 py-1.5 border-b border-slate-700" onSubmit={(e) => { e.preventDefault(); if (testo) onTocca({ tipo: 'testo', testo }); else onTocca({ tipo: 'tasto', tasto: 'Enter' }); setTesto(''); }}>
            <input value={testo} onChange={(e) => setTesto(e.target.value)} autoComplete="off" aria-label="Testo da scrivere nella pagina" placeholder="Clicca un campo nella pagina, scrivi qui" className="min-w-0 flex-1 rounded-md border border-slate-600 bg-slate-900 px-2 py-1 text-sm text-slate-100" />
            <button type="submit" className="rounded-md border border-slate-600 px-2 py-1 text-xs text-slate-200 cursor-pointer">{testo ? 'Scrivi' : 'Invio'}</button>
            <button type="button" onClick={() => onTocca({ tipo: 'tasto', tasto: 'Backspace' })} className="rounded-md border border-slate-600 px-2 py-1 text-xs text-slate-200 cursor-pointer">Cancella</button>
          </form>
        )}
        <div className={`relative bg-slate-800 ${big ? 'flex-1 min-h-0' : 'aspect-[1280/900]'}`}>
          {live?.img ? <img alt="browser di Orb" src={`data:image/jpeg;base64,${live.img}`} draggable={false} tabIndex={guida ? 0 : undefined}
            className={`w-full h-full object-contain object-top ${guida ? 'cursor-crosshair touch-none outline-none focus:ring-2 focus:ring-emerald-400' : ''}`}
            onPointerDown={guida ? (e) => { e.currentTarget.focus(); e.currentTarget.setPointerCapture(e.pointerId); premuto.current = true; const p = punto(e); onTocca({ tipo: 'muovi', ...p }); onTocca({ tipo: 'giu', ...p }); } : undefined}
            onPointerMove={guida ? (e) => { if (!premuto.current || Date.now() - ultimaMossa.current < 40) return; ultimaMossa.current = Date.now(); onTocca({ tipo: 'muovi', premuto: true, ...punto(e) }); } : undefined}
            onPointerUp={guida ? (e) => { if (!premuto.current) return; premuto.current = false; onTocca({ tipo: 'su', ...punto(e) }); } : undefined}
            onWheel={guida ? (e) => onTocca({ tipo: 'rotella', delta: e.deltaY, ...punto(e) }) : undefined}
            onPaste={guida ? (e) => { e.preventDefault(); onTocca({ tipo: 'testo', testo: e.clipboardData.getData('text') }); } : undefined}
            onKeyDown={guida ? (e) => { if (e.ctrlKey || e.metaKey) return; e.preventDefault(); onTocca(e.key.length === 1 ? { tipo: 'testo', testo: e.key } : { tipo: 'tasto', tasto: e.key }); } : undefined} /> : <div className="absolute inset-0 grid place-items-center text-slate-500 text-sm">nessuna pagina aperta</div>}
          {fresh && live?.img && (
            <span className="absolute w-8 h-8 -ml-4 -mt-4 rounded-full border-4 border-amber-400 animate-ping pointer-events-none" style={{ left: `${last!.punto!.x * 100}%`, top: `${last!.punto!.y * 100}%` }} />
          )}
          {!big && last && (
            <div className="absolute left-2 right-2 bottom-2 rounded-md bg-black/70 px-2 py-1 text-xs text-slate-100 truncate">{VERBI[last.azione] ?? last.azione} {last.dettaglio ?? ''}</div>
          )}
        </div>
      </div>
      {big && (
        <div className="hidden w-72 shrink-0 flex-col border-l border-slate-700 2xl:flex">
          <div className="px-3 py-2 border-b border-slate-700 text-sm text-slate-400">Cosa sta facendo</div>
          <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1 text-sm">
            {acts.length === 0 && <p className="text-slate-500 text-xs p-2">Ancora nessuna azione.</p>}
            {[...acts].reverse().map((a, i) => (
              <div key={i} className={`rounded-md px-2 py-1.5 ${i === 0 ? 'bg-emerald-500/15 border border-emerald-500/30' : 'bg-slate-800/60'}`}>
                <div className="flex justify-between text-[11px] text-slate-400"><span>{VERBI[a.azione] ?? a.azione}</span><span>{a.t.slice(11, 19)}</span></div>
                {a.dettaglio && <div className="text-slate-100 break-words">{a.dettaglio}</div>}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
