import { useEffect, useState } from 'react';
import { coloreOspite } from '../../mondo/catalogo';
import { ChevronRight, FileCode2, FileText, Folder, Globe, ImageIcon, RotateCw, Search, Table2, Trash2 } from 'lucide-react';
import { useLab } from '../../lab/contesto';
import { firstLine } from '../../lab/markdown';
import type { TreeNode } from '../../lib/fileTree';
import { manda, messaggio } from '../../lab/rete';
import { Bottone, campo, Icona, Pagina, Vuoto } from '../pannello';
import { Miniatura } from '../Media';
import { pesa, tipoMedia, type TipoMedia } from '../../lab/media';

const icona = (n: string) => (/\.html?$/i.test(n) ? Globe : /\.(png|jpe?g|webp|gif|svg)$/i.test(n) ? ImageIcon : /\.(csv|json)$/i.test(n) ? Table2 : /\.(md|txt)$/i.test(n) ? FileText : FileCode2);
const fa = (ms: number) => { const m = Math.round((Date.now() - ms) / 60_000); return m < 1 ? 'adesso' : m < 60 ? `${m} min fa` : m < 1440 ? `${Math.round(m / 60)} h fa` : new Date(ms).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' }); };

/** Ciò che Orb ha scritto: gli ultimi lavori davanti, poi note e cartelle. */
export function File() {
  const { isola, swarmAgents, archSearch, diskMeta, fileContents, fileTree, loadDisk, matchArch, mtimeOf, setArchSearch, setViewer, vaultBooks, avvisa, progetti } = useLab();
  const [via, setVia] = useState<{ tipo: 'chi' | 'file'; id: string; nome: string; dir?: boolean } | null>(null), [tolto, setTolto] = useState<{ id: string; testo: string } | null>(null);
  const elimina = async () => {
    if (!via) return; const v = via; setVia(null);
    try { const r = await manda<{ id?: string; testo?: string }>(v.tipo === 'chi' ? '/api/stanza/elimina-chi' : '/api/stanza/elimina', v.tipo === 'chi' ? { cartella: v.id } : { path: v.id }); setTolto(r.id ? { id: r.id, testo: r.testo ?? `${v.nome} è nel cestino.` } : null); if (!r.id) avvisa(r.testo ?? 'Fatto.'); if (v.tipo === 'chi') { setChi(''); void progetti.aggiorna(); } } catch (e) { avvisa(messaggio(e), 'male'); }
    void loadDisk().catch(() => {});
  };
  const rimetti = async () => { if (!tolto) return; try { await manda('/api/stanza/rimetti', { id: tolto.id }); setTolto(null); } catch (e) { avvisa(messaggio(e), 'male'); } void loadDisk().catch(() => {}); };
  const [gira, setGira] = useState(false);
  useEffect(() => { void loadDisk().catch(() => {}); }, []);
  // Ognuno scrive nella sua cartella: agenti/<nome>. Tutto il resto è di Orb.
  const [chi, setChi] = useState(''), slug = (n: string) => n.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''), cartelle = [...new Set(diskMeta.filter((f) => !f.dir).map((f) => /^agenti\/([^/]+)\//.exec(f.path)?.[1]).filter((x): x is string => Boolean(x)))].sort();
  const persone = cartelle.map((c) => { const o = (isola.invitati ?? []).find((x) => slug(x.nome) === c), a = swarmAgents.find((x) => slug(x.name) === c); return { id: c, nome: o?.nome ?? a?.name ?? c, colore: o ? coloreOspite(o.nome) : a?.color ?? '#94a3b8', n: diskMeta.filter((f) => !f.dir && f.path.startsWith(`agenti/${c}/`)).length }; });
  const scelta = chi === 'orb' || persone.some((p) => p.id === chi) ? chi : '', suo = (p: string) => (!scelta ? true : scelta === 'orb' ? !p.startsWith('agenti/') : p.startsWith(`agenti/${scelta}/`)), nome = persone.find((p) => p.id === scelta)?.nome ?? 'Orb';
  const albero = scelta === 'orb' ? fileTree.filter((n) => n.path !== 'agenti') : scelta ? fileTree.find((n) => n.path === 'agenti')?.children.find((n) => n.path === `agenti/${scelta}`)?.children ?? [] : fileTree;
  const [genere, setGenere] = useState<TipoMedia | ''>(''), [tutti, setTutti] = useState(false), media = diskMeta.filter((f) => !f.dir && tipoMedia(f.path) && suo(f.path) && matchArch(f.path) && !/(^|\/)(te?mp|frames?|\.pacchetti|node_modules)\//.test(f.path)).sort((a, b) => Number(tipoMedia(b.path) === 'video') - Number(tipoMedia(a.path) === 'video') || b.mtime - a.mtime), quanti = (t: TipoMedia) => media.filter((f) => tipoMedia(f.path) === t).length, vede = media.filter((f) => !genere || tipoMedia(f.path) === genere), mostra = tutti ? vede.slice(0, 120) : vede.slice(0, 8);
  const recenti = diskMeta.filter((f) => !f.dir && !tipoMedia(f.path) && suo(f.path) && !/python-runs|progetti\/prove|board\.md/.test(f.path) && matchArch(f.path)).sort((a, b) => b.mtime - a.mtime).slice(0, 6);
  return (
    <Pagina larga titolo="File" nota="Quello che Orb, gli agenti e i Claude hanno scritto in questo progetto. Sta sul tuo computer."
      azione={<div className="flex w-full items-center gap-2 sm:w-auto"><label className="relative min-w-0 flex-1 sm:w-72"><Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden /><input value={archSearch} onChange={(e) => setArchSearch(e.target.value)} aria-label="Cerca nei file" placeholder="Cerca nome o testo" className={`${campo} !pl-10`} /></label><Icona nome="Rileggi dal disco" onClick={() => { setGira(true); void loadDisk().finally(() => window.setTimeout(() => setGira(false), 500)); }}><RotateCw className={gira ? 'animate-spin' : ''} /></Icona></div>}>
      {persone.length > 0 && <div role="radiogroup" aria-label="Di chi" className="mb-5 flex flex-wrap gap-2">{[{ id: '', nome: 'Tutti', colore: '', n: 0 }, { id: 'orb', nome: 'Orb', colore: '#5aa9ff', n: diskMeta.filter((f) => !f.dir && !f.path.startsWith('agenti/')).length }, ...persone].map((p) => <button key={p.id} type="button" role="radio" aria-checked={scelta === p.id} onClick={() => setChi(p.id)} className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm transition-colors cursor-pointer ${scelta === p.id ? 'border-slate-100 bg-slate-100 text-slate-950' : 'border-slate-700 text-slate-300 hover:border-slate-600 hover:bg-slate-800'}`}>{p.colore && <i className="h-2.5 w-2.5 rounded-full" style={{ background: p.colore }} />}{p.nome}{p.id && <span className="tabular-nums opacity-60">{p.n}</span>}</button>)}</div>}
      {tolto && <p role="status" className="entra mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-slate-700 bg-piano px-4 py-2.5 text-sm text-slate-300"><span className="min-w-0 flex-1">{tolto.testo}</span><button type="button" onClick={() => void rimetti()} className="font-medium text-slate-100 underline underline-offset-2 cursor-pointer">Rimetti {/cartella/.test(tolto.testo) ? 'i file' : ''}</button><button type="button" onClick={() => setTolto(null)} className="text-slate-500 hover:text-slate-200 cursor-pointer">Chiudi</button></p>}
      {scelta && scelta !== 'orb' && !via && <div className="mb-6 flex justify-end"><Bottone tono="pericolo" onClick={() => setVia({ tipo: 'chi', id: scelta, nome })}><span className="inline-flex items-center gap-2"><Trash2 className="h-4 w-4" aria-hidden />Elimina {nome}</span></Bottone></div>}
      {via && <div role="alertdialog" aria-label={`Eliminare ${via.nome}?`} className="entra mb-6 flex flex-wrap items-center gap-3 rounded-2xl border border-red-500/30 bg-red-500/5 p-4 text-[15px] text-slate-200"><span className="min-w-[26ch] flex-1">{via.tipo === 'chi' ? (() => { const o = (isola.invitati ?? []).some((x) => slug(x.nome) === via.id), a = swarmAgents.some((x) => slug(x.name) === via.id), n = persone.find((p) => p.id === via.id)?.n ?? 0, quanti = n === 1 ? 'il suo file finisce' : `i suoi ${n} file finiscono`; return o ? `${via.nome} esce da questo progetto e ${quanti} nel cestino. Il suo ponte resta: puoi rimetterlo da Agenti.` : a ? `${via.nome} smette di lavorare e sparisce, e ${quanti} nel cestino.` : `Di ${via.nome} resta solo la cartella: ${quanti} nel cestino.`; })() : `${via.nome}${via.dir ? ' e tutto ciò che contiene' : ''} va nel cestino. Si può rimettere.`}</span><Bottone tono="pericolo" onClick={() => void elimina()}>Elimina</Bottone><Bottone onClick={() => setVia(null)}>Annulla</Bottone></div>}
      {media.length > 0 && <section className="mb-10">
        <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2"><h2 className="font-semibold text-slate-100">Da vedere e ascoltare</h2><div role="radiogroup" aria-label="Genere" className="flex flex-wrap gap-1">{([['', 'Tutto', media.length], ['video', 'Video', quanti('video')], ['foto', 'Immagini', quanti('foto')], ['audio', 'Audio', quanti('audio')], ['pdf', 'PDF', quanti('pdf')]] as Array<[TipoMedia | '', string, number]>).filter(([k, , n]) => !k || n).map(([k, n, q]) => <button key={k} type="button" role="radio" aria-checked={genere === k} onClick={() => setGenere(k)} className={`rounded-lg px-2.5 py-1 text-sm cursor-pointer ${genere === k ? 'bg-slate-800 font-medium text-slate-50' : 'text-slate-400 hover:text-slate-100'}`}>{n} <span className="tabular-nums opacity-70">{q}</span></button>)}</div></div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{mostra.map((f) => <button key={f.path} type="button" onClick={() => setViewer(f.path)} className="group overflow-hidden rounded-2xl border border-slate-800 bg-piano text-left transition-colors hover:border-slate-600 cursor-pointer"><span className="block aspect-video overflow-hidden"><Miniatura path={f.path} v={f.mtime} /></span><span className="block px-3 py-2"><span className="block truncate text-[14px] font-medium text-slate-100">{f.path.split('/').at(-1)}</span><span className="block truncate text-xs text-slate-500">{fa(f.mtime)}, {pesa(f.size)}</span></span></button>)}</div>
        {vede.length > 8 && <button type="button" onClick={() => setTutti((x) => !x)} className="mt-3 text-sm text-slate-400 underline underline-offset-4 hover:text-slate-100 cursor-pointer">{tutti ? 'Mostra meno' : `Mostra tutti, ${vede.length}`}</button>}
      </section>}
      {recenti.length === 0 && media.length > 0 ? null : recenti.length === 0 ? <Vuoto>{archSearch ? 'Nessun file con queste parole.' : `Ancora niente di ${scelta ? nome : 'nessuno'}.`}</Vuoto> : (
        <section className="mb-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {recenti.map((f) => { const I = icona(f.path); return (
            <button key={f.path} type="button" onClick={() => setViewer(f.path)} className="group flex h-40 flex-col overflow-hidden rounded-2xl border border-slate-800 bg-piano text-left transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-slate-700 hover:shadow-piano cursor-pointer">
              <span className="min-h-0 flex-1 overflow-hidden whitespace-pre-wrap break-words px-4 pt-3.5 font-mono text-[11px] leading-[1.55] text-slate-500 [mask-image:linear-gradient(#000_45%,transparent)]">{(fileContents[f.path] ?? '').slice(0, 420)}</span>
              <span className="flex items-center gap-2.5 px-4 pb-3 pt-1"><I className="h-4 w-4 shrink-0 text-slate-400" aria-hidden /><span className="min-w-0 flex-1 truncate text-[15px] font-medium text-slate-100">{f.path.split('/').at(-1)}</span><span className="shrink-0 text-xs text-slate-500">{!scelta && f.path.startsWith('agenti/') ? `${persone.find((p) => f.path.startsWith(`agenti/${p.id}/`))?.nome ?? ''}, ` : ''}{fa(f.mtime)}</span></span>
            </button>); })}
        </section>
      )}
      {(!scelta || scelta === 'orb') && vaultBooks.some(matchArch) && (
        <section className="mb-10">
          <h2 className="mb-3 font-semibold text-slate-100">Note di Orb</h2>
          <div className="divide-y divide-slate-800 border-y border-slate-800">
            {vaultBooks.filter(matchArch).slice().reverse().map((p) => (
              <button key={p} type="button" onClick={() => setViewer(p)} className="flex w-full items-baseline gap-4 px-1 py-3 text-left transition-colors hover:bg-slate-800/40 cursor-pointer">
                <span className="w-40 shrink-0 truncate font-voce text-lg text-slate-100">{p.replace(/^vault\/|\.md$/g, '')}</span><span className="min-w-0 flex-1 truncate text-sm text-slate-500">{firstLine(fileContents[p])}</span><span className="shrink-0 text-xs text-slate-500">{fa(mtimeOf[p] ?? 0)}</span>
              </button>
            ))}
          </div>
        </section>
      )}
      {albero.length > 0 && <section><h2 className="mb-2 font-semibold text-slate-100">{scelta ? `Tutto di ${nome}` : 'Tutte le cartelle'}</h2><Rami nodi={albero} livello={0} onElimina={(n) => { const m = /^agenti\/([^/]+)$/.exec(n.path); setVia(m && n.dir ? { tipo: 'chi', id: m[1], nome: persone.find((p) => p.id === m[1])?.nome ?? m[1] } : { tipo: 'file', id: n.path, nome: n.name, dir: n.dir }); document.querySelector('main')?.scrollTo({ top: 0, behavior: 'smooth' }); }} /></section>}
    </Pagina>
  );
}

function Rami({ nodi, livello, onElimina }: { nodi: TreeNode[]; livello: number; onElimina: (n: TreeNode) => void }) {
  const { archSearch, matchArch, openDirs, setOpenDirs, setViewer } = useLab();
  const combacia = (n: TreeNode): boolean => (n.dir ? n.children.some(combacia) : matchArch(n.path));
  return (
    <ul>
      {nodi.filter((n) => (archSearch ? combacia(n) : true)).map((n) => {
        const aperta = archSearch ? true : openDirs[n.path] ?? livello === 0;
        const I = n.dir ? Folder : icona(n.name);
        return (
          <li key={n.path}>
            <div className="group/r flex items-center rounded-lg hover:bg-slate-800/60">
            <button type="button" aria-expanded={n.dir ? aperta : undefined} onClick={() => (n.dir ? setOpenDirs((o) => ({ ...o, [n.path]: !aperta })) : setViewer(n.path))} style={{ paddingLeft: 8 + livello * 20 }} className="flex h-9 min-w-0 flex-1 items-center gap-2.5 rounded-lg pr-3 text-left text-[15px] text-slate-300 hover:text-slate-100 cursor-pointer">
              <ChevronRight className={`h-4 w-4 shrink-0 text-slate-500 transition-transform ${n.dir ? (aperta ? 'rotate-90' : '') : 'invisible'}`} aria-hidden /><I className="h-4 w-4 shrink-0 text-slate-400" aria-hidden /><span className="truncate">{n.name}</span>
            </button>
            {!['agenti', 'vault'].includes(n.path) && <Icona nome={`Elimina ${n.name}`} onClick={() => onElimina(n)} className="!h-8 !w-8 opacity-0 focus-visible:opacity-100 group-hover/r:opacity-100 max-lg:opacity-60 [&_svg]:!h-4 [&_svg]:!w-4"><Trash2 /></Icona>}
            </div>
            {n.dir && aperta && <Rami nodi={n.children} livello={livello + 1} onElimina={onElimina} />}
          </li>
        );
      })}
    </ul>
  );
}
