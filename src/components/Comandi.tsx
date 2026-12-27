import { useEffect, useMemo, useRef, useState } from 'react';
import { FolderOpen, MessageCircle, SquarePen, CornerDownLeft, FileText, Hammer, TreePalm, Moon, Search, Settings2, Square } from 'lucide-react';
import { useLab } from '../lab/contesto';
import { VISTE_ISOLA, VOCI_ALTRE, VOCI_MENU } from './Laterale';
import { SEZIONI } from './Impostazioni';

type Voce = { id: string; nome: string; gruppo: string; I: typeof TreePalm; fai: () => void };
const piatto = (t: string) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Ctrl+K: ogni pagina, impostazione, file e azione, a poche lettere di distanza. */
export function Comandi({ onChiudi }: { onChiudi: () => void }) {
  const { apriChat, chats, diskMeta, fermaChiamate, nuovaChat, progetti, setBuildFullscreen, setViewer, vai, vita } = useLab();
  const [q, setQ] = useState('');
  const [scelta, setScelta] = useState(0);
  const lista = useRef<HTMLDivElement>(null);
  const tutte = useMemo<Voce[]>(() => [
    ...[...VOCI_MENU, ...VOCI_ALTRE].filter(([v]) => !progetti.soloChat || !VISTE_ISOLA.includes(v)).map(([v, nome, I]) => ({ id: v, nome, gruppo: 'Vai a', I, fai: () => vai(v) })),
    { id: 'progetti', nome: 'Progetti', gruppo: 'Vai a', I: FolderOpen, fai: () => vai('progetti') },
    ...progetti.elenco.progetti.filter((p) => p.id !== progetti.elenco.attivo).map((p) => ({ id: `p-${p.id}`, nome: `Apri ${p.nome}`, gruppo: 'Progetti', I: FolderOpen, fai: () => void progetti.apri(p.id).catch(() => vai('progetti')) })),
    { id: 'nuova', nome: 'Nuova chat', gruppo: 'Azioni', I: SquarePen, fai: () => { nuovaChat(); vai('chat'); } },
    { id: 'aut', nome: vita.stato.autonoma ? "Spegni l'autonomia" : "Accendi l'autonomia", gruppo: 'Azioni', I: Moon, fai: () => void vita.regola({ autonoma: !vita.stato.autonoma }) },
    { id: 'ferma', nome: 'Ferma Orb', gruppo: 'Azioni', I: Square, fai: fermaChiamate },
    ...(progetti.soloChat ? [] : [{ id: 'costr', nome: 'Costruisci un oggetto 3D', gruppo: 'Azioni', I: Hammer, fai: () => setBuildFullscreen(true) }]),
    ...chats.filter((c) => c.messaggi.length).map((c) => ({ id: `c-${c.id}`, nome: c.titolo || 'Chat', gruppo: 'Chat', I: MessageCircle, fai: () => { apriChat(c.id); vai('chat'); } })),
    ...SEZIONI.map(([s, nome]) => ({ id: `i-${s}`, nome, gruppo: 'Impostazioni', I: Settings2, fai: () => vai('impostazioni', s) })),
    ...diskMeta.filter((f) => !f.dir).sort((a, b) => b.mtime - a.mtime).map((f) => ({ id: f.path, nome: f.path, gruppo: 'File', I: FileText, fai: () => setViewer(f.path) })),
  ], [diskMeta, vita.stato.autonoma, chats, progetti.elenco]);
  const parole = piatto(q).split(/\s+/).filter(Boolean);
  const viste = tutte.filter((v) => parole.every((p) => piatto(`${v.nome} ${v.gruppo}`).includes(p))).slice(0, q ? 30 : 16);
  useEffect(() => setScelta(0), [q]);
  useEffect(() => { lista.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' }); }, [scelta]);
  const vaiA = (v?: Voce) => { if (!v) return; onChiudi(); v.fai(); };
  return (
    <div className="fixed inset-0 z-[90] flex items-start justify-center bg-black/40 px-4 pt-[14vh]" onClick={onChiudi}>
      <div role="dialog" aria-label="Cerca" onClick={(e) => e.stopPropagation()} className="entra w-full max-w-[600px] overflow-hidden rounded-3xl border border-slate-700 bg-piano shadow-alto">
        <div className="flex items-center gap-3 border-b border-slate-800 px-5">
          <Search className="h-5 w-5 shrink-0 text-slate-500" aria-hidden />
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} role="combobox" aria-expanded aria-controls="comandi" aria-label="Cerca pagine, file e azioni" placeholder="Cerca pagine, file e azioni"
            onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); setScelta((s) => Math.min(viste.length - 1, s + 1)); } else if (e.key === 'ArrowUp') { e.preventDefault(); setScelta((s) => Math.max(0, s - 1)); } else if (e.key === 'Enter') { e.preventDefault(); vaiA(viste[scelta]); } else if (e.key === 'Escape') onChiudi(); }}
            className="h-14 min-w-0 flex-1 bg-transparent text-[17px] text-slate-100 placeholder:text-slate-500 focus:outline-none" />
        </div>
        <div ref={lista} id="comandi" role="listbox" className="max-h-[46vh] overflow-y-auto p-2">
          {viste.length === 0 && <p className="px-3 py-8 text-center text-slate-500">Niente con questo nome.</p>}
          {viste.map((v, i) => (
            <div key={v.id}>
              {(i === 0 || viste[i - 1].gruppo !== v.gruppo) && <p className="px-3 pb-1 pt-3 text-[13px] text-slate-500 first:pt-1">{v.gruppo}</p>}
              <button type="button" role="option" aria-selected={i === scelta} onMouseMove={() => setScelta(i)} onClick={() => vaiA(v)} className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[15px] cursor-pointer ${i === scelta ? 'bg-slate-800 text-slate-50' : 'text-slate-300'}`}>
                <v.I className="h-[18px] w-[18px] shrink-0 text-slate-400" aria-hidden /><span className="min-w-0 flex-1 truncate">{v.nome}</span>{i === scelta && <CornerDownLeft className="h-4 w-4 text-slate-500" aria-hidden />}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
