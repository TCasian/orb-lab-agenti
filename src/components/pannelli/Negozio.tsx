import { Pencil, Plus, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLab } from '../../lab/contesto';
import { diSerie, LUOGHI, MAX_OGGETTI_STANZA, OGGETTI, voce, type LuogoTipo } from '../../mondo/catalogo';
import { SCUOLA } from '../../mondo/scuola';
import { miniature } from '../isola/miniature';
import { Bottone, campo, Corpo, Sezione } from '../pannello';
import { Officina } from './Officina';

const FILTRI = ['Tutti', 'Scuola', 'Dentro', 'Fuori', 'Tuoi'] as const;
/** Il catalogo: si sceglie un oggetto, poi si clicca sull'isola dove metterlo. */
export function Negozio() {
  /** Nella pagina di un amico: si prende dal catalogo, ma non si creano modelli né programmi. */
  const inPagina = (useLab() as { inPagina?: boolean }).inPagina;
  const { activeRoom, builtObjects, modelli, piazza, setBuildFullscreen, setPiazza, setRoomMode } = useLab();
  const [img, setImg] = useState<Record<string, string>>({}), [cerca, setCerca] = useState(''), [filtro, setFiltro] = useState<(typeof FILTRI)[number]>('Tutti');
  /** Il modello aperto nell'officina: null chiusa, vuoto uno nuovo. */
  const [officina, setOfficina] = useState<string | null>(null);
  const tipi = [...new Set([...Object.keys(modelli).filter((k) => !diSerie(k)), ...Object.keys(SCUOLA), ...Object.keys(OGGETTI)])], firma = tipi.map((k) => `${k}${modelli[k]?.t ?? ''}`).join();
  useEffect(() => { const t = window.setTimeout(() => setImg(miniature(tipi)), 60); return () => window.clearTimeout(t); }, [firma]);
  if (officina !== null) return <Officina key={officina} tipo={officina || undefined} onChiudi={() => setOfficina(null)} />;

  const fuori = Boolean(LUOGHI[(activeRoom as { luogo?: LuogoTipo }).luogo ?? 'studio']?.fuori), qui = activeRoom.furniture.length + builtObjects.length, q = cerca.trim().toLowerCase();
  const altrove = (k: string) => Number(diSerie(k) && voce(k)!.dove !== 'ovunque' && (voce(k)!.dove === 'fuori') !== fuori);
  const visti = tipi.filter((k) => { const v = voce(k); return v && (!q || `${v.nome} ${v.cosa}`.toLowerCase().includes(q)) && (filtro === 'Tutti' || (filtro === 'Tuoi' ? Boolean(modelli[k]) : filtro === 'Scuola' ? k in SCUOLA : v.dove === 'ovunque' || v.dove === filtro.toLowerCase())); })
    // Prima ciò che di solito sta in un posto come questo.
    .sort((a, b) => altrove(a) - altrove(b));
  const prendi = (kind: string) => { if (piazza?.kind === kind) { setPiazza(null); return; } setRoomMode('arrange'); setPiazza({ kind }); };
  return (
    <Corpo>
      <p className="-mt-1 text-sm leading-relaxed text-slate-400">{piazza ? <>Clicca sull'isola per mettere <b className="text-slate-100">{voce(piazza.kind)?.nome}</b>. R lo gira, Maiusc e clic ne mette più di uno, Esc annulla.</> : `Scegli un oggetto, poi clicca dove lo vuoi: qualsiasi stanza va bene.${qui >= MAX_OGGETTI_STANZA ? ' Questa stanza è piena.' : ''}`}</p>
      {!inPagina && <Bottone tono="primario" onClick={() => { setPiazza(null); setOfficina(''); }}><span className="inline-flex items-center gap-2"><Plus className="h-4 w-4" aria-hidden />Crea un modello con l'AI</span></Bottone>}
      <label className="relative block"><Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-500" aria-hidden /><input aria-label="Cerca un oggetto" placeholder="Cerca un oggetto" value={cerca} onChange={(e) => setCerca(e.target.value)} className={`${campo} !pl-10`} /></label>
      <div role="radiogroup" aria-label="Quali oggetti" className="flex flex-wrap gap-1.5">{FILTRI.map((f) => <button key={f} type="button" role="radio" aria-checked={filtro === f} onClick={() => setFiltro(f)} className={`rounded-full px-3 py-1 text-sm cursor-pointer ${filtro === f ? 'bg-slate-800 font-medium text-slate-50' : 'text-slate-400 hover:text-slate-100'}`}>{f}</button>)}</div>
      {!visti.length && <p className="text-sm text-slate-400">{filtro === 'Tuoi' && !q ? "Qui vanno i modelli che crei o cambi con un'AI." : 'Nessun oggetto con questo nome.'}</p>}
      <div className="grid grid-cols-2 gap-2">
        {visti.map((k) => { const v = voce(k)!; return (
          <div key={k} className={`group relative rounded-2xl border bg-piano transition ${piazza?.kind === k ? 'border-sky-500 ring-2 ring-sky-500/25' : 'border-slate-800 hover:border-slate-600'}`}>
            <button type="button" title={v.cosa} aria-pressed={piazza?.kind === k} onClick={() => prendi(k)} className="flex w-full flex-col items-center p-2.5 text-center cursor-pointer active:scale-[.98]">
              {img[k] ? <img src={img[k]} alt="" className="h-20 w-20 transition-transform duration-300 group-hover:scale-110" /> : <span className="h-20 w-20 animate-pulse rounded-xl bg-slate-800/60" />}
              <span className="mt-1 text-[13px] font-semibold leading-tight text-slate-100">{v.nome}</span>
              {modelli[k] && <span className="text-xs text-slate-400">{diSerie(k) ? 'Aspetto cambiato' : `Di ${modelli[k].di === 'Architetto' ? 'te' : modelli[k].di}`}</span>}
            </button>
            {!inPagina && !(k in SCUOLA) && <button type="button" title={`Cambia il modello: ${v.nome}`} aria-label={`Cambia il modello: ${v.nome}`} onClick={() => { setPiazza(null); setOfficina(k); }} className="absolute right-1.5 top-1.5 rounded-lg p-1.5 text-slate-500 hover:bg-slate-800 hover:text-slate-100 cursor-pointer"><Pencil className="h-3.5 w-3.5" aria-hidden /></button>}
          </div>); })}
      </div>
      {!inPagina && <Sezione titolo="Un oggetto che lancia uno script" nota="Lo monti pezzo per pezzo e gli colleghi un programma vero."><Bottone onClick={() => setBuildFullscreen(true)}>Apri il laboratorio 3D</Bottone></Sezione>}
    </Corpo>
  );
}
