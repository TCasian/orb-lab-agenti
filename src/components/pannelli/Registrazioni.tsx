import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, Blocks, BookOpen, Brain, Circle, CircleHelp, Compass, FilePen, KeyRound, MessageCircle, Pause, Play, Search, Sparkles, Square, Terminal, Trash2, Users } from 'lucide-react';
import { LabContext, useLab, type Lab } from '../../lab/contesto';
import type { Genere } from '../../lab/azioni';
import { eventoA, monta, oraA, quadroA, type Evento, type Riga } from '../../lab/film';
import { leggi, manda, messaggio } from '../../lab/rete';
import { impostaModelli } from '../../mondo/catalogo';
import { Isola } from '../isola/Isola';
import { Bottone, campo, Icona, Pagina, Vuoto } from '../pannello';
import { primaFrase } from '../../mondo/regole';

type Voce = { id: string; nome: string; inizio: number; fine?: number; azioni: number; peso: number; chi: string[]; perche?: string };
type Elenco = { attiva: string | null; registrazioni: Voce[] };
const ICONE: Record<Genere, typeof Play> = { scrive: FilePen, legge: BookOpen, esegue: Terminal, cerca: Search, naviga: Compass, isola: Blocks, squadra: Users, pensa: Brain, parla: MessageCircle, chiede: CircleHelp, evento: Sparkles, accesso: KeyRound };
const ora = (t: number, s = false) => new Date(t).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit', ...(s ? { second: '2-digit' } : {}) });
const lungo = (ms: number) => { const m = Math.round(ms / 60_000); return m < 1 ? 'meno di un minuto' : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };
const tempo = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function Registrazioni() {
  const { avvisa, progetti } = useLab(), [e, setE] = useState<Elenco | null>(null), [apre, setApre] = useState<string | null>(null), [nome, setNome] = useState(''), [via, setVia] = useState<string | null>(null);
  const prendi = () => leggi<Elenco>('/api/registrazioni').then(setE).catch(() => {}), fai = async (azione: string, x: object = {}) => { try { setE(await manda<Elenco>('/api/registrazioni', { azione, ...x })); return true; } catch (err) { avvisa(messaggio(err), 'male'); return false; } };
  useEffect(() => { void prendi(); const t = window.setInterval(prendi, 4000); return () => window.clearInterval(t); }, [progetti.elenco.attivo]);
  const aperta = e?.registrazioni.find((r) => r.id === apre), attiva = e?.registrazioni.find((r) => r.id === e.attiva);
  if (aperta) return <Visione key={aperta.id} r={aperta} viva={e?.attiva === aperta.id} onEsci={() => setApre(null)} />;
  return (
    <Pagina titolo="Registra" nota="Registra ciò che succede sull'isola, poi riguardalo: lei che cambia, e accanto ogni mossa degli agenti." larga>
      {attiva ? (
        <div className="mb-6 flex flex-wrap items-center gap-3 rounded-2xl border border-red-500/35 bg-red-500/8 px-5 py-4">
          <span className="respira h-2.5 w-2.5 rounded-full bg-red-500" /><div className="min-w-0 flex-1"><b className="block font-semibold text-slate-50">{attiva.nome}</b><span className="text-sm text-slate-400">Sto registrando da {lungo(Date.now() - attiva.inizio)} · {attiva.azioni} azioni</span></div>
          <Bottone className="inline-flex items-center gap-2 whitespace-nowrap" onClick={() => setApre(attiva.id)}><Play className="h-4 w-4" />Guarda dal vivo</Bottone><Bottone className="inline-flex items-center gap-2 whitespace-nowrap" onClick={() => void fai('ferma')}><Square className="h-4 w-4" />Ferma</Bottone>
        </div>
      ) : (
        <form className="mb-6 flex flex-wrap items-center gap-2" onSubmit={(x) => { x.preventDefault(); void fai('avvia', { nome }).then((ok) => ok && setNome('')); }}>
          <input aria-label="Nome della registrazione" value={nome} onChange={(x) => setNome(x.target.value)} placeholder="Come la chiamo? Facoltativo" className={`${campo} min-w-[220px] flex-1`} /><Bottone type="submit" className="inline-flex items-center gap-2 whitespace-nowrap" tono="primario"><Circle className="h-3.5 w-3.5 fill-current" />Registra</Bottone>
        </form>
      )}
      {e && !e.registrazioni.length && <Vuoto>Ancora niente. Premi Registra e lascia lavorare gli agenti: va avanti anche a pagina chiusa.</Vuoto>}
      <ul className="space-y-1.5">{e?.registrazioni.filter((r) => r.id !== e.attiva).map((r) => (
        <li key={r.id} className="group flex items-center gap-3 rounded-2xl border border-slate-800 px-4 py-3 transition-colors hover:bg-slate-800/40">
          <button type="button" onClick={() => setApre(r.id)} className="flex min-w-0 flex-1 items-center gap-4 text-left cursor-pointer"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-slate-800 text-slate-100"><Play className="h-4 w-4" aria-hidden /></span><span className="min-w-0"><b className="block truncate font-semibold text-slate-50">{r.nome}</b><span className="block truncate text-sm text-slate-400">{new Date(r.inizio).toLocaleDateString('it-IT', { day: 'numeric', month: 'long' })}, {ora(r.inizio)} · {lungo((r.fine ?? r.inizio) - r.inizio)} · {r.azioni} azioni{r.perche ? ` · ${r.perche}` : ''}</span></span></button>
          {via === r.id ? <span className="flex items-center gap-1.5"><Bottone className="inline-flex items-center gap-2 whitespace-nowrap" onClick={() => { setVia(null); void fai('elimina', { id: r.id }); }}>Elimina per sempre</Bottone><Bottone className="inline-flex items-center gap-2 whitespace-nowrap" onClick={() => setVia(null)}>Tienila</Bottone></span> : <Icona nome={`Elimina ${r.nome}`} onClick={() => setVia(r.id)}><Trash2 /></Icona>}
        </li>))}</ul>
    </Pagina>
  );
}

