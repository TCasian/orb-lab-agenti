import { inBreve } from '../mondo/breve';
import { coloreOspite } from '../mondo/catalogo';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AlarmClock, ArrowUp, Check, ChevronRight, Copy, FileCode2, FileText, Mic, Moon, Square, Volume2 } from 'lucide-react';
import { FRA, GRUPPO, taggati } from '../lab/useOrb';
import { useLab } from '../lab/contesto';
import { IDEE_CHAT } from '../lab/costanti';
import { tipoMedia } from '../lab/media';
import { manda, messaggio } from '../lab/rete';
import { renderMarkdown } from '../lab/markdown';
import { mmss, useAdesso } from '../lab/useAdesso';
import type { ChatMessage } from '../types';
import { Condividi, InDiretta } from './Condividi';
import { LavoroDiGruppo, LavoroInCorso } from './LavoroInCorso';
import { OrbMascot } from './OrbMascot';
import { iconaDi, RigaPasso, staFacendo } from './Passi';
import { Icona } from './pannello';
import { Sfera } from './Sfera';

const saluto = () => { const h = new Date().getHours(); return h < 5 ? 'Ancora in piedi?' : h < 13 ? 'Buongiorno.' : h < 18 ? 'Buon pomeriggio.' : 'Buonasera.'; };

/** La conversazione con Orb: il centro di tutto. */
export function Conversazione({ conStanza }: { conStanza: boolean }) {
  const { activeCharacter, chatAperta, chats, rispondono, scriviIn, chat, chatEndRef, chatInput, handPose, orbError, mood, setChatInput, vita } = useLab();
  const visibili = chat.filter((m) => m.shown);
  // Se Orb sta rispondendo in un'altra chat qui non si vede: lo dice il menu.
  const occupata = vita.stato.occupata && (vita.stato.occupata.chat ?? 'prima') === chatAperta ? vita.stato.occupata : null;
  const manda = (t: string) => { setChatInput(''); void scriviIn(t); };
  // All'apertura si è già in fondo; poi si scorre dolcemente a ogni messaggio nuovo.
  const visti = useRef(0);
  useLayoutEffect(() => {
    const n = visibili.length;
    if (n > visti.current) chatEndRef.current?.scrollIntoView({ behavior: visti.current === 0 ? 'instant' : 'smooth', block: 'end' });
    visti.current = n;
  }, [visibili.length]);
  const attivo = Boolean(occupata) || rispondono.length > 0;
  useEffect(() => { if (attivo) chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [attivo]);

  if (visibili.length === 0 && !occupata) return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto px-5 py-10">
      <div className="entra w-full max-w-[700px]">
        {!conStanza && <div className="mx-auto mb-5 w-[132px]"><OrbMascot size="100%" mood={mood} mouth="smile" handPose={handPose} speed={1} colorTheme={activeCharacter.colorTheme} yaw={14} pitch={-4} roll={0} /></div>}
        <h1 className="mb-8 text-center font-voce text-[clamp(32px,4.6vw,46px)] font-normal leading-[1.12] tracking-[-0.015em] text-slate-50">{saluto()}<br /><span className="text-slate-400">Cosa facciamo oggi?</span></h1>
        {orbError && <Errore testo={orbError} />}
        <Scrivi valore={chatInput} onCambia={setChatInput} onManda={manda} />
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          {IDEE_CHAT.map(([nome, testo]) => <button key={nome} type="button" onClick={() => manda(testo)} className="rounded-full border border-slate-700 px-3.5 py-1.5 text-sm text-slate-300 transition-colors hover:border-slate-600 hover:bg-slate-800 hover:text-slate-100 cursor-pointer">{nome}</button>)}
        </div>
      </div>
    </div>
  );

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div className={`hidden shrink-0 items-center gap-3 border-b border-slate-800 px-5 py-2.5 lg:flex ${conStanza ? '' : 'pr-24'}`}><p className="min-w-0 flex-1 truncate text-[15px] font-medium text-slate-300">{chats.find((c) => c.id === chatAperta)?.titolo || 'Nuova chat'}</p><InDiretta /><Condividi /></div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-[760px] space-y-6 px-5 pb-10 pt-8 sm:px-8">
          {chatAperta === GRUPPO ? <ChatGruppo l={visibili} /> : <Messaggi l={visibili} />}
          {occupata && <InCorso />}
          {rispondono.map((r, i) => <p key={`${r.nome}${i}`} role="status" className="entra flex items-center gap-3 font-voce text-lg text-slate-300"><Sfera misura={24} colore={r.colore} attiva />{r.nome} ci pensa</p>)}
          {orbError && <Errore testo={orbError} />}
          <div ref={chatEndRef} className="scroll-mb-10" />
        </div>
      </div>
      <div className="mx-auto w-full max-w-[760px] shrink-0 px-3 pb-3 sm:px-6 sm:pb-5">
        <LavoroInCorso chat={chatAperta} />
        <LavoroDiGruppo chat={chatAperta} />
        {chatAperta.startsWith(FRA) ? <p className="px-2 py-3 text-center text-sm text-slate-400">Qui si scrivono fra loro. Leggi solo tu: per rispondere, scrivi a uno dei due.</p> : <Scrivi valore={chatInput} onCambia={setChatInput} onManda={manda} />}
      </div>
    </div>
  );
}

