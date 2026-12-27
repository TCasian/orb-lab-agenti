import { Armchair, SlidersHorizontal, ArrowUp, Maximize, MessageCircle, Minimize, ScrollText, Cloud, Copy, CloudFog, CloudLightning, CloudRain, Eye, Footprints, Glasses, Hammer, Locate, Map as Mappa, Moon, Pencil, RotateCw, Snowflake, Sun, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useLab } from '../../lab/contesto';
import { eNotte, oraVista, voce } from '../../mondo/catalogo';
import type { Cosa, Stanza } from '../../mondo/regole';
import { all_aperto, TINTE } from './stanze';
import { PannelloPasso, type Passo } from './Giocatore';
import { primaFrase } from '../../mondo/regole';
import { indirizzo, tipoMedia } from '../../lab/media';

/** La schermata di gioco sopra l'isola: ora e tempo, mappa, cosa si può fare qui vicino. */
export type Vicino = { tipo: 'chi' | 'cosa'; id: string; nome: string };
type Props = {
  onRilassati: () => void; accanto: boolean; intero: boolean; onIntero: () => void; occhi: boolean; agganciato: boolean; passo: Passo; onPasso: (p: Passo) => void; regola: boolean; onRegola: (v: boolean) => void; onOcchi: () => void; stanze: Stanza[]; vicino: Vicino | null; sopra: string | null; onVicino: () => void; onLeva: (x: number, y: number) => void; onSalta: () => void; onLuogo: (s: Stanza) => void;
  scheda: { cosa: Cosa; stanza: Stanza } | null; onChiudi: () => void; onUsa: (uso: string, testo?: string) => void; parlaCon: string | null; onParla: (chi: string | null) => void; onArreda: () => void; ruspa: boolean; onRuspa: () => void; onCentra: () => void;
  scelto: { nome: string; modifica: boolean; copia?: () => void; gira: () => void; /** Non ha un verso: niente da ruotare. */ ferma?: boolean; togli: () => void; apri: () => void } | null;
};
const vetro = 'bg-[#0f181b] text-white shadow-[0_0_0_1px_rgba(255,255,255,.1)]';
const tasto = `${vetro} inline-flex h-9 items-center justify-center gap-1.5 rounded-xl px-2.5 text-[13px] font-medium cursor-pointer transition hover:bg-[#223037] active:scale-95`;
const TEMPO = { sereno: Sun, nuvoloso: Cloud, pioggia: CloudRain, temporale: CloudLightning, nebbia: CloudFog, neve: Snowflake } as const;

