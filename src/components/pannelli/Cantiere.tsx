import { Eraser, House, LandPlot, Undo2 } from 'lucide-react';
import { useLab } from '../../lab/contesto';
import type { Cantiere as Stato } from '../../lab/useMondo';
import { LUOGHI, MAX_STANZE_TUE, type LuogoTipo } from '../../mondo/catalogo';
import { TINTE } from '../isola/stanze';
import { campo } from '../pannello';

/** Chi può avere una stanza sua in questo progetto. */
export function usePadroni(): string[] { const { agentiVivi, isola } = useLab(); return ['Orb', ...agentiVivi.map((a) => a.name), ...(isola.invitati ?? []).map((o) => o.nome)]; }
export function DiChi({ valore, onCambia, etichetta = 'Di chi è' }: { valore: string; onCambia: (n: string) => void; etichetta?: string }) {
  const nomi = usePadroni(), { rooms } = useLab(), ha = (n: string) => (rooms as unknown as Array<{ di?: string }>).some((r) => r.di === n);
  return <label className="block space-y-1.5 text-sm text-slate-400"><span>{etichetta}</span><select value={valore} onChange={(e) => onCambia(e.target.value)} className={`${campo} !py-2`}><option value="">Di nessuno</option>{[...new Set([...nomi, valore])].filter(Boolean).map((n) => <option key={n} value={n}>{n}{ha(n) && n !== valore ? ', si trasferisce qui' : ''}</option>)}</select></label>;
}

const ATTREZZI: Array<[Stato['cosa'], string, string, typeof House]> = [['terreno', 'Terreno', 'Allarga l\'isola: erba, alberi e spiaggia ci crescono da soli. Staccato diventa un\'altra isola, col suo ponte', LandPlot], ['stanza', 'Stanza', 'Scegli che cos\'è, poi clicca dove la vuoi', House], ['togli', 'Togli', 'Una stanza torna terreno, il terreno torna mare', Eraser]];
/** La griglia dell'isola: si prende un attrezzo e si clicca sui riquadri che si accendono. Resta in mano finché non lo si posa. */
export function Cantiere() {
  const inPagina = (useLab() as { inPagina?: boolean }).inPagina;
  const { cantiere, faiMondo, rooms, setCantiere, setRoomMode } = useLab();
  const prendi = (cosa: Stato['cosa']) => { if (cantiere?.cosa === cosa) { setCantiere(null); return; } setRoomMode('arrange'); setCantiere({ cosa, tipo: cantiere?.tipo ?? 'vuota', nome: '', di: '' }); }, cambia = (x: Partial<Stato>) => setCantiere((c) => c && { ...c, ...x });
  const dentro = cantiere?.cosa === 'stanza' && !LUOGHI[cantiere.tipo as LuogoTipo]?.fuori, tipi = (Object.keys(LUOGHI) as LuogoTipo[]).filter((t) => t !== 'prato');
  return (
    <section aria-label="Costruire sulla griglia" className="space-y-3">
      <div className="grid grid-cols-3 gap-2">{ATTREZZI.map(([id, nome, , I]) => <button key={id} type="button" aria-pressed={cantiere?.cosa === id} onClick={() => prendi(id)} className={`flex flex-col items-center gap-1.5 rounded-2xl border px-2 py-3 text-sm font-semibold transition cursor-pointer active:scale-[.98] ${cantiere?.cosa === id ? 'border-slate-100 bg-slate-100 text-slate-950' : 'border-slate-800 bg-piano text-slate-100 hover:border-slate-600'}`}><I className="h-5 w-5" aria-hidden />{nome}</button>)}</div>
      {cantiere && <div className="entra space-y-3 rounded-2xl border border-slate-800 bg-piano p-3.5">
        <p className="text-sm leading-relaxed text-slate-300">{ATTREZZI.find(([id]) => id === cantiere.cosa)![2]}. Esc per posare l'attrezzo.</p>
        {cantiere.cosa === 'stanza' && <>
          <div role="radiogroup" aria-label="Che stanza" className="flex flex-wrap gap-1.5">{tipi.map((t) => { const l = LUOGHI[t]; return <button key={t} type="button" role="radio" aria-checked={cantiere.tipo === t} title={l.cosa} onClick={() => cambia({ tipo: t, ...(l.fuori ? { di: '' } : {}) })} className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-sm cursor-pointer transition ${cantiere.tipo === t ? 'border-slate-100 bg-slate-100 font-medium text-slate-950' : 'border-slate-700 text-slate-300 hover:border-slate-500'}`}><i className="h-2.5 w-2.5 rounded-full" style={{ background: t === 'stagno' ? '#58a9cc' : l.fuori ? '#7cb963' : TINTE[l.tema].muro }} />{t === 'vuota' ? 'Vuota' : l.nome}</button>; })}</div>
          <label className="block space-y-1.5 text-sm text-slate-400"><span>Nome, se vuoi. Per esempio Archivio clienti</span><input value={cantiere.nome} maxLength={30} onChange={(e) => cambia({ nome: e.target.value })} className={`${campo} !py-2`} /></label>
          {dentro && !inPagina && <DiChi valore={cantiere.di} onCambia={(di) => cambia({ di })} />}
          <p className="text-xs text-slate-500">{rooms.length} luoghi su {MAX_STANZE_TUE}</p>
        </>}
      </div>}
      {!inPagina && <button type="button" onClick={() => void faiMondo('annulla')} className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-slate-100 cursor-pointer"><Undo2 className="h-4 w-4" aria-hidden />Annulla l'ultima cosa fatta</button>}
    </section>
  );
}