/** Una conversazione da leggere: la usa anche la pagina che si condivide. */
export function Messaggi({ l: visibili }: { l: ChatMessage[] }) {
  return <>{aBlocchi(visibili).map(({ i, l }) => (l.length > 1 || l[0].tipo || l[0].verso ? <ChatGruppo key={i} l={l} /> : l[0].amico ? <DaAmico key={i} m={l[0]} /> : l[0].role === 'user' ? <Tuo key={i} a={l[0].a} testo={l[0].shown!} nuovo={i >= visibili.length - 2} /> : <Suo key={i} m={l[0]} ultimo={i === visibili.length - 1} />))}</>;
}
/** I passi di uno, uno sotto l'altro: si vede l'ultimo in una frase, e aprendo si legge tutto. */
function Passaggi({ nome, colore, l }: { nome: string; colore?: string; l: ChatMessage[] }) {
  const [aperto, setAperto] = useState(false), ultimo = l[l.length - 1];
  return (
    <div className="text-[15px]">
      <div className="flex items-start"><button type="button" aria-expanded={aperto} onClick={() => setAperto((v) => !v)} className="group flex min-w-0 flex-1 items-start gap-2.5 rounded-xl px-2 py-1.5 text-left hover:bg-slate-800/50 cursor-pointer">
        <span className="mt-[3px]"><Sfera misura={16} colore={colore} /></span>
        <span className="min-w-0 flex-1 leading-relaxed text-slate-400"><b className="font-semibold text-slate-200">{nome}</b> {inBreve(ultimo.shown ?? '')}{l.length > 1 && <span className="ml-1.5 whitespace-nowrap text-sm text-slate-500">({l.length} passi)</span>}</span>
        <ChevronRight className={`mt-1 h-4 w-4 shrink-0 text-slate-500 transition-transform ${aperto ? 'rotate-90' : ''}`} aria-hidden />
      </button><Ascolta m={ultimo} /></div>
      {aperto && <ol className="ml-[34px] mt-1 divide-y divide-slate-800 border-l border-slate-800 pl-4 [&>li]:py-3 [&>li:first-child]:pt-0">{l.map((m, i) => <li key={i} className="md-view !text-[15px]" dangerouslySetInnerHTML={{ __html: renderMarkdown(m.shown ?? '') }} />)}</ol>}
    </div>
  );
}

