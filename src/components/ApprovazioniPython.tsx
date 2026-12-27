import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

type Voce = { id: string; codice: string; nome?: string; creata: number; rinviata: boolean; tipo?: 'browser' | 'pacchetti' | 'programma'; immagine?: string };

/** Gli script che Orb vuole eseguire e ciò che vuole inviare dal browser: restano in lista finché l'Architetto non decide. */
export function ApprovazioniPython({ attivo, onPermessi }: { attivo: boolean; onPermessi?: () => void }) {
  const [voci, setVoci] = useState<Voce[]>([]);
  const [chiusa, setChiusa] = useState<string | null>(null);
  const [errore, setErrore] = useState('');

  useEffect(() => {
    let vivo = true;
    const leggi = () => fetch('/api/approvazioni').then((r) => r.json())
      .then((d: { inAttesa?: Voce[] }) => { if (vivo) setVoci(d.inAttesa ?? []); }).catch(() => {});
    leggi();
    const timer = window.setInterval(leggi, attivo ? 1500 : 5000);
    return () => { vivo = false; window.clearInterval(timer); };
  }, [attivo]);

  const decidi = async (id: string, ok: boolean) => {
    setErrore('');
    try {
      const r = await fetch('/api/approvazioni', {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Orb-Architetto': '1' }, body: JSON.stringify({ id, ok }),
      });
      if (!r.ok) throw new Error((await r.json()).error ?? `errore ${r.status}`);
      setVoci((v) => v.filter((x) => x.id !== id));
    } catch (e) { setErrore(String(e instanceof Error ? e.message : e)); }
  };

  const voce = voci[0];
  if (!voce) return null;
  const base = 'entra fixed left-1/2 z-[100] -translate-x-1/2 border border-slate-700 bg-piano text-[15px] text-slate-200 shadow-alto bottom-[max(16px,env(safe-area-inset-bottom))] max-lg:bottom-20';
  // Messa da parte: resta un bottone. Un nuovo script la riapre.
  if (chiusa === voci.map((v) => v.id).join()) {
    return createPortal(<button type="button" onClick={() => setChiusa(null)} className={`${base} flex items-center gap-2.5 rounded-full px-5 py-3 font-medium cursor-pointer`}>{voci.length === 1 ? '1 richiesta aspetta il tuo sì' : `${voci.length} richieste aspettano il tuo sì`}</button>, document.body);
  }
  return createPortal(
    <div role="alertdialog" aria-label={voce.tipo === 'browser' ? 'Richiesta di invio dal browser' : 'Orb vuole eseguire uno script'} className={`${base} w-[min(680px,calc(100vw-1.5rem))] space-y-4 rounded-3xl p-5 sm:p-6`}>
      <p className="font-voce text-[22px] leading-tight text-slate-50">{voce.tipo === 'browser' ? 'Vuole inviare questo a' : voce.tipo === 'pacchetti' ? 'Vuole installare' : 'Orb vuole eseguire'} {voce.nome ? <span className="font-mono text-base text-slate-400">{voce.nome}</span> : 'questo script'}{voci.length > 1 ? ` (1 di ${voci.length})` : ''}</p>
      {voce.tipo === 'programma' && voce.codice.startsWith('SENZA RECINTO') && <p className="rounded-xl bg-red-500/10 px-4 py-2.5 text-[13px] text-red-200">Questo programma può toccare tutto il PC, non solo la stanza di Orb. Leggilo prima di dire sì. {onPermessi && <>Te lo chiede l'interruttore «Chiedi prima degli altri programmi», che è acceso. <button type="button" onClick={() => { setChiusa(voci.map((v) => v.id).join()); onPermessi(); }} className="underline underline-offset-2 cursor-pointer">Aprilo</button></>}</p>}
      <pre className={`${voce.immagine ? 'max-h-[28vh]' : 'max-h-[45vh]'} overflow-auto rounded-2xl bg-slate-900 p-4 font-mono text-[13px] leading-relaxed whitespace-pre-wrap break-words`}>{voce.tipo === 'programma' ? voce.codice.replace(/^SENZA RECINTO[^\n]*\n+/, '') : voce.codice}</pre>
      {voce.immagine && <img src={`data:image/jpeg;base64,${voce.immagine}`} alt="La pagina com'è adesso" className="max-h-[26vh] w-full rounded-2xl object-cover object-top" />}
      {errore && <p className="text-red-300">{errore}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => decidi(voce.id, true)} className="rounded-xl bg-slate-100 px-5 py-2.5 font-medium text-slate-950 transition-transform active:scale-[.98] cursor-pointer">{voce.tipo === 'browser' ? 'Invia' : voce.tipo === 'pacchetti' ? 'Installa' : 'Esegui'}</button>
        <button type="button" onClick={() => decidi(voce.id, false)} className="rounded-xl border border-slate-700 px-5 py-2.5 text-slate-200 hover:bg-slate-800 cursor-pointer">Rifiuta</button>
        <button type="button" onClick={() => setChiusa(voci.map((v) => v.id).join())} className="px-3 py-2 text-slate-300 cursor-pointer">Più tardi</button>
        {voce.rinviata && <span className="ml-auto text-[13px] text-slate-400">Orb intanto fa altro</span>}
      </div>
    </div>, document.body);
}
