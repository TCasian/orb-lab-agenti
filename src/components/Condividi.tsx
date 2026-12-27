import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Copy, Download, Eye, Radio, Share2, X } from 'lucide-react';
import { useLab } from '../lab/contesto';
import { pesa } from '../lab/media';
import { leggi, manda, messaggio } from '../lab/rete';
import { Bottone, Icona, Interruttore, Sottoschede } from './pannello';

type Pronta = { html: string; coperti: number; peso: number; file: string[]; saltati: string[] };
const nomeFile = (t: string) => `${t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'chat'}.html`;

/** Condivide questa chat, e l'isola com'è adesso: una pagina che si apre ovunque, senza Orb. */
export function Condividi() {
  const { chat } = useLab(), [aperto, setAperto] = useState(false); if (!chat.some((m) => m.shown)) return null;
  return <><button type="button" onClick={() => setAperto(true)} className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium text-slate-300 hover:bg-slate-800 hover:text-slate-50 cursor-pointer"><Share2 className="h-4 w-4" aria-hidden />Condividi</button>{aperto && <Scelte onChiudi={() => setAperto(false)} />}</>;
}
type Diretta = { attiva: boolean; stato?: 'apre' | 'aperta' | 'caduta'; errore?: string; url?: string; chat?: string; scrive?: boolean; conIsola?: boolean; entra?: boolean; costruisce?: boolean; diretto?: boolean; costruttori?: Array<{ nome: string; quante: number }>; fine?: number; amici?: string[] };
function useDiretta(svelto = false) {
  const [d, setD] = useState<Diretta>({ attiva: false }), prendi = useCallback(() => leggi<Diretta>('/api/diretta').then(setD).catch(() => {}), []);
  useEffect(() => { void prendi(); const t = window.setInterval(prendi, svelto ? 1200 : 4000); return () => window.clearInterval(t); }, [prendi, svelto]);
  return { d, setD };
}
/** Finché qualcuno può guardare lo si deve vedere sempre, e poter chiudere subito. */
export function InDiretta() {
  const { chatAperta } = useLab(), { d, setD } = useDiretta(); if (!d.attiva || d.stato === 'caduta') return null;
  const n = d.amici?.length ?? 0;
  return <span className="flex shrink-0 items-center gap-2 text-sm text-slate-300"><i aria-hidden className="respira h-2 w-2 rounded-full bg-red-500" />{d.chat === chatAperta ? 'In diretta' : 'Diretta in un\'altra chat'}{n > 0 && <span className="max-w-[180px] truncate text-slate-400" title={d.amici!.join(', ')}>{n === 1 ? `con ${d.amici![0]}` : `con ${n} persone`}</span>}<button type="button" onClick={() => void manda<Diretta>('/api/diretta', { azione: 'chiudi' }).then(setD).catch(() => {})} className="rounded-lg px-2 py-1 hover:bg-slate-800 hover:text-slate-50 cursor-pointer">Chiudi</button></span>;
}
function Scelte({ onChiudi }: { onChiudi: () => void }) {
  const [modo, setModo] = useState<'foto' | 'diretta'>('foto'), finestra = useRef<HTMLDialogElement>(null);
  useEffect(() => { finestra.current?.showModal(); }, []);
  return (
    <dialog ref={finestra} aria-label="Condividi questa chat" onClose={onChiudi} onClick={(e) => { if (e.target === e.currentTarget) onChiudi(); }} className="m-auto w-[min(520px,calc(100vw-1.5rem))] rounded-2xl border border-slate-700 bg-piano p-0 text-slate-200 shadow-alto backdrop:bg-black/60">
      <div className="p-5 sm:p-6">
        <div className="mb-3 flex items-start gap-3"><h2 className="min-w-0 flex-1 font-voce text-[22px] font-semibold leading-tight text-slate-50">Condividi questa chat</h2><Icona nome="Chiudi" onClick={onChiudi}><X /></Icona></div>
        <Sottoschede etichetta="Come condividere" valore={modo} onScegli={setModo} voci={[['foto', 'Una fotografia'], ['diretta', 'In diretta']]} />
        {modo === 'foto' ? <Fotografia onChiudi={onChiudi} /> : <InTempoReale />}
      </div>
    </dialog>
  );
}
/** Un link che si aggiorna da solo. Passa da internet: si apre solo premendo, e si spegne con un tasto. */
function InTempoReale() {
  const { chatAperta, chats, vita, progetti: { soloChat } } = useLab(), { d, setD } = useDiretta(true), qui = d.attiva && d.chat === chatAperta, [scrive, setScrive] = useState(true), [conIsola, setConIsola] = useState(!soloChat), [entra, setEntra] = useState(true), [costruisce, setCostruisce] = useState(true), [diretto, setDiretto] = useState(true), [errore, setErrore] = useState(''), [attesa, setAttesa] = useState(false), [copiato, setCopiato] = useState(false);
  const fai = async (x: object) => { setErrore(''); setAttesa(true); try { setD(await manda<Diretta>('/api/diretta', x)); } catch (e) { setErrore(messaggio(e)); } finally { setAttesa(false); } };
  const apri = async () => { if (d.attiva && !qui && d.stato !== 'caduta' && !confirm('C\'è già una diretta in un\'altra chat. La chiudo e apro questa?')) return; await fai({ azione: 'apri', chat: chatAperta, titolo: chats.find((c) => c.id === chatAperta)?.titolo ?? '', scrive, conIsola, entra, costruisce, diretto }); };
  const regola = (x: { scrive?: boolean; conIsola?: boolean; entra?: boolean; costruisce?: boolean; diretto?: boolean }) => { if (x.diretto !== undefined) setDiretto(x.diretto); if (x.entra !== undefined) setEntra(x.entra); if (x.costruisce !== undefined) setCostruisce(x.costruisce); if (x.scrive !== undefined) setScrive(x.scrive); if (x.conIsola !== undefined) setConIsola(x.conIsola); if (qui) void fai({ azione: 'regola', ...x }); };
  const copia = () => { void navigator.clipboard.writeText(d.url!).then(() => { setCopiato(true); window.setTimeout(() => setCopiato(false), 1800); }).catch(() => setErrore('Non riesco a copiare: selezionalo a mano.')); };
  const aperta = qui && d.stato === 'aperta', apre = qui && d.stato === 'apre', caduta = qui && d.stato === 'caduta';
  return (
    <>
      <p className="text-[15px] text-slate-400">Chi ha il link vede questa chat andare avanti da sola, e può scriverci. Vede tutto ciò che scrivi qui finché non la chiudi. Funziona mentre Orb e questa pagina sono aperti, al massimo 4 ore.</p>
      <div className="my-4 space-y-3 border-y border-slate-800 py-4">
        <Interruttore titolo="Può scrivere" nota="I suoi messaggi arrivano in questa chat." attivo={qui ? d.scrive !== false : scrive} onCambia={(v) => regola({ scrive: v })} />
        {(qui ? d.scrive !== false : scrive) && <Interruttore titolo="Parla agli agenti da solo" nota="Sceglie a chi scrivere e quello gli risponde, senza passare da te né da Orb. Per un ospite gli agenti leggono i file di questo progetto e usano web e Python chiuso qui dentro: niente comandi sul PC, niente browser, niente agenti nuovi. Spento, li passi tu uno per uno." attivo={qui ? d.diretto === true : diretto} onCambia={(v) => regola({ diretto: v })} />}
        {!soloChat && <Interruttore titolo="L'isola in 3D" nota="Vede chi si muove e che cosa costruite, mentre succede." attivo={qui ? d.conIsola !== false : conIsola} onCambia={(v) => regola({ conIsola: v })} />}
        {(qui ? d.conIsola !== false : conIsola) && <><Interruttore titolo="Può entrare sull'isola" nota="Cammina con un corpo suo, anche in prima persona. Tu lo vedi, e lui vede te." attivo={qui ? d.entra !== false : entra} onCambia={(v) => regola({ entra: v })} />
        {(qui ? d.entra !== false : entra) && <Interruttore titolo="Può costruire" nota="Oggetti, stanze e terra. Sposta e toglie solo ciò che ha messo lui." attivo={qui ? d.costruisce !== false : costruisce} onCambia={(v) => regola({ costruisce: v })} />}</>}
      </div>
      {qui && d.costruttori?.map((c) => <div key={c.nome} className="mb-2 flex items-center gap-3 text-sm text-slate-300"><span className="flex-1">{c.nome} ha costruito {c.quante === 1 ? 'una cosa' : `${c.quante} cose`}.</span><Bottone onClick={() => { if (confirm(`Tolgo tutto ciò che ha costruito ${c.nome}?`)) void fai({ azione: 'ripulisci', nome: c.nome }); }}>Togli tutto</Bottone></div>)}
      {aperta && <div className="mb-3 flex gap-2"><input readOnly aria-label="Link della diretta" value={d.url} onFocus={(e) => e.target.select()} className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-campo px-3 py-2 text-sm text-slate-200" /><Bottone tono="primario" onClick={copia} className="inline-flex shrink-0 items-center gap-2">{copiato ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}{copiato ? 'Copiato' : 'Copia'}</Bottone></div>}
      <div role="status" className="min-h-[28px] text-sm text-slate-400">{errore || caduta ? <span className="text-red-300">{errore || d.errore}</span> : apre ? <span className="respira">Apro il collegamento, una decina di secondi.</span> : aperta ? (d.amici?.length ? `Adesso guarda: ${d.amici.join(', ')}.` : 'Mandagli il link: chiunque lo abbia può entrare.') : vita.stato.capo === 'altra' ? 'Stai usando Orb da un\'altra pagina: tocca questa per guidarla da qui.' : ''}</div>
      <div className="mt-3 flex flex-wrap gap-2">{!qui || caduta ? <Bottone tono="primario" disabled={attesa} onClick={() => void apri()} className="inline-flex items-center gap-2"><Radio className="h-4 w-4" />{caduta ? 'Riapri' : 'Apri la diretta'}</Bottone> : <Bottone disabled={attesa} onClick={() => void fai({ azione: 'chiudi' })}>Chiudi la diretta</Bottone>}</div>
    </>
  );
}
function Fotografia({ onChiudi }: { onChiudi: () => void }) {
  const { avvisa, chat, chatAperta, chats, progetti: { soloChat } } = useLab(), titolo = chats.find((c) => c.id === chatAperta)?.titolo || 'Una chat';
  const [conIsola, setConIsola] = useState(!soloChat), [conFile, setConFile] = useState(true), [passi, setPassi] = useState(true), [p, setP] = useState<Pronta | null>(null), [errore, setErrore] = useState(''), giro = useRef(0);
  const visibili = chat.filter((m) => m.shown), file = visibili.flatMap((m) => [...(m.file ?? []), ...(m.passi ?? []).filter((x) => x.tool === 'Write' && x.path).map((x) => x.path!)]), haPassi = visibili.some((m) => m.tipo === 'passo');
  useEffect(() => {
    const n = ++giro.current; setP(null); setErrore('');
    const messaggi = visibili.filter((m) => passi || m.tipo !== 'passo').map(({ role, shown, agentName, agentColor, a, tipo, verso, file: f, passi: q }) => { const l = [...new Set([...(f ?? []), ...(q ?? []).filter((x) => x.tool === 'Write' && x.path).map((x) => x.path!)])].slice(-4); return { role, shown, agentName, agentColor, a, tipo, verso, ...(l.length ? { file: l } : {}) }; });
    manda<Pronta>('/api/condividi', { titolo, messaggi, conIsola, conFile }).then((r) => { if (giro.current === n) setP(r); }).catch((e) => { if (giro.current === n) setErrore(messaggio(e)); });
  }, [conIsola, conFile, passi]);
  const pezzo = () => new File([p!.html], nomeFile(titolo), { type: 'text/html' }), puo = Boolean(p && navigator.canShare?.({ files: [pezzo()] }));
  const scarica = () => { const u = URL.createObjectURL(pezzo()), a = document.createElement('a'); a.href = u; a.download = nomeFile(titolo); a.click(); window.setTimeout(() => URL.revokeObjectURL(u), 60_000); avvisa('Salvata nei Download. Mandala al tuo amico: si apre con un doppio clic.'); onChiudi(); };
  const vedi = () => { const u = URL.createObjectURL(pezzo()); window.open(u, '_blank', 'noopener'); window.setTimeout(() => URL.revokeObjectURL(u), 120_000); };
  const invia = () => { navigator.share({ files: [pezzo()], title: titolo }).then(onChiudi).catch((e) => { if ((e as Error).name !== 'AbortError') scarica(); }); };
  return (
    <>
        <p className="mb-4 text-[15px] text-slate-400">Una pagina che si apre in qualunque browser, anche sul telefono. È ferma ad adesso: ciò che scrivi dopo non ci finisce.</p>
        <div className="space-y-3 border-y border-slate-800 py-4">
          {!soloChat && <Interruttore titolo="L'isola in 3D" nota="Com'è adesso, da girare con il mouse o con le dita." attivo={conIsola} onCambia={setConIsola} />}
          {haPassi && <Interruttore titolo="I passi di chi lavora" nota="Spento: restano solo le risposte e i risultati." attivo={passi} onCambia={setPassi} />}
          {file.length > 0 && <Interruttore titolo="I file consegnati" nota="Video, immagini e testi di questa chat, da aprire dentro la pagina." attivo={conFile} onCambia={setConFile} />}
        </div>
        <div role="status" className="min-h-[52px] py-3 text-sm text-slate-400">
          {errore ? <span className="text-red-300">{errore}</span> : !p ? <span className="respira">Preparo la pagina. La prima volta ci vuole qualche secondo.</span>
            : <>{visibili.length} messaggi, {pesa(p.peso)}{p.file.length ? `, ${p.file.length} file` : ''}. {p.coperti ? `Ho coperto ${p.coperti} dati privati, come chiavi, email o percorsi del PC. ` : ''}{p.saltati.length ? `Troppo grandi, restano fuori: ${p.saltati.join(', ')}. ` : ''}<b className="font-semibold text-slate-200">Dai un'occhiata prima di mandarla.</b></>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Bottone tono="primario" disabled={!p} onClick={puo ? invia : scarica} className="inline-flex items-center gap-2">{puo ? <Share2 className="h-4 w-4" /> : <Download className="h-4 w-4" />}{puo ? 'Manda' : 'Scarica la pagina'}</Bottone>
          {puo && <Bottone disabled={!p} onClick={scarica} className="inline-flex items-center gap-2"><Download className="h-4 w-4" />Scarica</Bottone>}
          <Bottone disabled={!p} onClick={vedi} className="inline-flex items-center gap-2"><Eye className="h-4 w-4" />Anteprima</Bottone>
        </div>
    </>
  );
}
