import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, X } from 'lucide-react';
import { Media } from '../Media';
import { indirizzo, pesa, tipoMedia } from '../../lab/media';
import { Icona } from '../pannello';
import { useLab } from '../../lab/contesto';
import { renderMarkdown } from '../../lab/markdown';
import { leggi, manda, messaggio } from '../../lab/rete';

/** Un file aperto: anteprima, sorgente, modifica e versioni precedenti. */
export function Visore() {
  const { viewer } = useLab();
  return viewer ? <Aperto viewer={viewer} /> : null;
}
/** "2026-12-24T10-20-30-123Z.v" diventa una data leggibile. */
const quando = (nome: string) => new Date(nome.replace(/^(\d{4}-\d\d-\d\d)T(\d\d)-(\d\d)-(\d\d)-(\d+)Z\.v$/, '$1T$2:$3:$4.$5Z')).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'medium' });

function Aperto({ viewer }: { viewer: string }) {
  const { bozzaFile, diskMeta, fileContents, loadDisk, mtimeOf, paginaHtml, setBozzaFile, setFileContents, setViewer, setViewerMode, vaultBooks, viewerMode } = useLab();
  const [versioni, setVersioni] = useState<Array<{ nome: string; byte: number }>>([]);
  const contenuto = fileContents[viewer], media = tipoMedia(viewer), v = mtimeOf[viewer] ?? 0, suo = diskMeta.find((f) => f.path === viewer);
  // Le frecce passano al file dopo dello stesso genere, come in una galleria.
  const fila = media ? diskMeta.filter((f) => !f.dir && tipoMedia(f.path) === media).sort((a, b) => b.mtime - a.mtime).map((f) => f.path) : [], qui = fila.indexOf(viewer), vai = (n: number) => { const p = fila[qui + n]; if (p) setViewer(p); }, vaiRef = useRef(vai); vaiRef.current = vai;
  useEffect(() => { const h = (e: KeyboardEvent) => { if (e.key === 'Escape') setViewer(null); else if (!/^(VIDEO|AUDIO|TEXTAREA|INPUT|SELECT)$/.test((e.target as HTMLElement)?.tagName ?? '') && /^Arrow(Left|Right)$/.test(e.key)) vaiRef.current(e.key === 'ArrowRight' ? 1 : -1); }; window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, [setViewer]);
  useEffect(() => { let vivo = true; leggi(`/api/files/versions?path=${encodeURIComponent(viewer)}`).then((d) => { if (vivo) setVersioni(d.versioni); }).catch(() => {}); return () => { vivo = false; }; }, [viewer, contenuto]);
  const torna = async (versione: string) => {
    if (!versione || !confirm(`Rimettere la versione del ${quando(versione)}? Quella di adesso resta fra le precedenti.`)) return;
    try { const d = await manda('/api/files/restore', { path: viewer, versione }); setFileContents((c) => ({ ...c, [viewer]: d.contenuto })); setBozzaFile(null); await loadDisk(); } catch (e) { alert(messaggio(e)); }
  };
  return (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-3 sm:p-8" onClick={() => setViewer(null)}>
          <div role="dialog" aria-label={viewer} className="entra w-full max-w-5xl h-full max-h-[92dvh] flex flex-col rounded-3xl bg-piano border border-slate-700 shadow-alto overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2 px-5 py-3 border-b border-slate-800">
              <span className="min-w-0 flex-1"><span className="block truncate font-medium text-slate-50">{viewer.split('/').at(-1)}</span><span className="block truncate text-[13px] text-slate-500">{viewer.split('/').slice(0, -1).join(' / ')}</span></span>
              {(/\.(md|html?)$/i.test(viewer)) && (
                <div className="flex rounded-full bg-slate-800 p-1 text-sm">
                  {(['anteprima', 'sorgente'] as const).map((m) => (
                    <button key={m} onClick={() => setViewerMode(m)} className={`px-3 py-1 rounded-full first-letter:uppercase cursor-pointer ${viewerMode === m ? 'bg-piano text-slate-50 shadow-sm' : 'text-slate-400'}`}>{m === 'anteprima' ? 'Anteprima' : 'Sorgente'}</button>
                  ))}
                </div>
              )}
              {/\.html?$/i.test(viewer) && <a href={`/stanza/${viewer}`} target="_blank" rel="noreferrer" className="hidden rounded-xl border border-slate-700 px-3 py-1.5 text-sm text-slate-200 hover:bg-slate-800 sm:block">Apri a parte</a>}
              {media && fila.length > 1 && <span className="flex items-center text-[13px] tabular-nums text-slate-400"><Icona nome="Precedente" disabled={qui <= 0} onClick={() => vai(-1)}><ChevronLeft /></Icona>{qui + 1} di {fila.length}<Icona nome="Successivo" disabled={qui >= fila.length - 1} onClick={() => vai(1)}><ChevronRight /></Icona></span>}
              <a href={indirizzo(viewer, v)} download={viewer.split('/').at(-1)} title="Scarica" aria-label="Scarica" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-800 hover:text-slate-100"><Download className="h-[18px] w-[18px]" /></a>
              <Icona nome="Chiudi" onClick={() => setViewer(null)}><X /></Icona>
            </div>
            <div className="flex-1 min-h-0 overflow-auto">
              {media ? <Media key={viewer} path={viewer} v={v} /> : /\.html?$/i.test(viewer) && viewerMode === 'anteprima' ? (
                paginaHtml ? <iframe key={viewer} title={viewer} srcDoc={paginaHtml} sandbox="allow-scripts allow-forms allow-modals" style={{ colorScheme: 'light' }} className="w-full h-full bg-white" /> : <p className="p-5 text-sm text-slate-300">Carico la pagina…</p>
              ) : /\.md$/i.test(viewer) && viewerMode === 'anteprima' ? (
                <div className="mx-auto px-6 py-8 md-view" onClick={(e) => { const t = (e.target as HTMLElement).closest('[data-wiki]') as HTMLElement | null; if (t) { const name = t.dataset.wiki!; const hit = vaultBooks.find((v) => v.replace(/^vault\//, '').replace(/\.md$/, '') === name) ?? Object.keys(fileContents).find((k) => k.endsWith(`/${name}.md`)); if (hit) setViewer(hit); } }} dangerouslySetInnerHTML={{ __html: renderMarkdown(fileContents[viewer] ?? '') }} />
              ) : (
                <textarea key={viewer} value={bozzaFile ?? fileContents[viewer] ?? ''} onChange={(e) => setBozzaFile(e.target.value)} spellCheck={false} className="block w-full h-full px-5 py-4 text-sm font-mono text-slate-100 bg-transparent resize-none outline-none" />
              )}
            </div>
            <div className="px-5 py-2.5 border-t border-slate-800 flex items-center gap-3 text-[13px] text-slate-500">
              <span>{media ? pesa(suo?.size) : `${(bozzaFile ?? fileContents[viewer] ?? '').length} caratteri`}{mtimeOf[viewer] ? ` · modificato ${new Date(mtimeOf[viewer]).toLocaleString('it-IT')}` : ''}</span>
              {!media && versioni.length > 0 && <select aria-label="Versioni precedenti" value="" onChange={(e) => void torna(e.target.value)} className="ml-auto rounded-md border border-slate-700 bg-slate-900 px-2 py-1"><option value="">Versioni precedenti ({versioni.length})</option>{versioni.map((v) => <option key={v.nome} value={v.nome}>{quando(v.nome)} · {v.byte} byte</option>)}</select>}
              {!media && viewerMode === 'sorgente' && bozzaFile !== null && <button onClick={async () => { const path = viewer; const content = bozzaFile ?? ''; try { const r = await fetch('/api/stanza/write', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Orb-Architetto': '1' }, body: JSON.stringify({ path, content }) }); const d = await r.json(); if (!r.ok) throw new Error(d.error || 'errore'); setFileContents((cc) => ({ ...cc, [path]: content })); setBozzaFile(null); } catch (e) { alert('Non salvato: ' + String(e instanceof Error ? e.message : e)); } }} className="rounded-xl bg-slate-100 px-4 py-1.5 font-medium text-slate-950 cursor-pointer">Salva</button>}
            </div>
          </div>
        </div>
  );
}