export function Hud(p: Props) {
  /** Nella pagina di un amico: tocca solo le sue cose, e non può annullare quelle degli altri. */
  const ospite = (useLab() as { inPagina?: boolean }).inPagina;
  const { isola, avvisi, sguardo, setSguardo, roomMode, scriviIn, activeRoomId, vai, vista, piazza, cantiere } = useLab();
  const [mappa, setMappa] = useState(true), [, giro] = useState(0);
  useEffect(() => { const t = window.setInterval(() => giro((x) => x + 1), 20_000); return () => window.clearInterval(t); }, []);
  const h = oraVista(isola.ora), Icona = isola.meteo === 'sereno' && eNotte(h) ? Moon : TEMPO[isola.meteo];
  // Camminando a schermo intero o col mouse agganciato resta solo l'isola. Un movimento del mouse libero riporta i comandi.
  const [mosso, setMosso] = useState(false), pulito = sguardo === 'io' && roomMode !== 'arrange' && !p.regola && (p.intero || (p.occhi && p.agganciato)) && !(mosso && !p.agganciato), via = `transition-opacity duration-300 ${pulito ? 'pointer-events-none opacity-0 [&_button]:!pointer-events-none' : ''}`;
  useEffect(() => { let t = 0; const su = () => { setMosso(true); window.clearTimeout(t); t = window.setTimeout(() => setMosso(false), 2600); }; window.addEventListener('pointermove', su); return () => { window.clearTimeout(t); window.removeEventListener('pointermove', su); }; }, []);
  const giocando = sguardo === 'io', luogo = p.stanze.find((s) => s.id === activeRoomId);
  return (
    <div className="pointer-events-none absolute inset-0 z-10 [&_button]:pointer-events-auto [&_form]:pointer-events-auto [&_input]:pointer-events-auto [&_select]:pointer-events-auto">
      <div className={`${via} absolute top-3 flex max-w-[70%] flex-wrap items-center gap-1.5 ${p.accanto ? 'left-14' : 'left-3'}`}>
        <span className={`${vetro} inline-flex h-9 items-center gap-2 rounded-xl px-3 text-[13px] font-semibold tabular-nums`}><Icona className="h-4 w-4" aria-label={isola.meteo} />{String(Math.floor(h)).padStart(2, '0')}:{String(Math.floor((h % 1) * 60)).padStart(2, '0')}</span>
      </div>
      <div className={`${via} absolute right-3 top-3 flex flex-col items-end gap-1.5`}>
        <div className="flex gap-1.5">
          {vista !== 'stanza' && <button type="button" title="Costruisci" aria-label="Costruisci" onClick={() => vai('stanza')} className={tasto}><Hammer className="h-4 w-4" aria-hidden /></button>}
          {roomMode === 'arrange' && <button type="button" onClick={p.onRuspa} aria-pressed={p.ruspa} className={p.ruspa ? `${tasto} !bg-[#e5594a]` : tasto}><Trash2 className="h-4 w-4" aria-hidden />Demolisci</button>}
          <button type="button" title="Siediti e stacca un po'" onClick={p.onRilassati} className={tasto}><Armchair className="h-4 w-4" aria-hidden />Rilassati</button>
          <button type="button" onClick={p.onArreda} aria-pressed={roomMode === 'arrange'} className={roomMode === 'arrange' ? `${tasto} !bg-[#ffd24a] !text-[#1a1605]` : tasto}>{roomMode === 'arrange' ? 'Fatto' : 'Arreda'}</button>
          <button type="button" title={sguardo === 'libero' ? 'Torna da Orb' : 'Centra la vista'} aria-label={sguardo === 'libero' ? 'Torna da Orb' : 'Centra la vista'} onClick={p.onCentra} className={tasto}>{sguardo === 'libero' ? <Eye className="h-4 w-4" /> : <Locate className="h-4 w-4" />}</button>
          {giocando && <button type="button" title="Come cammini (O)" aria-label="Come cammini" aria-expanded={p.regola} onClick={() => p.onRegola(!p.regola)} className={tasto}><SlidersHorizontal className="h-4 w-4" aria-hidden /></button>}
          <button type="button" title={p.intero ? 'Esci dallo schermo intero (F)' : 'Schermo intero (F)'} aria-label={p.intero ? 'Esci dallo schermo intero' : 'Schermo intero'} onClick={p.onIntero} className={tasto}>{p.intero ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}</button>
        </div>
        {p.scelto && <div className={`${vetro} entra flex items-center gap-1 rounded-xl p-1.5 pl-3 text-[13px]`}><span className="mr-1 font-semibold">{p.scelto.nome}</span>
          {!p.scelto.ferma && <button type="button" title="Ruota" aria-label="Ruota" onClick={p.scelto.gira} className="rounded-lg p-1.5 hover:bg-white/15 cursor-pointer"><RotateCw className="h-4 w-4" /></button>}
          {p.scelto.copia && <button type="button" title="Mettine un altro" aria-label="Mettine un altro" onClick={p.scelto.copia} className="rounded-lg p-1.5 hover:bg-white/15 cursor-pointer"><Copy className="h-4 w-4" /></button>}
          {p.scelto.modifica && <button type="button" title="Modifica" aria-label="Modifica" onClick={p.scelto.apri} className="rounded-lg p-1.5 hover:bg-white/15 cursor-pointer"><Pencil className="h-4 w-4" /></button>}
          <button type="button" title="Togli" aria-label="Togli" onClick={p.scelto.togli} className="rounded-lg p-1.5 text-[#ffb3a7] hover:bg-white/15 cursor-pointer"><Trash2 className="h-4 w-4" /></button></div>}
      </div>

      <div className="absolute left-1/2 top-16 flex w-[min(400px,80%)] -translate-x-1/2 flex-col items-center gap-1.5" aria-live="polite">
        {avvisi.map((x) => <p key={x.id} className={`entra max-w-full whitespace-pre-line rounded-2xl px-4 py-2.5 text-[13px] leading-snug shadow-lg ${x.testo.length > 260 ? 'pointer-events-auto max-h-[46vh] select-text overflow-y-auto' : ''} ${x.tipo === 'male' ? 'bg-[#5a2a24] text-[#ffe0da]' : x.tipo === 'evento' ? 'bg-[#4a5a9a] text-white' : 'bg-white text-[#2a2520]'}`}>{x.testo}</p>)}
      </div>

      {!p.accanto && mappa && <div className={`${vetro} ${via} absolute bottom-3 right-3 rounded-2xl p-2 max-sm:hidden`}><Pianta stanze={p.stanze} onLuogo={p.onLuogo} /><button type="button" aria-label="Chiudi la mappa" onClick={() => setMappa(false)} className="absolute -left-2 -top-2 rounded-full bg-[#0f181b] p-1 cursor-pointer"><X className="h-3 w-3" /></button></div>}
      {!p.accanto && !mappa && <button type="button" title="Mappa" aria-label="Mappa" onClick={() => setMappa(true)} className={`${tasto} ${via} absolute bottom-3 right-3 max-sm:hidden`}><Mappa className="h-4 w-4" /></button>}

      <div className={`${via} absolute bottom-3 left-3 flex flex-col items-start gap-1.5`}>
        {luogo && <span className="px-1 font-voce text-[19px] font-medium text-white [text-shadow:0_1px_8px_rgba(0,0,0,.6)]">{luogo.name}</span>}
        <div className="flex gap-1.5">
        {giocando && <button type="button" onClick={p.onOcchi} aria-pressed={p.occhi} className={tasto}><Glasses className="h-4 w-4" aria-hidden />{p.occhi ? "Dall'alto" : 'Prima persona'}</button>}
        <button type="button" onClick={() => setSguardo(giocando ? 'orb' : 'io')} className={giocando ? tasto : 'inline-flex h-10 items-center gap-2 rounded-xl bg-[#ffd24a] px-4 text-sm font-semibold text-[#1a1605] shadow-lg cursor-pointer transition hover:brightness-105 active:scale-95'}><Footprints className="h-4 w-4" aria-hidden />{giocando ? 'Risali' : "Scendi sull'isola"}</button>
        </div>
      </div>

      <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 flex-col items-center gap-2">
        {giocando && p.vicino && !p.scheda && !p.parlaCon && roomMode !== 'arrange' && <button type="button" onClick={p.onVicino} className="entra inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-[#2a2520] shadow-xl cursor-pointer active:scale-95"><kbd className="rounded-md bg-[#2a2520] px-1.5 text-xs leading-5 text-white max-lg:hidden">E</kbd>{p.vicino.nome}</button>}
        {giocando && p.passo.aiuti && !p.vicino && !p.scheda && !p.parlaCon && <p className={`${vetro} mb-12 whitespace-nowrap rounded-full px-3 py-1 text-[12px] max-lg:hidden`}>{p.occhi && !p.agganciato ? "Clicca sull'isola per guardarti intorno" : p.occhi ? 'WASD cammina, Maiusc corre, Spazio salta, V esce' : 'WASD o clic per camminare, Maiusc per correre, V per la prima persona'}</p>}
        {!giocando && p.sopra && !p.scheda && roomMode !== 'arrange' && <p className={`${vetro} rounded-full px-3 py-1 text-[13px]`}>{p.sopra}</p>}
        {roomMode === 'arrange' && !p.scelto && <p className={`${vetro} whitespace-nowrap rounded-full px-3 py-1 text-[13px]`}>{cantiere ? { terreno: 'Clicca un riquadro verde: l\'isola si allarga', stanza: 'Clicca un riquadro azzurro per costruirci la stanza', togli: 'Clicca ciò che vuoi togliere' }[cantiere.cosa] + (ospite ? '' : '. Ctrl+Z annulla') : piazza ? `${voce(piazza.kind)?.nome}: clicca dove metterlo, R lo gira, Esc annulla` : p.ruspa ? 'Tocca ciò che vuoi demolire' : p.occhi && giocando ? 'Clic prende e posa, R gira' : ospite ? 'Trascina le cose che hai messo tu' : 'Trascina oggetti, alberi e pietre. Ctrl+Z annulla'}</p>}
      </div>
      {giocando && p.occhi && (p.passo.mirino || p.vicino) && !p.scheda && !p.parlaCon && <i aria-hidden className={`absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_4px_rgba(0,0,0,.6)] transition-all ${p.vicino ? 'h-5 w-5 bg-white/25' : 'h-2 w-2 bg-white'}`} />}
      {giocando && <><Leva onLeva={p.onLeva} /><button type="button" aria-label="Salta" onClick={p.onSalta} className={`${vetro} absolute bottom-24 right-6 h-14 w-14 items-center justify-center rounded-full flex lg:hidden`}><ArrowUp className="h-6 w-6" /></button></>}

      {giocando && p.regola && <PannelloPasso passo={p.passo} onPasso={p.onPasso} onChiudi={() => p.onRegola(false)} />}

      {p.scheda && <Scheda key={String(p.scheda.cosa.instanceId ?? p.scheda.cosa.id)} {...p.scheda} onChiudi={p.onChiudi} onUsa={p.onUsa} />}
      {p.parlaCon && <Parla key={p.parlaCon} chi={p.parlaCon} stanze={p.stanze} onChiudi={() => p.onParla(null)} onManda={(t) => void scriviIn(t, p.parlaCon!)} />}
    </div>
  );
}

