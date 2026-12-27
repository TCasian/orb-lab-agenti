import { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowUp, Footprints, X } from 'lucide-react';
import './index.css';
import { Messaggi } from './components/Conversazione';
import { Isola } from './components/isola/Isola';
import { Sfera } from './components/Sfera';
import { Cantiere } from './components/pannelli/Cantiere';
import { Negozio } from './components/pannelli/Negozio';
import { Sottoschede } from './components/pannello';
import { useMondo } from './lab/useMondo';
import { LabContext, type Lab } from './lab/contesto';
import { renderMarkdown } from './lab/markdown';
import { tipoMedia } from './lab/media';
import { impostaModelli } from './mondo/catalogo';
import type { ChatMessage } from './types';

/** La pagina che riceve un amico: la chat e l'isola com'erano quando è stata condivisa. Se è una fotografia non parla con nessun server; in diretta, solo con quello che l'ha servita. */
type Dati = { titolo: string; quando: string; messaggi: ChatMessage[]; isola: any | null; file: Record<string, { testo?: string; dati?: string }>; /** In diretta: si aggiorna, e forse si può scrivere. */ viva?: boolean; scrive?: boolean; entra?: boolean; costruisce?: boolean; /** A chi può scrivere. */ agenti?: string[] };
type Novita = { m: string; scrive: boolean; conIsola: boolean; entra: boolean; costruisce: boolean; agenti?: string[]; presenti: string[]; titolo?: string; messaggi?: ChatMessage[]; pensano?: string[]; finita?: boolean; errore?: string };
const dati = JSON.parse(document.getElementById('dati')!.textContent!) as Dati;
if (dati.isola) impostaModelli(dati.isola.modelli);
const veraFetch = window.fetch.bind(window), rispondi = (x: unknown) => new Response(JSON.stringify(x), { headers: { 'Content-Type': 'application/json' } });
const IO = (() => { let x = ''; try { x = sessionStorage.getItem('io') ?? ''; if (!x) { x = crypto.randomUUID(); sessionStorage.setItem('io', x); } } catch { x = crypto.randomUUID(); } return x; })();
const invia = async (dove: string, corpo: object) => { const r = await veraFetch(`${dove}?io=${IO}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) }), d = await r.json(); if (!r.ok) throw new Error(d.errore ?? 'non è andata'); return d; };
// L'isola parla come se avesse Orb dietro. In diretta le si dà la parte che spetta a un ospite; in una fotografia, sempre lo stesso momento.
window.fetch = async (u, o) => {
  const p = String(u);
  if (p.startsWith('/api/mondo?')) { const v = p.split('vStanze=')[1] ?? '0'; if (dati.viva) return veraFetch(`mondo?io=${IO}&vStanze=${v}`); const { rooms, modelli, ...resto } = dati.isola ?? {}; return rispondi({ cronaca: [], perTe: [], ospiti: [], invitati: [], ...resto, versione: 1, vStanze: 1, ...(v === '1' ? {} : { rooms, modelli }) }); }
  const m = /^\/api\/mondo\/(passo|fai|modifica)$/.exec(p); if (m && dati.viva) return veraFetch(`mondo/${m[1]}?io=${IO}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: o?.body });
  return rispondi({});
};

/** Segue la diretta: chiede, e il server risponde appena cambia qualcosa. */
function useDiretta() {
  const [d, setD] = useState({ titolo: dati.titolo, messaggi: dati.messaggi, conIsola: Boolean(dati.isola), entra: Boolean(dati.entra), costruisce: Boolean(dati.costruisce), agenti: dati.agenti ?? [], pensano: [] as string[], presenti: [] as string[], scrive: Boolean(dati.scrive), stato: 'ok' as 'ok' | 'persa' | 'finita' });
  useEffect(() => {
    if (!dati.viva) return; let vivo = true, m = '', buchi = 0;
    void (async () => { while (vivo) { try {
      const r = await veraFetch(`stato?io=${IO}&m=${m}`), n = await r.json() as Novita; if (!vivo) return;
      if (r.status === 410 || r.status === 404) { setD((x) => ({ ...x, stato: 'finita', pensano: [] })); return; } if (!r.ok) throw new Error(n.errore);
      buchi = 0; m = n.m;
      setD((x) => ({ ...x, stato: 'ok', scrive: n.scrive, presenti: n.presenti, ...(n.messaggi ? { messaggi: n.messaggi, titolo: n.titolo!, pensano: n.pensano! } : {}), conIsola: n.conIsola, entra: n.entra, costruisce: n.costruisce, agenti: n.agenti ?? [] }));
      await new Promise((s) => setTimeout(s, 150));
    } catch { if (++buchi > 2) setD((x) => ({ ...x, stato: 'persa' })); await new Promise((s) => setTimeout(s, Math.min(15_000, 1500 * buchi))); } } })();
    return () => { vivo = false; };
  }, []);
  return d;
}