/** La chat del gruppo: si legge a colpo d'occhio chi fa cosa, chi parla a chi, e che cosa aspettano da te. */
/* Il lavoro di gruppo dentro una chat qualunque: le sue righe stanno insieme, il resto si legge come sempre. */
function aBlocchi(m: ChatMessage[]): Array<{ i: number; l: ChatMessage[] }> { const out: Array<{ i: number; l: ChatMessage[] }> = [], di = (x: ChatMessage) => Boolean(x.role === 'assistant' && (x.tipo || x.verso)); m.forEach((x, i) => { const u = out[out.length - 1]; if (u && di(x) && di(u.l[0])) u.l.push(x); else out.push({ i, l: [x] }); }); return out; }
function ChatGruppo({ l }: { l: ChatMessage[] }) {
  const { agentiVivi, isola } = useLab(), tinta = (n?: string) => agentiVivi.find((a) => a.name === n)?.color ?? ((isola.invitati ?? []).some((o) => o.nome === n) ? coloreOspite(n!) : undefined);
  // I passi di fila della stessa persona diventano una riga sola.
  const righe: Array<{ passi: ChatMessage[] } | ChatMessage> = [];
  for (const m of l) { const u = righe[righe.length - 1]; if (m.tipo === 'passo') { if (u && 'passi' in u && Array.isArray(u.passi) && !('role' in u) && u.passi[0].agentName === m.agentName) u.passi.push(m); else righe.push({ passi: [m] }); } else righe.push(m); }
  return (
    <div className="space-y-3">
      {righe.map((x, i) => {
        if (!('role' in x)) return <Passaggi key={i} nome={x.passi[0].agentName ?? ''} colore={x.passi[0].agentColor} l={x.passi} />;
        const m = x, html = { __html: renderMarkdown(m.shown ?? '') };
        if (m.role === 'user') return <div key={i} className="py-1"><Tuo testo={m.shown!} nuovo={i === righe.length - 1} /></div>;
        if (m.tipo === 'fatto') return <p key={i} className="flex items-start gap-2.5 px-2 py-1 text-[15px] leading-relaxed text-slate-200"><Check className="mt-1 h-4 w-4 shrink-0 text-emerald-400" strokeWidth={3} aria-label="Fatto" /><span className="min-w-0 flex-1">{m.shown}</span><Ascolta m={m} /></p>;
        if (m.tipo === 'chiede') return <div key={i} className="rounded-2xl border border-amber-400/40 bg-amber-400/8 px-4 py-3"><p className="mb-1 flex items-center gap-2 text-sm font-semibold text-amber-300"><Sfera misura={16} colore={m.agentColor} />{m.agentName} chiede a te<span className="ml-auto"><Ascolta m={m} /></span></p><div className="md-view !text-[15px]" dangerouslySetInnerHTML={html} /></div>;
        if (m.tipo === 'piano') return <div key={i} className="rounded-2xl border border-slate-700 bg-piano px-4 py-3"><p className="mb-1 flex items-center gap-2 text-sm font-semibold text-slate-200"><Sfera misura={16} colore={m.agentColor} />{m.agentName}<span className="ml-auto"><Ascolta m={m} /></span></p><div className="md-view !text-[15px]" dangerouslySetInnerHTML={html} /></div>;
        return <div key={i} className="ml-2 max-w-[88%] rounded-[18px] rounded-bl-md bg-slate-800/70 px-4 py-2.5"><p className="mb-0.5 flex flex-wrap items-center gap-1.5 text-sm font-semibold text-slate-200"><Sfera misura={16} colore={m.agentColor} />{m.agentName}{m.verso && <><span className="font-normal text-slate-500">a</span>{m.verso !== 'tutti' && <Sfera misura={16} colore={tinta(m.verso)} />}{m.verso}</>}{m.tipo === 'rimandato' && <span className="font-normal text-amber-300">da rivedere</span>}<span className="ml-auto"><Ascolta m={m} /></span></p><div className="md-view !text-[15px]" dangerouslySetInnerHTML={html} /></div>;
      })}
    </div>
  );
}

/** Il tasto per ascoltare un messaggio con la voce di chi l'ha scritto. Premuto di nuovo, si ferma. */
function Ascolta({ m }: { m: ChatMessage }) {
  const { agentiVivi, ascolta, ascolto, isola } = useLab(), testo = m.shown ?? '', suona = ascolto?.testo === testo && ascolto.chi === (m.agentName ?? 'Orb'); if (!testo || !ascolta) return null;
  return <Icona nome={suona ? 'Ferma la voce' : 'Ascolta'} onClick={() => ascolta(testo, m.agentName ?? 'Orb', [...agentiVivi.map((a) => a.name), ...(isola.invitati ?? []).map((o) => o.nome)])} className={`!h-8 !w-8 shrink-0 [&_svg]:!h-4 [&_svg]:!w-4 ${suona ? '!text-sky-300' : ''}`}>{suona ? <Square /> : <Volume2 />}</Icona>;
}