function Pianta({ stanze, onLuogo }: { stanze: Stanza[]; onLuogo: (s: Stanza) => void }) {
  const { isola, activeRoomId } = useLab();
  const xs = stanze.map((s) => s.gridX), zs = stanze.map((s) => s.gridZ), x0 = Math.min(...xs), z0 = Math.min(...zs), n = Math.max(Math.max(...xs) - x0, Math.max(...zs) - z0) + 1, c = Math.min(42, 150 / n);
  return (
    <div className="relative" style={{ width: (Math.max(...xs) - x0 + 1) * c, height: (Math.max(...zs) - z0 + 1) * c }}>
      {stanze.map((s) => <button key={s.id} type="button" title={s.name} aria-label={`Vai: ${s.name}`} onClick={() => onLuogo(s)} className={`absolute rounded-[7px] cursor-pointer transition hover:brightness-110 ${s.id === activeRoomId ? 'ring-2 ring-white' : ''}`} style={{ left: (s.gridX - x0) * c + 1.5, top: (s.gridZ - z0) * c + 1.5, width: c - 3, height: c - 3, background: s.luogo === 'stagno' ? '#58a9cc' : all_aperto(s) ? '#7cb963' : (TINTE[s.theme] ?? TINTE.classic).muro }} />)}
      {isola.abitanti.map((a) => { const s = stanze.find((q) => q.id === a.stanza); return s ? <i key={a.id} title={a.nome} className="pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white transition-all duration-1000" style={{ left: (s.gridX - x0 + 0.5 + a.x / 420) * c, top: (s.gridZ - z0 + 0.5 + a.z / 420) * c, background: a.id === 'Orb' ? '#5aa9ff' : a.colore }} /> : null; })}
    </div>
  );
}