/** Il film: isola a sinistra, azioni a destra, la linea del tempo sotto. */
export function Visione({ r, viva, onEsci, onFilm }: { r: Pick<Voce, 'id' | 'nome'>; viva: boolean; /** Senza, è incorniciato in un'altra pagina: niente intestazione. */ onEsci?: () => void; onFilm?: (secondi: number) => void }) {
  const lab = useLab(), [righe, setRighe] = useState<Riga[]>([]), [pronto, setPronto] = useState(false), [errore, setErrore] = useState(''), fino = useRef(0);
  const [film, setFilm] = useState(0), [gira, setGira] = useState(true), [ritmo, setRitmo] = useState(1), [intero, setIntero] = useState(false), [vivo, setVivo] = useState(viva), [solo, setSolo] = useState<string | null>(null), [aperto, setAperto] = useState<number | null>(null), [regia, setRegia] = useState<'azione' | 'tutta' | 'libera'>('azione');
  useEffect(() => {
    let attivo = true, t = 0;
    const giro = async () => { try { for (;;) { const d = await leggi<{ righe: Riga[]; fino: number; altro: boolean }>(`/api/registrazioni/righe?id=${r.id}&da=${fino.current}`); if (!attivo) return; fino.current = d.fino; if (d.righe.length) setRighe((l) => [...l, ...d.righe]); if (!d.altro) break; } setPronto(true); setErrore(''); } catch (e) { if (attivo) setErrore(messaggio(e)); } if (attivo && viva) t = window.setTimeout(giro, 1500); };
    void giro(); return () => { attivo = false; window.clearTimeout(t); };
  }, [r.id, viva]);
  // I disegni degli oggetti sono quelli di allora; uscendo tornano quelli di adesso.
  const modelliVeri = useRef(lab.modelli); modelliVeri.current = lab.modelli; useEffect(() => () => { impostaModelli(modelliVeri.current); }, []);
  const f = useMemo(() => monta(righe, intero), [righe, intero]), dura = useRef(f.dura); dura.current = f.dura;
  useEffect(() => { if (vivo) setFilm(f.dura); }, [f.dura, vivo]);
  useEffect(() => { onFilm?.(film); }, [film]);
  useEffect(() => { if (!gira || vivo || !pronto) return; let id = 0, prima = performance.now(), somma = 0; const passo = (t: number) => { somma += Math.min(0.25, (t - prima) / 1000) * ritmo; prima = t; if (somma >= 0.08) { const s = somma; somma = 0; setFilm((x) => { const y = Math.min(dura.current, x + s); if (y >= dura.current) setGira(false); return y; }); } id = requestAnimationFrame(passo); }; id = requestAnimationFrame(passo); return () => cancelAnimationFrame(id); }, [gira, ritmo, vivo, pronto]);
  const vai = (x: number) => { setVivo(false); setFilm(Math.max(0, Math.min(f.dura, x))); };
  const suona = () => { if (vivo) { setVivo(false); setGira(false); } else if (film >= f.dura - 0.05) { setFilm(0); setGira(true); } else setGira((g) => !g); };
  const cambiaRitmo = (intera: boolean) => { const t = oraA(f, film), n = monta(righe, intera), k = n.eventi.filter((x) => x.t <= t).at(-1); setIntero(intera); if (!vivo) setFilm(k?.film ?? 0); };
  useEffect(() => { const h = (e: KeyboardEvent) => { if ((e.target as HTMLElement)?.closest?.('input,textarea,button')) return; if (e.key === ' ') { e.preventDefault(); suona(); } else if (e.key === 'ArrowRight') vai(film + 5); else if (e.key === 'ArrowLeft') vai(film - 5); }; window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); });

  const tappa = quadroA(f, film), qui = eventoA(f, film), q = tappa?.q, colori = useMemo(() => { const m = new Map<string, string>([['Orb', '#5aa9ff'], ['Architetto', '#f2b84b'], ['Isola', '#7cb963']]); for (const t of f.tappe) for (const a of t.q.gente.values()) if (a.id !== 'Orb' && a.colore) m.set(a.id, a.colore); return m; }, [f]), colore = (c: string) => colori.get(c) ?? '#9a948a';
  // Sull'isola, sopra la testa di chi agisce, si legge che cosa sta facendo.
  const adesso = useMemo(() => { const m = new Map<string, Evento>(); for (let i = qui; i >= 0 && f.eventi[i].film > film - 3.2; i--) if (!m.has(f.eventi[i].chi)) m.set(f.eventi[i].chi, f.eventi[i]); return m; }, [f, qui, Math.floor(film)]);
  const t = oraA(f, film), minuto = Math.floor(t / 60_000);
  const isola = useMemo(() => q && ({ versione: 1, vStanze: 1, terreno: q.terreno, natura: q.natura, abitanti: [...q.gente.values()].map((a) => { const e = adesso.get(a.id); return e ? { ...a, dice: { testo: e.frase.slice(0, 150), fino: 0 } } : { ...a, dice: undefined }; }), gatto: q.gatto, meteo: q.meteo, ora: q.ora, musica: q.musica, fenomeno: q.fenomeno, lavoro: q.lavoro, libri: q.libri ?? [], cronaca: [], perTe: [], ospiti: [], adesso: minuto * 60_000 }), [q, adesso, minuto]);
  const [stanza, setStanza] = useState(''), [modelli, setModelli] = useState<unknown>(null);
  if (q && modelli !== q.modelli) { impostaModelli(q.modelli); setModelli(q.modelli); }
  const niente = () => {}, finto = isola && q ? ({ ...lab, rooms: q.rooms, setRooms: niente, isola, modelli: q.modelli, activeRoomId: stanza || q.rooms[0]?.id, setActiveRoomId: setStanza, sguardo: 'libero', setSguardo: niente, roomMode: 'interact', setRoomMode: niente, faiMondo: async () => false, speech: '', mood: 'happy', orbBusy: adesso.has('Orb'), chiParla: null, pensano: [], avvisi: [], piazza: null, setPiazza: niente, cantiere: null, setCantiere: niente, customObjects: [] } as unknown as Lab) : null;

  const lista = useRef<HTMLOListElement>(null), corrente = useRef<HTMLLIElement>(null), mano = useRef(0);
  useEffect(() => { if (performance.now() - mano.current < 3500 || aperto !== null) return; const l = lista.current, c = corrente.current; if (l && c) l.scrollTo({ top: c.offsetTop - l.clientHeight * 0.55, behavior: ritmo > 4 ? 'auto' : 'smooth' }); }, [qui, solo]);
  const persone = useMemo(() => { const n = new Map<string, number>(); for (const e of f.eventi) n.set(e.chi, (n.get(e.chi) ?? 0) + e.quante); return [...n].sort((a, b) => b[1] - a[1]); }, [f]);
  const eventi = f.eventi.map((e, i) => ({ e, i })).filter(({ e }) => !solo || e.chi === solo), fino200 = eventi.filter(({ i }) => i <= qui).length - 1, mostra = eventi.slice(Math.max(0, fino200 - 90), fino200 + 60), ultimo = eventi[fino200]?.i;
  // Chi inquadrare: l'ultimo che ha fatto qualcosa ed è sull'isola. Se cresce l'isola, si guarda da lontano.
  const ev = f.eventi[qui], attore = ev?.genere === 'isola' && ev.chi === 'Architetto' ? '*' : ev && q?.gente.has(ev.chi) && ev.chi !== 'Architetto' ? ev.chi : [...adesso.keys()].find((c) => q?.gente.has(c) && c !== 'Architetto') ?? (q?.gente.has('Orb') ? 'Orb' : '*');
  const l = q?.lavoro;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {onEsci && <header className="flex items-center gap-3 px-4 py-2.5"><Icona nome="Torna alle registrazioni" onClick={onEsci}><ArrowLeft /></Icona><h1 className="min-w-0 truncate font-voce text-[21px] font-medium text-slate-50">{r.nome}</h1>{viva && <button type="button" onClick={() => { setVivo(true); setFilm(f.dura); }} aria-pressed={vivo} className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm cursor-pointer ${vivo ? 'bg-red-500/15 text-red-300' : 'text-slate-400 hover:bg-slate-800'}`}><i className={`h-2 w-2 rounded-full bg-red-500 ${vivo ? 'respira' : ''}`} />Dal vivo</button>}<span className="flex-1" />
        {l && l.tutti > 0 && <span className="hidden max-w-[46%] items-center gap-3 text-sm text-slate-400 md:flex"><span className="truncate">{primaFrase(l.traguardo)}</span><span className="h-1.5 w-28 shrink-0 overflow-hidden rounded-full bg-slate-800"><i className="block h-full rounded-full bg-emerald-400 transition-[width] duration-500" style={{ width: `${(l.fatti / l.tutti) * 100}%` }} /></span><span className="shrink-0 tabular-nums">{l.fatti} di {l.tutti}</span></span>}</header>}
      <div className="flex min-h-0 flex-1 flex-col gap-3 px-3 pb-3 lg:flex-row">
        <div className="relative min-h-[42%] min-w-0 flex-1 overflow-hidden rounded-3xl bg-slate-900">
          {finto ? <LabContext.Provider value={finto}><Isola accanto={false} regia={regia === 'tutta' ? '*' : regia === 'libera' ? '' : solo ?? attore} rivedi={vivo ? 1 : gira ? Math.min(6, ritmo) : 0.001} /></LabContext.Provider> : <p className="grid h-full place-items-center px-6 text-center text-slate-400">{errore || (pronto ? 'In questa registrazione non c\'è ancora niente da vedere.' : 'Preparo il film…')}</p>}
          <span className="pointer-events-none absolute left-4 top-4 rounded-full bg-black/45 px-3 py-1 text-[13px] font-semibold tabular-nums text-white">{t ? ora(t, true) : ''}</span>
        </div>
        <aside aria-label="Azioni" className="flex min-h-0 flex-col max-lg:h-[40%] lg:w-[380px]">
          <div className="mb-2 flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none]">{persone.map(([c, n]) => <button key={c} type="button" aria-pressed={solo === c} onClick={() => setSolo((x) => (x === c ? null : c))} className={`inline-flex shrink-0 items-center gap-2 rounded-full px-3 py-1.5 text-[13px] cursor-pointer transition-colors ${solo === c ? 'bg-slate-100 text-slate-950' : 'bg-slate-800/70 text-slate-200 hover:bg-slate-800'}`}><i className="h-2.5 w-2.5 rounded-full" style={{ background: colore(c) }} />{c === 'Architetto' ? 'Tu' : c}<span className="tabular-nums opacity-60">{n}</span></button>)}</div>
          <ol ref={lista} onWheel={() => { mano.current = performance.now(); }} onPointerDown={() => { mano.current = performance.now(); }} className="relative min-h-0 flex-1 space-y-0.5 overflow-y-auto pr-1">
            {!mostra.length && <li className="px-3 py-6 text-slate-400">{pronto ? 'Nessuna azione, per ora.' : ''}</li>}
            {mostra.map(({ e, i }) => { const I = ICONE[e.genere], su = i === ultimo, poi = i > qui, dettagli = Boolean(e.testo || e.esito); return (
              <li key={i} ref={su ? corrente : undefined} className={`rounded-2xl transition-[opacity,background-color] duration-300 ${su ? 'bg-slate-800' : ''} ${poi ? 'opacity-35' : ''}`}>
                <button type="button" onClick={() => { vai(e.film); mano.current = performance.now(); setAperto((x) => (x === i ? null : dettagli ? i : null)); }} aria-expanded={dettagli ? aperto === i : undefined} className="flex w-full gap-3 rounded-2xl px-3 py-2 text-left cursor-pointer hover:bg-slate-800/60">
                  <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full" style={{ background: `${colore(e.chi)}2e`, color: colore(e.chi) }}><I className="h-3.5 w-3.5" aria-hidden /></span>
                  <span className="min-w-0 flex-1 text-[14px] leading-snug"><span className="flex items-baseline gap-2"><b className="font-semibold text-slate-50">{e.chi === 'Architetto' ? 'Tu' : e.chi}</b><time className="ml-auto shrink-0 text-[12px] tabular-nums text-slate-500">{ora(e.t, true)}</time></span><span className={`block break-words ${e.ok ? 'text-slate-300' : 'text-[#ff9d8c]'} ${aperto === i ? '' : 'line-clamp-3'}`}>{e.frase}{e.quante > 1 ? ` ×${e.quante}` : ''}{e.ok ? '' : ', non riuscito'}</span></span></button>
                {aperto === i && dettagli && <div className="space-y-2 px-3 pb-3 pl-[52px] text-[13px]">{e.testo && <Riquadro t="Che cosa">{e.testo}</Riquadro>}{e.esito && <Riquadro t="Com'è andata">{e.esito}</Riquadro>}</div>}
              </li>); })}
          </ol>
        </aside>
      </div>
      <footer className="px-4 pb-4">
        <Linea film={film} dura={f.dura} eventi={f.eventi} colore={colore} onVai={vai} />
        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm max-lg:flex-nowrap max-lg:overflow-x-auto max-lg:whitespace-nowrap max-lg:[scrollbar-width:none] max-lg:[&>*]:shrink-0"><button type="button" aria-label={gira && !vivo ? 'Pausa' : 'Riproduci'} onClick={suona} className="grid h-10 w-10 place-items-center rounded-full bg-slate-100 text-slate-950 cursor-pointer transition hover:brightness-95 active:scale-95">{gira && !vivo && film < f.dura ? <Pause className="h-4 w-4 fill-current" /> : <Play className="ml-0.5 h-4 w-4 fill-current" />}</button><span className="w-28 tabular-nums text-slate-300">{tempo(film)} / {tempo(f.dura)}</span>
          <span role="group" aria-label="Velocità" className="flex rounded-full bg-slate-800/70 p-1">{[1, 2, 4, 10].map((v) => <button key={v} type="button" aria-pressed={ritmo === v} onClick={() => setRitmo(v)} className={`rounded-full px-3 py-1 tabular-nums cursor-pointer ${ritmo === v ? 'bg-slate-100 text-slate-950' : 'text-slate-300 hover:text-slate-50'}`}>{v}×</button>)}</span>
          <span role="group" aria-label="Inquadratura" className="flex rounded-full bg-slate-800/70 p-1">{([['azione', "Segui l'azione"], ['tutta', "Tutta l'isola"], ['libera', 'Libera']] as const).map(([v, n]) => <button key={v} type="button" aria-pressed={regia === v} onClick={() => setRegia(v)} className={`rounded-full px-3 py-1 cursor-pointer ${regia === v ? 'bg-slate-100 text-slate-950' : 'text-slate-300 hover:text-slate-50'}`}>{n}</button>)}</span>
          <label className="ml-auto flex cursor-pointer items-center gap-2 text-slate-300"><input type="checkbox" checked={!intero} onChange={(x) => cambiaRitmo(!x.target.checked)} className="h-4 w-4 cursor-pointer accent-sky-500" />Salta i tempi morti</label></div>
      </footer>
    </div>
  );
}
const Riquadro = ({ t, children }: { t: string; children: ReactNode }) => <div><b className="mb-1 block font-medium text-slate-400">{t}</b><pre className="max-h-56 overflow-auto whitespace-pre-wrap break-words rounded-xl bg-black/25 p-2.5 font-mono text-[12px] leading-relaxed text-slate-200">{children}</pre></div>;

/** La linea del tempo: ogni colonnina è un momento, col colore di chi ha lavorato di più. */
function Linea({ film, dura, eventi, colore, onVai }: { film: number; dura: number; eventi: Evento[]; colore: (c: string) => string; onVai: (x: number) => void }) {
  const N = 140, barre = useMemo(() => { const l = Array.from({ length: N }, () => new Map<string, number>()); for (const e of eventi) { const m = l[Math.min(N - 1, Math.floor((e.film / dura) * N))]; m.set(e.chi, (m.get(e.chi) ?? 0) + 1); } const max = Math.max(1, ...l.map((m) => [...m.values()].reduce((a, b) => a + b, 0))); return l.map((m) => { const tot = [...m.values()].reduce((a, b) => a + b, 0), chi = [...m].sort((a, b) => b[1] - a[1])[0]?.[0]; return { h: tot ? 22 + 78 * Math.sqrt(tot / max) : 6, chi }; }); }, [eventi, dura]);
  return (
    <div className="relative h-12">
      <div aria-hidden className="absolute inset-0 flex items-end gap-px">{barre.map((b, i) => <i key={i} className="min-w-0 flex-1 rounded-sm" style={{ height: `${b.h}%`, background: b.chi ? colore(b.chi) : 'currentColor', opacity: (i / N) * dura <= film ? (b.chi ? 0.95 : 0.25) : b.chi ? 0.35 : 0.12 }} />)}</div>
      <i aria-hidden className="pointer-events-none absolute -top-1 bottom-0 w-0.5 -translate-x-1/2 rounded-full bg-slate-50" style={{ left: `${(film / dura) * 100}%` }} />
      <input type="range" aria-label="Punto del film" min={0} max={dura} step={0.1} value={film} aria-valuetext={tempo(film)} onChange={(e) => onVai(Number(e.target.value))} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
    </div>
  );
}