function Tuo({ testo, a, nuovo }: { testo: string; a?: string; nuovo: boolean }) {
  const diretta = (useLab() as { inPagina?: boolean }).inPagina;
  return <div className={`flex flex-col items-end ${nuovo ? 'entra' : ''}`}>{(a || diretta) && <span className="mb-1 mr-1 text-[13px] text-slate-500">{diretta ? `Chi condivide${a ? `, a ${a}` : ''}` : `A ${a}${a === 'tutti' || a?.includes(', ') ? '' : ', in privato'}`}</span>}<p className="max-w-[85%] whitespace-pre-wrap rounded-[20px] rounded-br-md bg-slate-800 px-4 py-2.5 text-base leading-relaxed text-slate-100 [overflow-wrap:anywhere]"><ConTag testo={testo} /></p></div>;
}
/** Un amico in diretta. Agli agenti non arriva da solo: possono lanciare programmi, quindi decide chi li ospita. */
function DaAmico({ m }: { m: ChatMessage }) {
  const { passaAmico } = useLab();
  return <div className="entra max-w-[88%]"><p className="mb-1 flex items-center gap-2 text-sm font-semibold text-slate-200"><span aria-hidden className="grid h-5 w-5 place-items-center rounded-full bg-sky-500 text-[11px] font-bold text-slate-950">{m.agentName?.[0]?.toUpperCase()}</span>{m.agentName}<span className="font-normal text-slate-500">in diretta</span></p><p className="w-fit whitespace-pre-wrap rounded-[20px] rounded-tl-md border border-slate-700 px-4 py-2.5 text-base leading-relaxed text-slate-100 [overflow-wrap:anywhere]">{m.shown}</p>
    {passaAmico && (m.passato ? <p className="mt-1.5 px-1 text-[13px] text-slate-500">Arrivato agli agenti</p> : <button type="button" onClick={() => passaAmico(m)} title="Arriva a chi è scelto qui sotto. Leggilo prima: gli agenti possono lanciare programmi sul tuo PC." className="mt-1.5 rounded-lg px-2 py-1 text-[13px] font-medium text-slate-300 underline decoration-slate-600 underline-offset-4 hover:text-slate-50 cursor-pointer">Passa agli agenti</button>)}</div>;
}
/** Le persone taggate si riconoscono a colpo d'occhio. */
function ConTag({ testo }: { testo: string }) {
  const { agentiVivi, isola } = useLab(), nomi = ['tutti', 'Orb', ...agentiVivi.map((a) => a.name), ...(isola.invitati ?? []).map((o) => o.nome)], t = taggati(testo, nomi).sort((a, b) => b.length - a.length); if (!t.length) return <>{testo}</>;
  const r = new RegExp(`(@(?:${t.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')}))(?![\\p{L}\\p{N}])`, 'giu');
  return <>{testo.split(r).map((x, i) => (i % 2 ? <b key={i} className="font-semibold text-sky-300">{x}</b> : x))}</>;
}

const TIPO = (p: string) => (tipoMedia(p) ? { video: 'Video', foto: 'Immagine', audio: 'Audio', pdf: 'PDF' }[tipoMedia(p)!] : /\.html?$/i.test(p) ? 'Pagina web' : /\.md$/i.test(p) ? 'Nota' : /\.(csv|json)$/i.test(p) ? 'Dati' : /\.(py|js|mjs|ts|go|rs|java|sh|css)$/i.test(p) ? 'Codice' : 'File');

