import { useState } from 'react';
import { Clapperboard, Puzzle, BookOpen, Bot, ChevronsUpDown, Folder, FolderOpen, TreePalm, Inbox, KeyRound, ListTodo, MessageCircle, PanelLeft, Pencil, Search, Settings2, Sparkles, SquarePen, Target, Trash2, X, Repeat } from 'lucide-react';
import { FRA, GRUPPO } from '../lab/useOrb';
import { useLab } from '../lab/contesto';
import { coloreOspite } from '../mondo/catalogo';
import { messaggio } from '../lab/rete';
import type { Vista } from '../lab/tipi';
import { mmss, useAdesso } from '../lab/useAdesso';
import { staFacendo } from './Passi';
import { Icona } from './pannello';
import { Sfera } from './Sfera';

export const VOCI_MENU: Array<[Vista, string, typeof TreePalm]> = [
  ['obiettivo', 'Obiettivo', Target], ['workflow', 'Workflow', Repeat], ['chat', 'Conversazione', MessageCircle], ['stanza', 'Isola', TreePalm], ['agenti', 'Agenti', Bot], ['abilita', 'Abilità', Puzzle], ['file', 'File', FolderOpen], ['registra', 'Registra', Clapperboard],
];
/** Le pagine che senza isola non hanno senso. */
export const VISTE_ISOLA: Vista[] = ['stanza', 'registra'];
/** Si usano di rado: stanno dentro Impostazioni, e si trovano anche con Ctrl K. */
export const VOCI_ALTRE: Array<[Vista, string, typeof TreePalm]> = [['memoria', 'Ricordi', Sparkles], ['compiti', 'Compiti per te', ListTodo], ['accessi', 'Accessi', KeyRound], ['diario', 'Diario', BookOpen]];

/** Il menu a sinistra. Stretto mostra solo le icone; sul telefono è un cassetto. */
export function Laterale({ stretto, onStretto, cassetto, onChiudi, onCerca }: { stretto: boolean; onStretto: () => void; cassetto: boolean; onChiudi: () => void; onCerca: () => void }) {
  const { daDecidere, vai, vista, progetti: { soloChat } } = useLab();
  const dentro = VOCI_ALTRE.some(([v]) => v === vista) ? 'impostazioni' : vista;
  const voce = (v: Vista, nome: string, I: typeof TreePalm, conto = 0) => (
    <button key={v} type="button" title={stretto ? nome : undefined} aria-label={nome} aria-current={dentro === v ? 'page' : undefined} onClick={() => { vai(v); onChiudi(); }}
      className={`group/v relative flex h-10 w-full items-center gap-3 rounded-xl px-[11px] text-[15px] transition-colors cursor-pointer ${dentro === v ? 'bg-slate-800 font-medium text-slate-50' : 'text-slate-300 hover:bg-slate-800/60 hover:text-slate-100'}`}>
      <I className={`h-[18px] w-[18px] shrink-0 ${dentro === v ? '' : 'text-slate-400 group-hover/v:text-slate-200'}`} aria-hidden />
      <span className={`truncate ${stretto ? 'lg:hidden' : ''}`}>{nome}</span>
      {conto > 0 && <span className={`rounded-full bg-sky-500 px-1.5 text-center text-xs font-semibold leading-5 tabular-nums text-slate-950 ${stretto ? 'lg:absolute lg:right-0.5 lg:top-0 lg:px-1 lg:text-[10px] lg:leading-4' : ''} ml-auto min-w-5`}>{conto}</span>}
    </button>
  );
  return (
    <>
      {cassetto && <button type="button" aria-label="Chiudi il menu" onClick={onChiudi} className="fixed inset-0 z-40 bg-black/45 lg:hidden" />}
      <aside aria-label="Menu" className={`fixed inset-y-0 left-0 z-50 flex w-[272px] shrink-0 flex-col border-r border-slate-800 bg-lato px-2.5 pb-[max(10px,env(safe-area-inset-bottom))] pt-3 transition-[transform,width] duration-300 ease-morbido lg:static lg:z-auto lg:translate-x-0 ${cassetto ? 'translate-x-0 shadow-alto' : '-translate-x-full'} ${stretto ? 'lg:w-[62px]' : 'lg:w-[244px]'}`}>
        <div className="mb-4 flex h-9 items-center gap-2.5 pl-2">
          <span className={stretto ? 'lg:hidden' : ''}><Sfera misura={24} /></span>
          <span className={`font-voce text-[22px] font-medium leading-none tracking-tight text-slate-50 ${stretto ? 'lg:hidden' : ''}`}>Orb Lab</span>
          <span className="flex-1" />
          <Icona nome={stretto ? 'Allarga il menu' : 'Stringi il menu'} onClick={onStretto} className={`max-lg:!hidden ${stretto ? '-ml-1.5 mr-auto' : ''}`}><PanelLeft /></Icona>
          <Icona nome="Chiudi il menu" onClick={onChiudi} className="lg:!hidden"><X /></Icona>
        </div>
        <Progetto stretto={stretto} onScelta={onChiudi} />
        <button type="button" onClick={() => { onChiudi(); onCerca(); }} title={stretto ? 'Cerca' : undefined} aria-label="Cerca" className={`mb-3 flex h-10 items-center gap-3 rounded-xl px-[11px] text-[15px] text-slate-400 transition-colors hover:bg-slate-800/60 hover:text-slate-100 cursor-pointer ${stretto ? '' : 'border border-slate-800'}`}>
          <Search className="h-[18px] w-[18px] shrink-0" aria-hidden /><span className={stretto ? 'lg:hidden' : ''}>Cerca</span><kbd className={`ml-auto hidden font-sans text-xs text-slate-500 lg:block ${stretto ? 'lg:hidden' : ''}`}>Ctrl K</kbd>
        </button>
        <nav aria-label="Sezioni" className="min-h-0 flex-1 space-y-0.5 overflow-y-auto">{VOCI_MENU.filter(([v]) => !soloChat || !VISTE_ISOLA.includes(v)).map(([v, n, I]) => voce(v, n, I))}<ListaChat stretto={stretto} onScelta={onChiudi} /></nav>
        <div className="space-y-0.5 border-t border-slate-800 pt-2">
          {voce('richieste', 'Richieste', Inbox, daDecidere)}
          {voce('impostazioni', 'Impostazioni', Settings2)}
        </div>
        <Stato stretto={stretto} />
      </aside>
    </>
  );
}

