import { useState } from 'react';
import { Download, Trash2 } from 'lucide-react';
import { useLab } from '../../lab/contesto';
import type { LabEvent } from '../../lab/tipi';
import { RigaPasso } from '../Passi';
import { campo, Icona, Pagina, Sottoschede, Vuoto } from '../pannello';
import { Sfera } from '../Sfera';

const FILTRI = [['tutto', 'Tutto'], ['parole', 'Parole'], ['pensieri', 'Pensieri'], ['azioni', 'Azioni'], ['web', 'Web'], ['architetto', 'Tu']] as Array<['tutto' | 'parole' | 'pensieri' | 'azioni' | 'web' | 'architetto', string]>;
const giorno = (t: string) => { const d = new Date(t), oggi = new Date(), ieri = new Date(Date.now() - 86_400_000); return d.toDateString() === oggi.toDateString() ? 'Oggi' : d.toDateString() === ieri.toDateString() ? 'Ieri' : d.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' }); };

/** Cosa ha fatto Orb, dal più recente: parole, pensieri e ogni azione. */
export function Diario() {
  const { diaryFilter, diaryItems, diaryRun, diarySearch, exportEvents, runNames, setDiaryFilter, setDiaryRun, setDiarySearch, setEvents } = useLab();
  const voci = diaryItems.filter((e) => e.kind !== 'tick');
  return (
    <Pagina titolo="Diario" nota="Tutto quello che è successo, dal più recente." azione={<div className="flex gap-1"><Icona nome="Esporta" onClick={exportEvents}><Download /></Icona><Icona nome="Svuota il diario" onClick={() => { if (confirm('Cancellare tutto il diario?')) setEvents([]); }}><Trash2 /></Icona></div>}>
      <Sottoschede etichetta="Mostra" valore={diaryFilter} onScegli={setDiaryFilter} voci={FILTRI} />
      <div className="mb-8 flex flex-wrap gap-2">
        <input value={diarySearch} onChange={(e) => setDiarySearch(e.target.value)} aria-label="Cerca nel diario" placeholder="Cerca nel diario" className={`${campo} min-w-[200px] flex-1`} />
        {runNames.length > 1 && <select aria-label="Sessione" value={diaryRun} onChange={(e) => setDiaryRun(e.target.value)} className={`${campo} !w-auto`}><option value="__tutte">Tutte le sessioni</option>{runNames.map((r) => <option key={r} value={r}>{r}</option>)}</select>}
      </div>
      {voci.length === 0 && <Vuoto>Niente da mostrare.</Vuoto>}
      <div>{voci.map((e, i) => (
        <div key={`${e.t}-${i}`}>
          {(i === 0 || giorno(voci[i - 1].t) !== giorno(e.t)) && <h2 className="mb-5 mt-10 font-voce text-xl text-slate-100 first-letter:uppercase first:mt-0">{giorno(e.t)}</h2>}
          <Riga e={e} />
        </div>
      ))}</div>
    </Pagina>
  );
}

function Riga({ e }: { e: LabEvent }) {
  const { setViewer } = useLab();
  const [aperto, setAperto] = useState(false);
  const passi = e.steps ?? [];
  const orb = e.kind === 'orb';
  return (
    <div className="grid grid-cols-[46px_1fr] gap-4 pb-6">
      <time className="pt-0.5 text-right text-[13px] tabular-nums text-slate-500">{new Date(e.t).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}</time>
      <div className="min-w-0 border-l border-slate-800 pl-5">
        {!orb && <p className={`text-[15px] leading-relaxed ${e.kind === 'errore' ? 'text-red-300' : 'text-slate-300'}`}>{e.kind === 'architetto' && <span className="text-slate-500">Tu: </span>}{(e.text ?? '').replace(/^[^\p{L}\p{N}"«(]+/u, '')}</p>}
        {orb && <div className="flex gap-3"><span className="mt-1"><Sfera misura={16} /></span><div className="min-w-0 flex-1">
          {e.say && <p className={`voce !text-[17px] text-slate-100 [overflow-wrap:anywhere] ${aperto ? 'whitespace-pre-wrap' : 'line-clamp-3'}`}>{e.say}</p>}
          {!e.say && <p className="text-slate-400">Ha fatto qualcosa senza commentarlo.</p>}
          {(passi.length > 0 || e.thought || (e.say?.length ?? 0) > 220) && <button type="button" aria-expanded={aperto} onClick={() => setAperto((v) => !v)} className="mt-1 text-sm text-slate-500 hover:text-slate-300 cursor-pointer">{aperto ? 'Meno' : passi.length ? `${passi.length} ${passi.length === 1 ? 'azione' : 'azioni'}${e.thought ? ' e un pensiero' : ''}` : 'Di più'}</button>}
          {aperto && e.thought && <p className="mt-3 border-l-2 border-slate-700 pl-3 text-[15px] italic leading-relaxed text-slate-400">{e.thought}</p>}
          {aperto && passi.length > 0 && <div className="mt-3 space-y-1">{passi.map((p, i) => (
            <details key={i} className="rounded-xl border border-slate-800"><summary className="cursor-pointer list-none"><RigaPasso p={{ tool: p.tool, cosa: p.input.split('\n')[0], path: p.path }} /></summary>
              <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-words border-t border-slate-800 px-3 py-2.5 font-mono text-xs leading-relaxed text-slate-300">{p.input}</pre>{p.path && <button type="button" onClick={() => setViewer(p.path!)} className="px-3 pb-2.5 text-sm text-sky-300 cursor-pointer">Apri il file</button>}</details>
          ))}</div>}
        </div></div>}
      </div>
    </div>
  );
}