function Suo({ m, ultimo }: { m: ChatMessage; ultimo: boolean }) {
  const { fileContents, setViewer, vaultBooks } = useLab();
  const [aperti, setAperti] = useState(false);
  const [copiato, setCopiato] = useState(false);
  const html = useMemo(() => renderMarkdown(m.shown ?? ''), [m.shown]);
  const passi = m.passi ?? [];
  // I resoconti di una missione si leggono in una frase; il resto si apre.
  if (m.agentName && /^(Passo \d+ di \d+\.|Missione in pausa)/.test(m.shown ?? '')) return <Passaggi nome={m.agentName} colore={m.agentColor} l={[m]} />;
  const file = [...new Set([...(m.file ?? []), ...passi.filter((p) => p.tool === 'Write' && p.path).map((p) => p.path!)])].slice(0, m.file ? 4 : undefined).slice(-4);
  const copia = () => { navigator.clipboard?.writeText(m.shown ?? '').then(() => { setCopiato(true); window.setTimeout(() => setCopiato(false), 1600); }).catch(() => {}); };
  return (
    <article className={`group ${ultimo ? 'entra' : ''}`}>
      {m.agentName && <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-200"><Sfera misura={16} colore={m.agentColor} />{m.agentName}</p>}
      {passi.length > 0 && (
        <div className="mb-3">
          <button type="button" aria-expanded={aperti} onClick={() => setAperti((v) => !v)} className="-ml-1 flex items-center gap-1 rounded-lg px-1 py-0.5 text-sm text-slate-500 hover:text-slate-300 cursor-pointer"><ChevronRight className={`h-4 w-4 transition-transform ${aperti ? 'rotate-90' : ''}`} aria-hidden />{passi.length === 1 ? '1 passaggio' : `${passi.length} passaggi`}</button>
          {aperti && <div className="mt-1.5 rounded-xl border border-slate-800 p-1.5">{passi.map((p, i) => <RigaPasso key={i} p={p} onApri={setViewer} />)}</div>}
        </div>
      )}
      <div className="md-view voce" onClick={(e) => { const n = ((e.target as HTMLElement).closest('[data-wiki]') as HTMLElement | null)?.dataset.wiki; const nota = n && (vaultBooks.find((v) => v.replace(/^vault\/|\.md$/g, '') === n)); if (nota) setViewer(nota); }} dangerouslySetInnerHTML={{ __html: html }} />
      {file.length > 0 && (
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          {file.map((p) => { const web = /\.html?$/i.test(p) || Boolean(tipoMedia(p)); const I = /\.(md|txt|csv)$/i.test(p) ? FileText : FileCode2; return (
            <button key={p} type="button" disabled={fileContents[p] === undefined && !tipoMedia(p)} onClick={() => setViewer(p)} className="flex items-center gap-3 rounded-2xl border border-slate-700 bg-piano p-3 text-left transition-[border-color,box-shadow] hover:border-slate-600 hover:shadow-piano cursor-pointer disabled:cursor-default disabled:opacity-60">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-800 text-slate-300"><I className="h-5 w-5" aria-hidden /></span>
              <span className="min-w-0 flex-1"><span className="block truncate font-medium text-slate-100">{p.split('/').at(-1)}</span><span className="block truncate text-[13px] text-slate-500">{TIPO(p)}</span></span>
              <span className="text-sm text-slate-400">{web ? 'Guarda' : 'Apri'}</span>
            </button>); })}
        </div>
      )}
      <div className={`-mb-2 -ml-2 mt-1 flex items-center transition-opacity focus-within:opacity-100 group-hover:opacity-100 `}>
        <Icona nome={copiato ? 'Copiato' : 'Copia'} onClick={copia} className="!h-8 !w-8 [&_svg]:!h-4 [&_svg]:!w-4">{copiato ? <Check /> : <Copy />}</Icona>
        <Ascolta m={m} />
        {m.modello && <span className="ml-1.5 truncate text-xs text-slate-500">{m.modello.split('/').at(-1)}</span>}
      </div>
    </article>
  );
}

/** Cosa sta facendo, passo per passo, mentre lo fa. */
function InCorso() {
  const { vita } = useLab();
  const ora = useAdesso();
  const o = vita.stato.occupata;
  if (!o) return null;
  const ultimo = o.passi.at(-1);
  const I = ultimo && iconaDi(ultimo.tool);
  return (
    <div role="status" className="entra flex items-start gap-3.5">
      <span className="mt-0.5"><Sfera misura={24} attiva /></span>
      <div className="min-w-0 flex-1">
        <p className="font-voce text-lg leading-snug text-slate-200">{ultimo ? staFacendo(ultimo.tool) : ora - o.da < 20_000 ? 'Ci penso' : ora - o.da < 70_000 ? 'Ci sto ragionando' : 'È una cosa lunga, ci sto lavorando'}<span className="ml-2 font-sans text-sm tabular-nums text-slate-500">{mmss(Math.max(0, (ora - o.da) / 1000))}</span></p>
        {ultimo && I && <p className="mt-0.5 flex items-center gap-2 text-sm text-slate-500"><I className="h-4 w-4 shrink-0" aria-hidden /><span className="truncate">{ultimo.cosa}</span></p>}
      </div>
    </div>
  );
}

function Errore({ testo }: { testo: string }) {
  const quota = /quota|rate.?limit|paused|429|free limits/i.test(testo);
  return (
    <div role="alert" className="mb-4 rounded-2xl border border-red-500/30 bg-red-500/8 px-4 py-3 text-[15px] text-slate-200">
      <p className="font-medium">{quota ? 'I modelli gratuiti sono occupati.' : 'Non sono riuscita a rispondere.'}</p>
      <p className="mt-0.5 text-sm text-slate-400">{quota ? 'Riprova fra qualche minuto, o scegli un altro cervello nelle impostazioni.' : 'Il tuo messaggio è rimasto qui sopra: puoi rimandarlo.'}</p>
      <details className="mt-1.5 text-[13px] text-slate-500"><summary className="cursor-pointer">Dettagli</summary><p className="mt-1 break-words font-mono text-xs">{testo}</p></details>
    </div>
  );
}

type Dettatura = { lang: string; continuous: boolean; interimResults: boolean; start: () => void; stop: () => void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null };

/** Con chi si sta parlando. Compare solo se oltre a Orb c'è qualcun altro. */
function AChi() {
  const { activeCharacter, agentiVivi, avvisa, conChi, isola, setDestinatario, vai } = useLab();
  // Copia la frase e porta davanti la sua finestra. A mandarla è la persona: una richiesta sola, per tutti i messaggi.
  const chiama = async (nome: string) => {
    try { await navigator.clipboard.writeText("Leggi i messaggi dall'isola e rispondi."); } catch { /* la scrive a mano */ }
    try { await manda('/api/ospiti/apri', { chi: nome }); avvisa(`Nella chat di ${nome} premi Ctrl+V e Invio.`); } catch (e) { avvisa(messaggio(e), 'male'); }
  };
  const ospiti = (isola.invitati ?? []).map((o) => ({ ...o, colore: coloreOspite(o.nome) }));
  const scelto = ospiti.find((o) => o.nome === conChi);
  if (conChi === GRUPPO) return <p className="flex items-center justify-between gap-3 px-2.5 pb-0.5 pt-1.5 text-sm text-slate-400"><span>Lo legge tutto il gruppo, al passo successivo.</span><button type="button" onClick={() => vai('obiettivo')} className="shrink-0 underline underline-offset-2 hover:text-slate-200 cursor-pointer">Vedi l'obiettivo</button></p>;
  if (!agentiVivi.length && !ospiti.length) return null;
  const voci: Array<{ nome: string; colore?: string; posta?: number }> = [{ nome: 'Orb', colore: activeCharacter.colorTheme.primary }, ...agentiVivi.map((a) => ({ nome: a.name, colore: a.color })), ...ospiti, { nome: 'tutti' }];
  return (
    <div className="flex items-center gap-2 px-1.5 pb-0.5 pt-1">
    <div role="radiogroup" aria-label="Con chi parli" className="flex min-w-0 flex-1 gap-1 overflow-x-auto [scrollbar-width:none]">
      {voci.map((v) => <button key={v.nome} type="button" role="radio" aria-checked={conChi === v.nome} title={v.posta ? `${v.posta} da leggere` : undefined} onClick={() => setDestinatario(v.nome)}
        className={`flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-sm transition-colors cursor-pointer ${conChi === v.nome ? 'bg-slate-800 font-medium text-slate-50' : 'text-slate-500 hover:text-slate-200'}`}>
        {v.colore && <Sfera misura={14} colore={v.colore} />}{v.nome === 'tutti' ? 'Tutti' : v.nome}{Boolean(v.posta) && <b className="rounded-full bg-sky-500 px-1.5 text-[11px] font-semibold leading-[17px] text-slate-950">{v.posta}</b>}
      </button>)}
    </div>
      {scelto?.ponte && <span className="flex shrink-0 items-center gap-1.5 px-2.5 py-1 text-sm text-slate-400"><i className="h-2 w-2 rounded-full bg-emerald-500" />Risponde da solo</span>}
      {scelto && !scelto.ponte && <button type="button" onClick={() => void chiama(conChi)} className="shrink-0 rounded-full border border-slate-700 px-2.5 py-1 text-sm text-slate-200 hover:bg-slate-800 cursor-pointer">Chiama {conChi}</button>}
    </div>
  );
}

/** La casella dove si scrive. Cresce col testo; Invio manda, Maiuscole+Invio va a capo. */
function Scrivi({ valore, onCambia, onManda }: { valore: string; onCambia: (v: string) => void; onManda: (t: string) => void }) {
  const { activeCharacter, agentiVivi, conChi, fermaChiamate, isola, vai, vita } = useLab();
  const area = useRef<HTMLTextAreaElement>(null);
  // Scritta una @ si sceglie chi taggare: frecce e Invio, oppure un clic.
  const [tag, setTag] = useState<{ da: number; cerca: string } | null>(null), [riga, setRiga] = useState(0), cursore = useRef<number | null>(null);
  const gente = [{ nome: 'Orb', colore: activeCharacter.colorTheme.primary }, ...agentiVivi.map((a) => ({ nome: a.name, colore: a.color })), ...(isola.invitati ?? []).map((o) => ({ nome: o.nome, colore: coloreOspite(o.nome) })), { nome: 'tutti', colore: '' }];
  const proposti = tag ? gente.filter((g) => g.nome.toLowerCase().startsWith(tag.cerca.toLowerCase())) : [];
  const guarda = () => { const a = area.current, m = a && a.selectionStart === a.selectionEnd ? /(?:^|[\s(,])@([\p{L}\p{N}_-]{0,24})$/u.exec(a.value.slice(0, a.selectionStart)) : null; setTag(m ? { da: a!.selectionStart - m[1].length - 1, cerca: m[1] } : null); setRiga(0); };
  const scegli = (nome: string) => { if (!tag) return; const prima = `${valore.slice(0, tag.da)}@${nome} `; cursore.current = prima.length; onCambia(prima + valore.slice(tag.da + 1 + tag.cerca.length).replace(/^ /, '')); setTag(null); area.current?.focus(); };
  useLayoutEffect(() => { if (cursore.current !== null) { area.current?.setSelectionRange(cursore.current, cursore.current); cursore.current = null; } }, [valore]);
  const rec = useRef<Dettatura | null>(null);
  const [ascolta, setAscolta] = useState(false);
  const { autonoma, prossimo, occupata, lavoro } = vita.stato;
  const ora = useAdesso(Boolean(prossimo && !occupata));
  useLayoutEffect(() => { const a = area.current; if (!a) return; a.style.height = '0'; a.style.height = `${Math.min(220, a.scrollHeight)}px`; }, [valore]);
  useEffect(() => { if (window.matchMedia('(pointer: fine)').matches) area.current?.focus(); }, []);
  const SR = (window as unknown as Record<string, unknown>).SpeechRecognition ?? (window as unknown as Record<string, unknown>).webkitSpeechRecognition;
  const detta = () => {
    if (ascolta) { rec.current?.stop(); return; }
    const r = new (SR as new () => Dettatura)();
    r.lang = 'it-IT'; r.continuous = true; r.interimResults = true;
    const prima = valore.trim() ? `${valore.trim()} ` : '';
    r.onresult = (e) => { let t = ''; for (let i = 0; i < e.results.length; i++) t += e.results[i][0].transcript; onCambia(prima + t); };
    r.onend = () => { setAscolta(false); rec.current = null; };
    r.onerror = () => setAscolta(false);
    rec.current = r; setAscolta(true);
    try { r.start(); } catch { setAscolta(false); }
  };
  const manda = () => { const t = valore.trim(); if (!t) return; rec.current?.stop(); onManda(t); };
  return (
    <form onSubmit={(e) => { e.preventDefault(); manda(); }} className="relative rounded-[26px] border border-slate-700 bg-campo p-2 shadow-piano transition-[border-color,box-shadow] focus-within:border-slate-600">
      <AChi />
      {proposti.length > 0 && <ul id="chi-taggare" role="listbox" aria-label="Chi vuoi taggare" className="entra absolute bottom-full left-3 z-30 mb-2 max-h-64 w-60 overflow-y-auto rounded-xl border border-slate-700 bg-piano p-1.5 shadow-alto">
        {proposti.map((g, i) => <li key={g.nome} id={`tag-${i}`} role="option" aria-selected={i === riga} onMouseEnter={() => setRiga(i)} onMouseDown={(e) => { e.preventDefault(); scegli(g.nome); }} className={`flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-[15px] ${i === riga ? 'bg-slate-800 text-slate-50' : 'text-slate-300'}`}>{g.colore ? <Sfera misura={16} colore={g.colore} /> : <span aria-hidden className="w-4 text-center text-slate-500">@</span>}{g.nome === 'tutti' ? 'Tutti' : g.nome}</li>)}
      </ul>}
      <textarea ref={area} value={valore} rows={1} onChange={(e) => { onCambia(e.target.value); guarda(); }} onClick={guarda} onBlur={() => setTag(null)} aria-autocomplete="list" aria-controls={proposti.length ? 'chi-taggare' : undefined} aria-activedescendant={proposti.length ? `tag-${riga}` : undefined} aria-label={`Scrivi a ${conChi}`} placeholder={conChi === 'Orb' && occupata ? 'Scrivi pure, lo legge appena finisce' : conChi === GRUPPO ? 'Scrivi al gruppo' : `Scrivi a ${conChi}${gente.length > 2 ? ', o tagga con @' : ''}`}
        onKeyDown={(e) => { if (proposti.length && !e.nativeEvent.isComposing && !(e.key === 'Enter' && proposti.some((g) => g.nome.toLowerCase() === tag?.cerca.toLowerCase()))) { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setRiga((riga + (e.key === 'ArrowDown' ? 1 : proposti.length - 1)) % proposti.length); return; } if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); scegli(proposti[riga].nome); return; } if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setTag(null); return; } } if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); manda(); } }}
        className="block max-h-[220px] w-full resize-none bg-transparent px-3.5 pb-1 pt-2.5 text-[17px] leading-relaxed text-slate-100 placeholder:text-slate-500 focus:outline-none" />
      <div className="flex items-center gap-1 pl-1">
        <button type="button" onClick={() => vai('impostazioni', 'autonomia')} className={`flex min-w-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-sm transition-colors cursor-pointer ${autonoma || lavoro ? 'text-sky-300 hover:bg-sky-500/10' : 'text-slate-500 hover:bg-slate-800 hover:text-slate-300'}`}>
          <Moon className="h-4 w-4 shrink-0" aria-hidden />
          <span className="truncate tabular-nums">{prossimo && !occupata ? `${lavoro ? 'Continua' : 'Si sveglia'} tra ${mmss(Math.max(0, (prossimo - ora) / 1000))}` : autonoma ? 'Autonoma' : 'Autonomia spenta'}</span>
        </button>
        {!occupata && <button type="button" title="Non aspettare: svegliala adesso" onClick={() => void vita.regola({ sveglia: true })} className="flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-sm text-slate-300 transition-colors hover:bg-slate-800 hover:text-slate-50 cursor-pointer"><AlarmClock className="h-4 w-4" aria-hidden />Sveglia</button>}
        <span className="flex-1" />
        {Boolean(SR) && <Icona nome={ascolta ? 'Ferma la dettatura' : 'Detta a voce'} onClick={detta} className={`!rounded-full ${ascolta ? 'respira !bg-red-500/15 !text-red-300' : ''}`}><Mic /></Icona>}
        {(occupata || prossimo) && !valore.trim()
          ? <button type="button" onClick={fermaChiamate} title="Ferma" aria-label="Ferma Orb" className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-950 transition-transform active:scale-95 cursor-pointer"><Square className="h-3.5 w-3.5" fill="currentColor" /></button>
          : <button type="submit" disabled={!valore.trim()} title="Invia" aria-label="Invia" className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-950 transition-[transform,opacity] active:scale-95 cursor-pointer disabled:cursor-default disabled:opacity-25"><ArrowUp className="h-[18px] w-[18px]" strokeWidth={2.4} /></button>}
      </div>
    </form>
  );
}