const ricorda = () => { try { return localStorage.getItem('orb-amico') ?? ''; } catch { return ''; } };
function Condivisa() {
  const viva = useDiretta(), fondo = useRef<HTMLDivElement>(null), segue = useRef(true), [scaricati, setScaricati] = useState<Dati['file']>(dati.file), [nome, setNome] = useState(ricorda), [fissato, setFissato] = useState(false);
  const chiamato = (n: string) => { setNome(n); setFissato(true); try { localStorage.setItem('orb-amico', n); } catch { /* lo richiederà */ } };
  // In diretta si resta in fondo, a meno che l'amico non sia salito a rileggere.
  useEffect(() => { if (dati.viva && segue.current) fondo.current?.scrollIntoView({ block: 'end' }); }, [viva.messaggi, viva.pensano.length]);
  const [rooms, setRooms] = useState<any[]>(dati.isola?.rooms ?? []), mondo = useMondo({ rooms, setRooms } as never, { caps: {} } as never), [roomMode, setRoomMode] = useState<'interact' | 'arrange'>('interact'), [stanza, setStanza] = useState<string>(dati.isola?.rooms?.[0]?.id ?? '');
  const [regia, setRegia] = useState('*'), [vista, setVista] = useState<'chat' | 'isola'>('chat'), [lato, setLato] = useState<'chat' | 'costruisci'>('chat'), [aperto, setAperto] = useState<string | null>(null), [dentro, setDentro] = useState(false), [chiede, setChiede] = useState(false), [errore, setErrore] = useState('');
  const apri = (p: string) => { setAperto(p); if (dati.viva && !scaricati[p]) veraFetch(`file?io=${IO}&p=${encodeURIComponent(p)}`).then((r) => (r.ok ? r.json() : { testo: 'Questo file è troppo grande, o non c\'è più.' })).then((f) => setScaricati((x) => ({ ...x, [p]: f }))).catch(() => setAperto(null)); };
  const conIsola = viva.conIsola && rooms.length > 0, puoEntrare = Boolean(dati.viva) && viva.entra && conIsola && viva.stato !== 'finita';
  const entra = async (n = nome) => { if (n.trim().length < 2) { setChiede(true); return; } setErrore(''); try { chiamato((await invia('mondo/entra', { nome: n })).nome); setChiede(false); setDentro(true); setVista('isola'); mondo.setSguardo('io'); } catch (e) { setErrore((e as Error).message); setChiede(true); } };
  const esci = () => { setDentro(false); setLato('chat'); setRoomMode('interact'); mondo.setSguardo('libero'); mondo.setPiazza(null); mondo.setCantiere(null); void invia('mondo/esci', {}).catch(() => {}); };
  useEffect(() => { if (dentro && !puoEntrare) esci(); }, [dentro, puoEntrare]);
  useEffect(() => { if (!viva.costruisce) { setRoomMode('interact'); setLato('chat'); } }, [viva.costruisce]);
  // Preso un oggetto sul telefono, si torna a vedere l'isola per posarlo.
  useEffect(() => { if (mondo.piazza || mondo.cantiere) setVista('isola'); }, [mondo.piazza, mondo.cantiere?.cosa]);
  const niente = () => {}, gente = mondo.isola.abitanti, stanzaQui = rooms.find((r) => r.id === stanza) ?? rooms[0] ?? { furniture: [], builtObjects: [] };
  const chi = useMemo(() => [...new Map(viva.messaggi.filter((m) => m.role === 'assistant' && !m.amico).map((m) => [m.agentName ?? 'Orb', m.agentColor])).entries()], [viva.messaggi]);
  const lab = {
    ...mondo, rooms, setRooms, roomMode, setRoomMode: (x: any) => { if (viva.costruisce) setRoomMode(x); else mondo.avvisa('Adesso qui si può solo passeggiare.', 'male'); }, activeRoomId: stanza, setActiveRoomId: setStanza, activeRoom: stanzaQui, builtObjects: stanzaQui.builtObjects,
    // La chat: nomi e file, senza voce e senza niente da premere che non ci sia.
    agentiVivi: chi.filter(([n]) => n !== 'Orb').map(([name, color]) => ({ name, color })), fileContents: Object.fromEntries((dati.viva ? viva.messaggi.flatMap((m) => m.file ?? []) : Object.keys(dati.file)).map((p) => [p, ''])), setViewer: apri, inPagina: true, vaultBooks: [], ascolto: null, ascolta: null,
    activeCharacter: { name: 'Orb', colorTheme: { primary: '#8fb4ff' } }, daDecidere: 0, speech: '', mood: 'happy', orbBusy: viva.pensano.includes('Orb'), chiParla: null, pensano: viva.pensano, customObjects: [], resetCameraKey: 0, handleInteractBuiltObject: niente, handleEditBuiltObject: niente, setBuildFullscreen: niente,
    chatAperta: 'qui', chats: [{ id: 'qui', titolo: viva.titolo, messaggi: [] }], conversazioneCon: () => viva.messaggi.slice(-30), nuovaChat: niente,
    scriviIn: (t: string, a?: string) => { if (!viva.scrive) { mondo.avvisa('Adesso si può solo guardare.', 'male'); return; } void invia('scrivi', { nome, testo: t, ...(a ? { a } : {}) }).catch((e) => mondo.avvisa((e as Error).message, 'male')); },
    vista: lato === 'costruisci' ? 'stanza' : 'chat', vai: (v: string) => { if (v !== 'stanza') return; if (!viva.costruisce) { mondo.avvisa('Adesso qui si può solo passeggiare.', 'male'); return; } setLato('costruisci'); setVista('chat'); },
  } as unknown as Lab;
  const giorno = new Date(dati.quando).toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' }), tasto = (si: boolean) => `shrink-0 rounded-lg px-3 py-1.5 text-sm font-medium cursor-pointer transition-colors ${si ? 'bg-slate-100 text-slate-950' : 'bg-slate-950/65 text-slate-100 hover:bg-slate-950/85'}`;
  return (
    <LabContext.Provider value={lab}>
      <div className="flex h-[100dvh] flex-col overflow-hidden bg-fondo font-sans text-slate-200">
        <header className="flex shrink-0 items-center gap-3 border-b border-slate-800 px-4 py-3 sm:px-6">
          <Sfera misura={24} /><div className="min-w-0 flex-1"><h1 className="truncate font-voce text-lg font-semibold leading-tight text-slate-50">{viva.titolo}</h1><p className="truncate text-[13px] text-slate-500">{!dati.viva ? `Condivisa il ${giorno} da Orb Lab` : viva.stato === 'finita' ? 'La diretta è finita' : viva.stato === 'persa' ? 'Collegamento perso, riprovo' : <><i aria-hidden className="respira mr-1.5 inline-block h-2 w-2 rounded-full bg-red-500" />In diretta{viva.presenti.length > 1 ? `, con ${viva.presenti.join(', ')}` : ''}</>}</p></div>
          {dentro && <button type="button" onClick={esci} className="shrink-0 rounded-lg px-3 py-1.5 text-sm font-medium text-slate-300 hover:bg-slate-800 cursor-pointer">Esci dall'isola</button>}
          {conIsola && <div role="tablist" aria-label="Cosa guardare" className="flex gap-1 rounded-xl bg-slate-900 p-1 lg:hidden">{(['chat', 'isola'] as const).map((v) => <button key={v} type="button" role="tab" aria-selected={vista === v} onClick={() => setVista(v)} className={`rounded-lg px-3 py-1.5 text-sm font-medium cursor-pointer ${vista === v ? 'bg-slate-100 text-slate-950' : 'text-slate-300'}`}>{v === 'isola' ? 'Isola' : dentro && lato === 'costruisci' ? 'Costruisci' : 'Chat'}</button>)}</div>}
        </header>
        <div className="flex min-h-0 flex-1">
          <div className={`flex min-h-0 min-w-0 flex-1 flex-col ${dentro ? 'lg:max-w-[372px]' : ''} ${conIsola && vista === 'isola' ? 'max-lg:hidden' : ''}`}>
            {dentro && viva.costruisce && <div className="shrink-0 px-4 pt-3"><Sottoschede etichetta="Pannello" valore={lato} onScegli={setLato} voci={[['chat', 'Chat'], ['costruisci', 'Costruisci']]} /></div>}
            {dentro && lato === 'costruisci' ? <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 pb-10 pt-2"><Cantiere /><Negozio /></div> : <>
              <main onScroll={(e) => { const t = e.currentTarget; segue.current = t.scrollHeight - t.scrollTop - t.clientHeight < 120; }} className="min-h-0 flex-1 overflow-y-auto"><div className={`mx-auto w-full max-w-[760px] space-y-6 pb-16 pt-8 ${dentro ? 'px-4' : 'px-5 sm:px-8'}`}><Messaggi l={viva.messaggi} />{viva.pensano.map((n) => <p key={n} role="status" className="flex items-center gap-3 font-voce text-lg text-slate-300"><Sfera misura={24} attiva />{n} ci pensa</p>)}<div ref={fondo} /></div></main>
              {dati.viva && viva.stato !== 'finita' && <Scrivi puo={viva.scrive} agenti={viva.agenti} nome={nome} fissato={fissato} onNome={setNome} onChiamato={chiamato} />}</>}
          </div>
          {conIsola && <section aria-label="L'isola" className={`relative min-h-0 lg:p-3 lg:pl-0 ${dentro ? 'lg:flex-1' : 'lg:w-[46%]'} ${vista === 'isola' ? 'flex-1' : 'max-lg:hidden'}`}><div className="relative h-full overflow-hidden bg-slate-900 lg:rounded-xl">
            <Isola accanto={false} rivedi={dentro ? 0 : 1} regia={regia} />
            {!dentro && <>
              {puoEntrare && (chiede ? <form onSubmit={(e) => { e.preventDefault(); void entra(); }} className="entra absolute left-1/2 top-4 flex w-[min(340px,92%)] -translate-x-1/2 flex-wrap items-center gap-2 rounded-xl bg-slate-950/90 p-3"><input autoFocus aria-label="Il tuo nome sull'isola" value={nome} maxLength={24} onChange={(e) => setNome(e.target.value)} placeholder="Come ti chiami?" className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-campo px-3 py-2 text-[15px] text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none" /><button type="submit" disabled={nome.trim().length < 2} className="rounded-lg bg-[#ffd24a] px-4 py-2 text-sm font-semibold text-[#1a1605] cursor-pointer disabled:opacity-40">Entra</button>{errore && <p role="alert" className="w-full text-sm text-red-300">{errore}</p>}</form>
                : <button type="button" onClick={() => void entra()} className="absolute left-1/2 top-4 inline-flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-xl bg-[#ffd24a] px-5 py-2.5 text-[15px] font-semibold text-[#1a1605] shadow-lg cursor-pointer transition hover:brightness-105 active:scale-95"><Footprints className="h-4 w-4" aria-hidden />Entra nell'isola</button>)}
              <div className="absolute inset-x-3 bottom-3 flex gap-1.5 overflow-x-auto [scrollbar-width:none]"><button type="button" aria-pressed={regia === '*'} onClick={() => setRegia('*')} className={tasto(regia === '*')}>Tutta l'isola</button><button type="button" aria-pressed={!regia} onClick={() => setRegia('')} className={tasto(!regia)}>Gira libero</button>{gente.map((a) => <button key={a.id} type="button" aria-pressed={regia === a.id} onClick={() => setRegia(a.id)} className={tasto(regia === a.id)}>{a.nome}</button>)}</div></>}
          </div></section>}
        </div>
        {aperto && scaricati[aperto] && <Aperto p={aperto} f={scaricati[aperto]} onChiudi={() => setAperto(null)} />}
      </div>
    </LabContext.Provider>
  );
}
/** La casella dell'amico. La prima volta dice come si chiama. */
function Scrivi({ puo, agenti, nome, fissato, onNome, onChiamato }: { puo: boolean; agenti: string[]; nome: string; fissato: boolean; onNome: (n: string) => void; onChiamato: (n: string) => void }) {
  const [t, setT] = useState(''), [errore, setErrore] = useState(''), [manda, setManda] = useState(false), [scelto, setA] = useState(''), a = agenti.includes(scelto) ? scelto : agenti[0] ?? '';
  if (!puo) return <p className="shrink-0 border-t border-slate-800 px-5 py-3 text-center text-sm text-slate-400">Adesso si può solo guardare.</p>;
  const spedisci = async () => { if (!t.trim() || manda) return; setManda(true); setErrore(''); try { onChiamato((await invia('scrivi', { nome, testo: t, ...(a ? { a } : {}) })).nome); setT(''); } catch (e) { setErrore(e instanceof TypeError ? 'Non è partito: controlla la connessione.' : (e as Error).message); } finally { setManda(false); } };
  return (
    <form onSubmit={(e) => { e.preventDefault(); void spedisci(); }} className="mx-auto w-full max-w-[760px] shrink-0 px-3 pb-[max(12px,env(safe-area-inset-bottom))] sm:px-6">
      {errore && <p role="alert" className="px-2 pb-1.5 text-sm text-red-300">{errore}</p>}
      <div className="rounded-[22px] border border-slate-700 bg-campo p-2 focus-within:border-slate-600">
        {!fissato && <input aria-label="Il tuo nome" value={nome} maxLength={24} onChange={(e) => onNome(e.target.value)} placeholder="Il tuo nome" className="mb-1 w-full border-b border-slate-800 bg-transparent px-3 py-2 text-[15px] text-slate-100 placeholder:text-slate-500 focus:outline-none" />}
        {agenti.length > 0 && <div role="group" aria-label="A chi scrivi" className="mb-1 flex gap-1 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">{agenti.map((n) => <button key={n} type="button" aria-pressed={a === n} onClick={() => setA(n)} className={`shrink-0 rounded-lg px-3 py-1.5 text-sm font-medium cursor-pointer transition-colors ${a === n ? 'bg-slate-100 text-slate-950' : 'text-slate-300 hover:bg-slate-800'}`}>{n}</button>)}</div>}
        <div className="flex items-end gap-2"><textarea aria-label="Scrivi nella chat" rows={1} maxLength={2000} value={t} onChange={(e) => { setT(e.target.value); e.target.style.height = '0'; e.target.style.height = `${Math.min(160, e.target.scrollHeight)}px`; }} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void spedisci(); } }} placeholder={a && a !== 'Tutti' ? `Scrivi a ${a}` : 'Scrivi nella chat'} className="min-w-0 flex-1 resize-none bg-transparent px-3 py-2 text-base text-slate-100 placeholder:text-slate-500 focus:outline-none" />
          <button type="submit" aria-label="Invia" disabled={!t.trim() || nome.trim().length < 2 || manda} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-950 cursor-pointer disabled:cursor-default disabled:opacity-25"><ArrowUp className="h-[18px] w-[18px]" strokeWidth={2.4} /></button></div>
      </div>
    </form>
  );
}
function Aperto({ p, f, onChiudi }: { p: string; f: { testo?: string; dati?: string }; onChiudi: () => void }) {
  const t = tipoMedia(p), nome = p.split('/').at(-1);
  return (
    <div role="dialog" aria-modal="true" aria-label={nome} onClick={(e) => { if (e.target === e.currentTarget) onChiudi(); }} onKeyDown={(e) => { if (e.key === 'Escape') onChiudi(); }} className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-3 sm:p-8">
      <div className="flex max-h-full w-full max-w-[900px] flex-col overflow-hidden rounded-2xl border border-slate-700 bg-piano"><div className="flex items-center gap-3 border-b border-slate-800 px-4 py-2.5"><b className="min-w-0 flex-1 truncate font-semibold text-slate-50">{nome}</b><button type="button" autoFocus aria-label="Chiudi" onClick={onChiudi} className="rounded-lg p-2 text-slate-300 hover:bg-slate-800 cursor-pointer"><X className="h-5 w-5" /></button></div>
        <div className="grid min-h-0 flex-1 place-items-center overflow-auto">{f.dati ? (t === 'video' ? <video src={f.dati} controls className="max-h-[78dvh] max-w-full" /> : t === 'audio' ? <audio src={f.dati} controls className="m-8 w-[min(480px,80%)]" /> : t === 'foto' ? <img src={f.dati} alt={nome} className="max-h-[78dvh] max-w-full" /> : <a href={f.dati} download={nome} className="m-10 underline">Scarica {nome}</a>)
          : /\.html?$/i.test(p) ? <iframe title={nome} srcDoc={f.testo} sandbox="allow-scripts" className="h-[78dvh] w-full bg-white" /> : /\.md$/i.test(p) ? <div className="md-view w-full max-w-[720px] self-start p-6" dangerouslySetInnerHTML={{ __html: renderMarkdown(f.testo ?? '') }} /> : <pre className="w-full self-start whitespace-pre-wrap p-5 font-mono text-[13px] [overflow-wrap:anywhere]">{f.testo}</pre>}</div></div>
    </div>
  );
}
createRoot(document.getElementById('root')!).render(<Condivisa />);