function stato(c: Cosa): string {
  const s = c.stato;
  if (c.kind === 'cavalletto' && s?.titolo) return `«${s.titolo}», di ${s.di}.`;
  if (c.lastRunSummary) return String(c.lastRunSummary).slice(0, 160);
  return '';
}
function Scheda({ cosa, onChiudi, onUsa }: { cosa: Cosa; stanza: Stanza; onChiudi: () => void; onUsa: (uso: string, testo?: string) => void }) {
  const v = cosa.kind ? voce(cosa.kind) : null, [testo, setTesto] = useState('');
  const usi = v ? [...v.usi] : [{ id: 'usa', nome: cosa.fnConfig?.label || 'Usa' }] as Array<{ id: string; nome: string; chiede?: string }>;
  const chiede = usi.find((u) => u.chiede), s = stato(cosa), largo = ['lavagna', 'maxischermo', 'obsidian', 'galleria'].includes(cosa.kind ?? '');
  return (
    <div role="dialog" aria-label={v?.nome ?? cosa.name} className={`entra pointer-events-auto absolute bottom-16 left-1/2 z-20 max-h-[72%] -translate-x-1/2 overflow-y-auto rounded-2xl bg-[#0f181b] text-[#e6edeb] shadow-[0_0_0_1px_rgba(255,255,255,.12),0_18px_44px_-14px_rgba(0,0,0,.8)] ${largo ? 'w-[min(560px,94%)]' : 'w-[min(360px,90%)]'}`}>
      <header className="flex items-start gap-3 border-b border-white/10 px-4 py-3"><p className="min-w-0 flex-1 font-voce text-[22px] leading-tight">{cosa.name ?? v?.nome}</p><button type="button" aria-label="Chiudi" onClick={onChiudi} className="-mr-1.5 rounded-lg p-1.5 text-white/60 hover:bg-white/10 hover:text-white cursor-pointer"><X className="h-4 w-4" /></button></header>
      <div className="px-4 pb-4 pt-3"><Dentro cosa={cosa} />
      {!largo && <p className="text-[14px] leading-snug text-white/70">{v?.cosa ?? cosa.description}</p>}
      {s && <p className="mt-1.5 text-[14px] font-semibold">{s}</p>}
      {chiede && <input autoFocus aria-label={chiede.chiede} placeholder={chiede.chiede!.replace(/^./, (x) => x.toUpperCase())} value={testo} onChange={(e) => setTesto(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && testo.trim()) onUsa(chiede.id, testo); }} className="mt-3 w-full rounded-lg border border-white/20 bg-white/5 px-3 py-2 text-sm text-white placeholder:text-white/55" />}
      {usi.length > 0 && (!largo || cosa.kind === 'obsidian') && <div className="mt-3 flex flex-wrap gap-2">{usi.map((u, i) => <button key={u.id} type="button" disabled={Boolean(u.chiede) && !testo.trim()} onClick={() => onUsa(u.id, testo)} className={`rounded-lg px-3.5 py-2 text-sm font-semibold cursor-pointer transition active:translate-y-px disabled:opacity-40 disabled:cursor-not-allowed ${i || largo ? 'border border-white/20 hover:bg-white/10' : 'bg-[#ffd24a] text-[#1a1605] hover:bg-[#ffdc70]'}`}>{u.nome}</button>)}</div>}</div>
    </div>
  );
}
/** Davanti a qualcuno: 1 per parlargli, 2 per rileggere tutto ciò che vi siete detti. Resta aperto finché non risponde. */
function Parla({ chi, stanze, onChiudi, onManda }: { chi: string; stanze: Stanza[]; onChiudi: () => void; onManda: (t: string) => void }) {
  const { chatAperta, chats, conversazioneCon, isola, nuovaChat, pensano } = useLab(), titolo = chats.find((c) => c.id === chatAperta)?.titolo || 'Nuova chat', [t, setT] = useState(''), [modo, setModo] = useState<'scelta' | 'parla' | 'leggi'>('scelta'), a = isola.abitanti.find((x) => x.id === chi), pensa = pensano.includes(chi);
  const tutti = modo === 'scelta' ? [] : conversazioneCon(chi), detti = modo === 'parla' ? tutti.slice(-2) : tutti, fondo = useRef<HTMLDivElement>(null), ospite = (isola.invitati ?? []).find((o) => o.nome === chi);
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onChiudi(); } else if (modo === 'scelta' && (e.key === '1' || e.key === '2')) { e.preventDefault(); setModo(e.key === '1' ? 'parla' : 'leggi'); } };
    window.addEventListener('keydown', f, true); return () => window.removeEventListener('keydown', f, true);
  }, [modo]);
  useEffect(() => { fondo.current?.scrollIntoView({ block: 'end' }); }, [modo, tutti.length, pensa]);
  const tasto = 'flex w-full items-center gap-3 rounded-2xl border border-[#e2d6c0] bg-white px-3.5 py-3 text-left text-sm font-semibold cursor-pointer transition hover:border-[#b9a887] active:scale-[.98]';
  const cap = 'inline-flex h-6 min-w-6 items-center justify-center rounded-md bg-[#2a2520] px-1.5 text-xs font-semibold text-white';
  return (
    <div role="dialog" aria-label={chi} className={`entra pointer-events-auto absolute bottom-16 left-1/2 z-20 flex max-h-[calc(100%-120px)] -translate-x-1/2 flex-col rounded-3xl bg-[#fffaf0] p-4 text-[#2a2520] shadow-2xl ${modo === 'leggi' ? 'w-[min(560px,92%)]' : 'w-[min(400px,90%)]'}`}>
      <button type="button" aria-label="Chiudi" onClick={onChiudi} className="absolute right-3 top-3 rounded-full p-1.5 text-[#8d8271] hover:bg-black/5 cursor-pointer"><X className="h-4 w-4" /></button>
      <p className="font-voce text-xl font-medium">{chi}</p>
      <p className="text-[13px] text-[#6d6353]">{pensa ? 'Ci sta pensando' : a ? `${a.fa.replace(/^./, (x) => x.toUpperCase())}, in ${stanze.find((s) => s.id === a.stanza)?.name ?? 'un\'altra isola'}` : ''}</p>
      <p className="mt-1.5 flex items-center gap-2 text-[13px] text-[#6d6353]"><span className="min-w-0 truncate">Chat: <b className="font-semibold text-[#2a2520]">{titolo}</b></span>{chats.find((c) => c.id === chatAperta)?.messaggi.length ? <button type="button" onClick={nuovaChat} className="shrink-0 rounded-lg px-1.5 py-0.5 font-semibold underline decoration-[#cbbd9f] underline-offset-2 hover:bg-black/5 cursor-pointer">Nuova chat</button> : null}</p>
      {modo === 'scelta' ? <div className="mt-3 space-y-2">
        <button type="button" onClick={() => setModo('parla')} className={tasto}><kbd className={cap}>1</kbd><MessageCircle className="h-4 w-4" aria-hidden />Parla con {chi}</button>
        <button type="button" onClick={() => setModo('leggi')} className={tasto}><kbd className={cap}>2</kbd><ScrollText className="h-4 w-4" aria-hidden />Leggi la conversazione</button>
      </div> : <>
        <div className="mt-3 min-h-0 flex-1 select-text space-y-2.5 overflow-y-auto pr-1 text-sm leading-relaxed">
          {!detti.length && !pensa && <p className="py-4 text-center text-[#8d8271]">In questa chat non vi siete ancora detti niente.</p>}
          {detti.map((m, i) => m.role === 'user' ? <p key={i} className="ml-auto w-fit max-w-[85%] whitespace-pre-line rounded-2xl rounded-br-md bg-[#eadfc9] px-3 py-2 [overflow-wrap:anywhere]">{m.shown}</p> : <div key={i} className="w-fit max-w-[92%] whitespace-pre-line rounded-2xl rounded-bl-md bg-white px-3 py-2 shadow-sm [overflow-wrap:anywhere]">{(m.shown ?? '').replace(/\*\*|__|`|^#+ /gm, '').replace(/^[-*] /gm, '• ')}</div>)}
          {pensa && <div role="status" aria-label={`${chi} ci pensa`} className="flex w-fit gap-1 rounded-2xl rounded-bl-md bg-white px-3.5 py-3 shadow-sm">{[0, 1, 2].map((i) => <i key={i} className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#b3a897]" style={{ animationDelay: `${i * 130}ms` }} />)}</div>}
          {!pensa && ospite && !ospite.ponte && ospite.posta > 0 && <p className="text-[13px] text-[#6d6353]">Il messaggio è nella sua cassetta. Il ponte è spento: accendilo, o chiamalo da Conversazione.</p>}
          <div ref={fondo} />
        </div>
        <form onSubmit={(e) => { e.preventDefault(); if (t.trim()) { onManda(t.trim()); setT(''); } }} className="mt-3 flex gap-2"><input autoFocus={modo === 'parla'} aria-label={`Di' qualcosa a ${chi}`} placeholder={`Di' qualcosa a ${chi}`} value={t} onChange={(e) => setT(e.target.value)} className="min-w-0 flex-1 rounded-xl border border-[#e2d6c0] bg-white px-3 py-2 text-sm" /><button type="submit" disabled={!t.trim()} className="rounded-xl bg-[#2a2520] px-4 text-sm font-semibold text-white disabled:opacity-40 cursor-pointer">Parla</button></form>
      </>}
    </div>
  );
}
/** La levetta per il telefono. */
function Leva({ onLeva }: { onLeva: (x: number, y: number) => void }) {
  const base = useRef<HTMLDivElement>(null), [p, setP] = useState({ x: 0, y: 0 });
  const muovi = (e: React.PointerEvent) => { const r = base.current!.getBoundingClientRect(); let x = (e.clientX - r.left - r.width / 2) / (r.width / 2), y = (e.clientY - r.top - r.height / 2) / (r.height / 2); const n = Math.hypot(x, y); if (n > 1) { x /= n; y /= n; } setP({ x, y }); onLeva(x, -y); };
  const lascia = () => { setP({ x: 0, y: 0 }); onLeva(0, 0); };
  return <div ref={base} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); muovi(e); }} onPointerMove={(e) => { if (e.buttons) muovi(e); }} onPointerUp={lascia} onPointerCancel={lascia} className={`${vetro} pointer-events-auto absolute bottom-24 left-6 h-28 w-28 touch-none rounded-full lg:hidden`}><i className="absolute left-1/2 top-1/2 h-12 w-12 rounded-full bg-white/85" style={{ transform: `translate(calc(-50% + ${p.x * 34}px), calc(-50% + ${p.y * 34}px))` }} /></div>;
}

const SEGNI: Record<string, [string, string]> = { fatto: ['Fatto', '#5cc795'], 'in corso': ['Ci lavora', '#ffd24a'], 'da controllare': ['In controllo', '#8fb8ff'], bloccato: ['Fermo', '#ff9d8c'], 'da fare': ['Da fare', '#93a4a3'] };
/** Aprire una lavagna mostra la lavagna: qui dentro c'è la cosa vera, da leggere e da aprire. */
function Dentro({ cosa }: { cosa: Cosa }) {
  const { isola, setViewer, vai } = useLab(), l = isola.lavoro, m = l?.mostra, apri = 'mt-3 rounded-lg bg-[#ffd24a] px-3.5 py-2 text-sm font-semibold text-[#1a1605] cursor-pointer hover:bg-[#ffdc70] active:translate-y-px';
  if (cosa.kind === 'lavagna' || cosa.kind === 'galleria') { const c = (l?.compiti ?? []).filter((q) => cosa.kind === 'lavagna' || q.stato === 'fatto'); return <>
    {l?.traguardo && cosa.kind === 'lavagna' && <p className="mb-3 text-[15px] leading-snug">{primaFrase(l.traguardo)}</p>}
    {!c.length && <p className="text-[14px] text-white/70">{cosa.kind === 'lavagna' ? 'Non c\'è ancora un obiettivo.' : 'Le opere finite compaiono qui.'}</p>}
    <ul className="divide-y divide-white/10 border-y border-white/10">{c.map((q, i) => <li key={i} className="flex items-baseline gap-3 py-2 text-[14px]"><span className="w-[84px] shrink-0 font-semibold" style={{ color: (SEGNI[q.stato] ?? SEGNI['da fare'])[1] }}>{(SEGNI[q.stato] ?? SEGNI['da fare'])[0]}</span>{q.file ? <button type="button" onClick={() => setViewer(q.file!)} className="min-w-0 flex-1 text-left underline decoration-white/30 underline-offset-4 hover:decoration-white cursor-pointer">{q.titolo}</button> : <span className="min-w-0 flex-1">{q.titolo}</span>}<span className="shrink-0 text-white/70">{q.chi}</span></li>)}</ul>
    <button type="button" onClick={() => vai('obiettivo')} className={apri}>Apri l'obiettivo</button></>; }
  if (cosa.kind === 'maxischermo') return !m ? <p className="text-[14px] text-white/70">Qui appare ogni lavoro consegnato.</p> : <>
    {tipoMedia(m.file) === 'video' ? <video src={indirizzo(m.file, m.v)} controls playsInline aria-label={m.file} className="mb-3 max-h-[320px] w-full rounded-lg bg-black" /> : m.immagine && <img src={`/api/vetrina?v=${m.v}`} alt={`Anteprima di ${m.file}`} className="mb-3 max-h-[300px] w-full rounded-lg bg-black object-contain" />}
    <p className="text-[15px] font-semibold leading-snug">{m.titolo ?? m.file.split('/').at(-1)}</p><p className="text-[13px] text-white/60">{m.chi}, {m.file.split('/').at(-1)}</p>
    {!m.immagine && (m.voci?.length ? <dl className="mt-3 divide-y divide-white/10 border-y border-white/10">{m.voci.map(([k, v], i) => <div key={i} className="grid grid-cols-[120px_1fr] gap-3 py-2 text-[14px]"><dt className="text-white/60">{k}</dt><dd className="leading-snug">{v}</dd></div>)}</dl> : <pre className="mt-3 max-h-52 overflow-auto rounded-lg bg-black/40 p-3 font-mono text-[12px] leading-relaxed">{m.righe.join('\n')}</pre>)}
    <button type="button" onClick={() => setViewer(m.file)} className={apri}>Apri il file</button></>;
  if (cosa.kind === 'obsidian') { const b = (isola.libri ?? []).filter((x) => x.m === cosa.instanceId).sort((a, z) => z.t - a.t); return b.length ? <><p className="mb-2 text-[14px] text-white/70">{b.length === 1 ? 'Un file salvato' : `${b.length} file salvati`}. Ogni libro ha il colore di chi l'ha scritto.</p><ul className="max-h-64 divide-y divide-white/10 overflow-y-auto border-y border-white/10">{b.map((x) => <li key={x.f}><button type="button" onClick={() => setViewer(x.f)} className="flex w-full items-center gap-3 py-2 text-left text-[14px] hover:bg-white/5 cursor-pointer"><i className="h-5 w-1.5 shrink-0" style={{ background: x.c }} /><span className="min-w-0 flex-1 truncate">{x.f.split('/').at(-1)}</span><span className="shrink-0 text-white/60">{x.chi}</span></button></li>)}</ul></> : <p className="text-[14px] text-white/70">Ancora vuota. Quando qualcuno salva un file, lo stampa e lo porta qui.</p>; }
  return null;
}