/** Il progetto aperto, sempre in vista, e il modo più breve per passare a un altro. */
function Progetto({ stretto, onScelta }: { stretto: boolean; onScelta: () => void }) {
  const { avvisa, progetti: p, vai, vista } = useLab(), [aperta, setAperta] = useState(false), qui = p.aperto, altri = p.elenco.progetti.filter((x) => x.id !== p.elenco.attivo).slice(0, 6), tutti = () => { setAperta(false); vai('progetti'); onScelta(); };
  if (!qui) return null;
  return (
    <div className="mb-2">
      <button type="button" aria-expanded={aperta} aria-label={`Progetto: ${qui.nome}`} title={stretto ? qui.nome : undefined} onClick={() => (altri.length && !stretto ? setAperta((a) => !a) : tutti())} className={`flex h-11 w-full items-center gap-3 rounded-xl px-[11px] text-left transition-colors cursor-pointer ${aperta || vista === 'progetti' ? 'bg-slate-800' : 'bg-slate-800/45 hover:bg-slate-800'}`}>
        <Folder className="h-[18px] w-[18px] shrink-0" style={{ color: qui.colore }} fill="currentColor" fillOpacity={0.25} aria-hidden /><span className={`min-w-0 flex-1 truncate text-[15px] font-medium text-slate-100 ${stretto ? 'lg:hidden' : ''}`}>{qui.nome}</span><ChevronsUpDown className={`h-4 w-4 shrink-0 text-slate-500 ${stretto ? 'lg:hidden' : ''}`} aria-hidden />
      </button>
      {aperta && !stretto && <div className="entra mt-1 space-y-0.5 rounded-xl border border-slate-800 bg-piano p-1">
        {altri.map((x) => <button key={x.id} type="button" disabled={Boolean(p.apre)} onClick={() => void p.apri(x.id).catch((e) => avvisa(messaggio(e), 'male'))} className="flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-sm text-slate-300 hover:bg-slate-800 hover:text-slate-50 cursor-pointer disabled:opacity-50"><Folder className="h-4 w-4 shrink-0" style={{ color: x.colore }} aria-hidden /><span className="truncate">{p.apre === x.id ? 'Apro' : x.nome}</span></button>)}
        <button type="button" onClick={tutti} className="flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-sm text-slate-400 hover:bg-slate-800 hover:text-slate-100 cursor-pointer">Tutti i progetti, o uno nuovo</button>
      </div>}
    </div>
  );
}

/** Le chat, dalla più recente. Ognuna ha la sua storia e il suo interlocutore. */
function ListaChat({ stretto, onScelta }: { stretto: boolean; onScelta: () => void }) {
  const { agentiVivi, activeCharacter, apriChat, chatAperta, chats, eliminaChat, nuovaChat, rinominaChat, vai, vista, vita } = useLab();
  const [cambia, setCambia] = useState<{ id: string; titolo: string } | null>(null), [via, setVia] = useState<string | null>(null);
  const occupata = vita.stato.occupata ? vita.stato.occupata.chat ?? 'prima' : null;
  const colore = (chi: string) => (chi === 'Orb' ? activeCharacter.colorTheme.primary : chi === 'tutti' ? '#94a3b8' : chi === GRUPPO ? '#d1a12a' : chi === FRA ? '#64748b' : agentiVivi.find((a) => a.name === chi)?.color ?? coloreOspite(chi));
  const salva = () => { if (cambia?.titolo.trim()) rinominaChat(cambia.id, cambia.titolo); setCambia(null); };
  const nuova = () => { nuovaChat(); vai('chat'); onScelta(); };
  return (
    <section aria-label="Chat" className="pt-4">
      <div className={`mb-1 flex items-center justify-between pl-[11px] pr-1 ${stretto ? 'lg:hidden' : ''}`}><h2 className="text-[13px] font-medium text-slate-500">Chat</h2><Icona nome="Nuova chat" onClick={nuova} className="!h-8 !w-8 [&_svg]:!h-4 [&_svg]:!w-4"><SquarePen /></Icona></div>
      {stretto && <button type="button" title="Nuova chat" aria-label="Nuova chat" onClick={nuova} className="hidden h-10 w-full items-center rounded-xl px-[11px] text-slate-400 hover:bg-slate-800/60 hover:text-slate-100 cursor-pointer lg:flex"><SquarePen className="h-[18px] w-[18px]" aria-hidden /></button>}
      <ul className={`space-y-0.5 ${stretto ? 'lg:hidden' : ''}`}>
        {[...chats].sort((a, b) => b.t.localeCompare(a.t)).map((c) => { const qui = c.id === chatAperta && vista === 'chat', nome = c.titolo || 'Nuova chat'; return (
          <li key={c.id} className={`group/c relative flex items-center rounded-xl text-sm transition-colors ${qui ? 'bg-slate-800 text-slate-50' : 'text-slate-300 hover:bg-slate-800/60'}`}>
            {cambia?.id === c.id ? <input autoFocus aria-label="Nome della chat" value={cambia.titolo} maxLength={60} onChange={(e) => setCambia({ id: c.id, titolo: e.target.value })} onBlur={salva} onKeyDown={(e) => { if (e.key === 'Enter') salva(); else if (e.key === 'Escape') setCambia(null); }} className="m-1 h-7 min-w-0 flex-1 rounded-lg border border-sky-500 bg-campo px-2 text-slate-100 focus:outline-none" />
              : via === c.id ? <div role="alertdialog" aria-label={`Eliminare ${nome}?`} className="flex h-9 flex-1 items-center gap-1 pl-[11px] pr-1"><span className="flex-1 truncate">Eliminarla?</span><button type="button" autoFocus onClick={() => { eliminaChat(c.id); setVia(null); }} className="rounded-lg px-2 py-1 font-medium text-red-300 hover:bg-red-500/10 cursor-pointer">Elimina</button><button type="button" onClick={() => setVia(null)} className="rounded-lg px-2 py-1 hover:bg-slate-700 cursor-pointer">No</button></div>
              : <>
                <button type="button" aria-current={qui ? 'page' : undefined} title={c.conChi === FRA ? `${nome}: si scrivono fra loro` : `${nome}, con ${c.conChi === 'tutti' ? 'tutti' : c.conChi === GRUPPO ? 'chi lavora all\'obiettivo' : c.conChi}`} onClick={() => { apriChat(c.id); vai('chat'); onScelta(); }} className="flex h-9 min-w-0 flex-1 items-center gap-2.5 pl-[14px] pr-2 text-left cursor-pointer">
                  <i aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${occupata === c.id ? 'animate-pulse' : ''}`} style={{ background: colore(c.conChi) }} /><span className={`truncate ${c.nuovi && !qui ? 'font-semibold text-slate-50' : ''}`}>{nome}</span>
                  {c.nuovi > 0 && c.id !== chatAperta && <b aria-label={`${c.nuovi} da leggere`} className="ml-auto rounded-full bg-sky-500 px-1.5 text-[11px] font-semibold leading-[17px] text-slate-950 group-focus-within/c:hidden group-hover/c:hidden">{c.nuovi}</b>}
                </button>
                <span className="hidden shrink-0 pr-1 group-focus-within/c:flex group-hover/c:flex max-lg:flex">
                  <Icona nome={`Rinomina ${nome}`} onClick={() => setCambia({ id: c.id, titolo: c.titolo })} className="!h-7 !w-7 [&_svg]:!h-3.5 [&_svg]:!w-3.5"><Pencil /></Icona>
                  <Icona nome={`Elimina ${nome}`} onClick={() => (c.messaggi.length ? setVia(c.id) : eliminaChat(c.id))} className="!h-7 !w-7 [&_svg]:!h-3.5 [&_svg]:!w-3.5"><Trash2 /></Icona>
                </span>
              </>}
          </li>); })}
      </ul>
    </section>
  );
}

/** Come sta Orb adesso, sempre a portata d'occhio, e il modo per fermarla. */
function Stato({ stretto }: { stretto: boolean }) {
  const { fermaChiamate, vai, vita } = useLab();
  const { autonoma, inCoda, lavoro, motivo, occupata, prossimo } = vita.stato;
  const ora = useAdesso(Boolean(occupata || prossimo));
  const passo = occupata?.passi.at(-1);
  const titolo = !vita.collegata ? 'Orb non risponde' : occupata ? (passo ? staFacendo(passo.tool) : 'Sta pensando') : prossimo ? (lavoro ? 'Continua il lavoro' : 'Riposa') : autonoma ? 'Sveglia' : 'Ti ascolta';
  const sotto = !vita.collegata ? 'Si sta riavviando, o è spento' : occupata ? `${mmss(Math.max(0, (ora - occupata.da) / 1000))}${inCoda ? `, ${inCoda} in attesa` : ''}` : prossimo ? `fra ${mmss(Math.max(0, (prossimo - ora) / 1000))}` : 'Autonomia spenta';
  return (
    <div role="status" title={motivo || undefined} className={`mt-2 flex items-center gap-3 rounded-2xl p-2 ${stretto ? '' : 'bg-slate-800/50'}`}>
      <button type="button" onClick={() => vai('chat')} aria-label="Vai alla conversazione" className="shrink-0 rounded-full p-0.5 cursor-pointer"><Sfera misura={26} attiva={Boolean(occupata)} colore={vita.collegata ? undefined : '#e5675b'} /></button>
      <div className={`min-w-0 flex-1 leading-tight ${stretto ? 'lg:hidden' : ''}`}><p className="truncate text-sm font-medium text-slate-100">{titolo}</p><p className="truncate text-[13px] tabular-nums text-slate-500">{sotto}</p></div>
      {!occupata && vita.collegata && <button type="button" title="Svegliala adesso" onClick={() => void vita.regola({ sveglia: true })} className={`rounded-lg px-2 py-1 text-sm text-slate-300 hover:bg-slate-700 hover:text-slate-50 cursor-pointer ${stretto ? 'lg:hidden' : ''}`}>Sveglia</button>}
      {occupata && <button type="button" onClick={fermaChiamate} className={`rounded-lg px-2 py-1 text-sm text-slate-300 hover:bg-slate-700 hover:text-slate-50 cursor-pointer ${stretto ? 'lg:hidden' : ''}`}>Ferma</button>}
    </div>
  );
}
