import { Check, CircleDashed, Eye, Hammer, OctagonAlert, Plus, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useLab } from '../../lab/contesto';
import { leggi, manda, messaggio } from '../../lab/rete';
import { coloreOspite } from '../../mondo/catalogo';
import { Bottone, campo, Icona, Pagina, Sezione } from '../pannello';
import { Sfera } from '../Sfera';
import { primaFrase } from '../../mondo/regole';

type Compito = { id: number; titolo: string; cosa: string; chi: string; dopo: number[]; stato: 'da fare' | 'in corso' | 'da controllare' | 'fatto' | 'bloccato'; giri: number; esito?: string; file: string[]; giudizio?: string; nota?: string; domanda?: string };
type Obiettivo = { traguardo: string; stato: 'bozza' | 'al lavoro' | 'in pausa' | 'finito'; squadra: Array<{ nome: string; ruolo: string; carattere: string }>; compiti: Compito[]; resoconto?: string; flusso?: { nome: string; tetto: number; spese: number } };
type Lavoratore = { nome: string; tipo: 'agente' | 'claude'; ruolo: string; pronto: boolean };
type Tutto = { obiettivo: Obiettivo | null; lavoratori: Lavoratore[] };
const STATO = { 'da fare': [CircleDashed, 'Da fare', 'text-slate-500'], 'in corso': [Hammer, 'Ci lavora', 'text-sky-300'], 'da controllare': [Eye, 'In controllo', 'text-amber-300'], fatto: [Check, 'Fatto', 'text-emerald-400'], bloccato: [OctagonAlert, 'Aspetta te', 'text-red-300'] } as const;

/** Un traguardo solo, e tutti che ci lavorano. */
export function ObiettivoPannello() {
  const { alGruppo, apriChat, chats, isola, loadDisk, setViewer, swarmAgents, vai } = useLab(), chat = chats.find((c) => c.id === 'gruppo');
  const [d, setD] = useState<Tutto>({ obiettivo: null, lavoratori: [] }), [testo, setTesto] = useState(''), [attesa, setAttesa] = useState(''), [errore, setErrore] = useState(''), [letto, setLetto] = useState(false);
  const guarda = useCallback(() => leggi<Tutto>('/api/obiettivo').then((x) => { setD(x); setLetto(true); }).catch(() => {}), []);
  useEffect(() => { void guarda(); const t = window.setInterval(() => { if (document.visibilityState === 'visible') void guarda(); }, 2500); return () => window.clearInterval(t); }, [guarda]);
  const fai = async (azione: string, x: object = {}) => { setErrore(''); setAttesa(azione); try { setD(await manda<Tutto>('/api/obiettivo', { azione, ...x })); setAttesa(''); return true; } catch (e) { setErrore(messaggio(e)); setAttesa(''); return false; } };
  const o = d.obiettivo, file = o?.compiti.flatMap((c) => c.file).join() ?? ''; useEffect(() => { if (file) void loadDisk().catch(() => {}); }, [file]);
  const colore = (n: string) => swarmAgents.find((a) => a.name === n)?.color ?? ((isola.invitati ?? []).some((i) => i.nome === n) ? coloreOspite(n) : '#94a3b8');
  if (!letto) return <Pagina titolo="Obiettivo">{null}</Pagina>;

  if (!o) return (
    <Pagina titolo="Obiettivo" nota="Scrivi dove vuoi arrivare. Orb lo divide in compiti, li dà a chi è più adatto, e ognuno parte dal lavoro degli altri. Un controllo a parte guarda i file veri prima che un compito valga come fatto.">
      <form onSubmit={(e) => { e.preventDefault(); void fai('dividi', { testo }); }} className="space-y-4">
        <textarea autoFocus aria-label="Traguardo" rows={5} value={testo} onChange={(e) => setTesto(e.target.value)} placeholder="Per esempio: una guida di viaggio alle isole greche per chi ha pochi soldi, con itinerario, prezzi veri e una pagina web da aprire" className={`${campo} !text-base leading-relaxed`} />
        <Gruppo l={d.lavoratori} colore={colore} vai={() => vai('agenti')} />
        {errore && <p role="alert" className="text-sm text-red-300">{errore}</p>}
        <Bottone type="submit" tono="primario" disabled={!testo.trim() || Boolean(attesa)}>{attesa ? 'Orb sta dividendo il lavoro' : 'Dividi in compiti'}</Bottone>
      </form>
    </Pagina>
  );

  const fatti = o.compiti.filter((c) => c.stato === 'fatto').length, bozza = o.stato === 'bozza', fermo = o.stato === 'in pausa', nomi = [...new Set([...d.lavoratori.map((l) => l.nome), ...o.squadra.map((s) => s.nome)])];
  return (
    <Pagina titolo="Obiettivo" azione={<div className="flex flex-wrap gap-2">
      {chat && <Bottone onClick={() => { apriChat('gruppo'); vai('chat'); }}>Chat del gruppo{chat.nuovi ? `, ${chat.nuovi} da leggere` : ''}</Bottone>}
      {o.stato === 'al lavoro' && <Bottone onClick={() => void fai('pausa')}>Ferma tutti</Bottone>}
      {(bozza || fermo) && <Bottone tono="primario" disabled={Boolean(attesa)} onClick={() => void fai('avvia')}>{bozza ? 'Dai il via' : 'Riprendi'}</Bottone>}
      {o.stato === 'finito' && !o.flusso && <Bottone tono="primario" disabled={Boolean(attesa)} onClick={() => { setAttesa('salva'); setErrore(''); manda('/api/workflow', { azione: 'salva' }).then(() => vai('workflow')).catch((e) => { setErrore(messaggio(e)); setAttesa(''); }); }}>Salva come workflow</Bottone>}
      {o.stato !== 'al lavoro' && <Bottone tono="pericolo" onClick={() => { if (o.stato === 'finito' || bozza || confirm('Chiudere questo obiettivo? I file restano.')) void fai('cancella').then((ok) => { if (ok) setTesto(bozza ? o.traguardo : ''); }); }}>{bozza ? 'Riscrivi' : o.stato === 'finito' ? 'Nuovo obiettivo' : 'Chiudi'}</Bottone>}
    </div>}>
      <div className="space-y-5">
        <div>{o.flusso && <button type="button" onClick={() => vai('workflow')} className="mb-1.5 text-sm text-slate-400 underline-offset-2 hover:text-slate-200 hover:underline cursor-pointer">Workflow «{o.flusso.nome}», {o.flusso.spese} risposte usate su {o.flusso.tetto}</button>}<Traguardo t={o.traguardo} />
          <div className="mt-3 flex items-center gap-3"><span role="progressbar" aria-label="Compiti fatti" aria-valuemin={0} aria-valuemax={o.compiti.length} aria-valuenow={fatti} className="h-2 flex-1 overflow-hidden rounded-full bg-slate-800"><i className="block h-full rounded-full bg-emerald-500 transition-[width] duration-700" style={{ width: `${o.compiti.length ? (fatti / o.compiti.length) * 100 : 0}%` }} /></span><span className="text-sm tabular-nums text-slate-400">{fatti} su {o.compiti.length}</span></div>
          <p className="mt-2 text-sm text-slate-400">{bozza ? 'È una proposta: cambia chi fa cosa, togli o aggiungi, poi dai il via.' : fermo ? 'Fermo. Ciò che è fatto resta.' : o.stato === 'finito' ? 'Finito: ogni compito è stato controllato.' : 'Vanno avanti da soli e si parlano nella chat del gruppo. Se serve qualcosa da te te lo chiedono lì.'}</p>
          {o.resoconto && <button type="button" onClick={() => setViewer(o.resoconto!)} className="mt-3 rounded-full border border-slate-600 px-3.5 py-1.5 text-sm font-medium text-slate-100 hover:bg-slate-800 cursor-pointer">Leggi il resoconto</button>}
        </div>
        {errore && <p role="alert" className="text-sm text-red-300">{errore}</p>}
        {bozza && o.squadra.length > 0 && <Sezione titolo="Agenti nuovi" nota="Orb propone di crearli per questo obiettivo. Nascono quando dai il via.">{o.squadra.map((s) => <p key={s.nome} className="text-[15px] text-slate-300"><b className="font-semibold text-slate-100">{s.nome}</b>, {s.ruolo}. <span className="text-slate-400">{s.carattere}</span></p>)}</Sezione>}
        <ol className="space-y-3">{o.compiti.map((c, i) => <Riga key={c.id} c={c} n={i + 1} tutti={o.compiti} nomi={nomi} lavoratori={d.lavoratori} colore={colore(c.chi)} modifica={bozza || (o.stato !== 'finito' && (c.stato === 'da fare' || c.stato === 'bloccato'))} fai={fai} rispondi={async (t) => { const ok = await alGruppo(t); void guarda(); return ok; }} />)}</ol>
        {o.stato !== 'al lavoro' && o.stato !== 'finito' && <Bottone onClick={() => void fai('aggiungi')}><span className="inline-flex items-center gap-2"><Plus className="h-4 w-4" aria-hidden />Aggiungi un compito</span></Bottone>}
      </div>
    </Pagina>
  );
}

/** Ciò che qualcuno chiede all'Architetto, con la risposta a portata di mano. */
function Domanda({ chi, testo, ferma, rispondi }: { chi: string; testo: string; ferma: boolean; rispondi: (t: string) => Promise<boolean> }) {
  const [t, setT] = useState(''), [errore, setErrore] = useState(false), [manda, setManda] = useState(false);
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (!t.trim()) return; setManda(true); setErrore(false); void rispondi(t.trim()).then((ok) => { setManda(false); if (ok) setT(''); else setErrore(true); }); }} className="space-y-2 rounded-xl border border-amber-400/30 bg-amber-400/5 p-3">
      <p className="text-sm font-medium text-amber-300">{chi} ti chiede{ferma ? '' : ', e intanto si va avanti'}</p>
      <p className="whitespace-pre-line text-[15px] leading-relaxed text-slate-200">{testo.replace(/\*\*/g, '')}</p>
      <div className="flex gap-2"><input aria-label={`Rispondi a ${chi}`} value={t} onChange={(e) => setT(e.target.value)} placeholder="Rispondi" className={`${campo} !py-2`} /><Bottone type="submit" tono="primario" disabled={!t.trim() || manda}>Rispondi</Bottone></div>
      {errore && <p role="alert" className="text-sm text-red-300">Non è partita: il motivo è nella chat del gruppo. Una chiave privata non si manda mai.</p>}
    </form>
  );
}

function Gruppo({ l, colore, vai }: { l: Lavoratore[]; colore: (n: string) => string; vai: () => void }) {
  return <div className="flex flex-wrap items-center gap-2 text-sm text-slate-400"><span>Ci sono:</span>{l.map((x) => <span key={x.nome} className={`inline-flex items-center gap-1.5 rounded-full border border-slate-700 px-2.5 py-1 ${x.pronto ? 'text-slate-200' : 'opacity-55'}`}><Sfera misura={14} colore={colore(x.nome)} />{x.nome}{x.pronto ? '' : ', ponte spento'}</span>)}{!l.length && <span>nessuno ancora, Orb proporrà chi serve</span>}<button type="button" onClick={vai} className="underline underline-offset-2 hover:text-slate-200 cursor-pointer">Gestisci</button></div>;
}

function Riga({ c, n, tutti, nomi, lavoratori, colore, modifica, fai, rispondi }: { rispondi: (t: string) => Promise<boolean>; c: Compito; n: number; tutti: Compito[]; nomi: string[]; lavoratori: Lavoratore[]; colore: string; modifica: boolean; fai: (a: string, x?: object) => Promise<boolean> }) {
  const { diskMeta, setViewer } = useLab(), [titolo, setTitolo] = useState(c.titolo), [cosa, setCosa] = useState(c.cosa), [I, nome, tinta] = STATO[c.stato], prima = c.dopo.map((k) => tutti.findIndex((x) => x.id === k) + 1).filter(Boolean);
  useEffect(() => { setTitolo(c.titolo); setCosa(c.cosa); }, [c.titolo, c.cosa]);
  const spento = c.chi && c.stato !== 'fatto' && lavoratori.some((l) => l.nome === c.chi && !l.pronto);
  return (
    <li className="rounded-2xl border border-slate-800 bg-piano p-4">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 w-5 shrink-0 text-right text-sm tabular-nums text-slate-500">{n}</span>
        <div className="min-w-0 flex-1 space-y-2">
          {modifica ? <input aria-label={`Titolo del compito ${n}`} value={titolo} onChange={(e) => setTitolo(e.target.value)} onBlur={() => { if (titolo.trim() && titolo !== c.titolo) void fai('correggi', { id: c.id, titolo }); }} className="w-full rounded-lg bg-transparent text-base font-semibold text-slate-50 focus:bg-campo focus:outline-none focus:ring-2 focus:ring-sky-500/30" /> : <h2 className="text-base font-semibold text-slate-50">{c.titolo}</h2>}
          {modifica ? <textarea aria-label={`Che cosa deve esserci alla fine, compito ${n}`} rows={2} placeholder="Che cosa deve esistere alla fine" value={cosa} onChange={(e) => setCosa(e.target.value)} onBlur={() => { if (cosa !== c.cosa) void fai('correggi', { id: c.id, cosa }); }} className={`${campo} !py-2 !text-sm`} /> : <p className="text-[15px] leading-relaxed text-slate-400">{c.cosa}</p>}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
            <span className="inline-flex items-center gap-2"><Sfera misura={16} colore={colore} attiva={c.stato === 'in corso'} />{modifica ? <select aria-label={`Chi fa il compito ${n}`} value={c.chi} onChange={(e) => void fai('correggi', { id: c.id, chi: e.target.value })} className={`${campo} !w-auto !py-1`}><option value="">Scegli chi</option>{nomi.map((x) => <option key={x} value={x}>{x}</option>)}</select> : <span className="text-slate-200">{c.chi}</span>}</span>
            <span className={`inline-flex items-center gap-1.5 ${tinta}`}><I className={`h-4 w-4 ${c.stato === 'in corso' ? 'animate-pulse' : ''}`} aria-hidden />{nome}{c.giri > 0 && c.stato !== 'fatto' ? `, rimandato ${c.giri === 1 ? 'una volta' : `${c.giri} volte`}` : ''}</span>
            {prima.length > 0 && c.stato === 'da fare' && <span className="text-slate-500">Dopo il {prima.join(' e il ')}</span>}
          </div>
          {spento && <p className="text-sm text-amber-300">Il ponte di {c.chi} è spento: accendilo o scegli qualcun altro.</p>}
          {c.domanda && <Domanda chi={c.chi} testo={c.domanda} ferma={c.stato === 'bloccato'} rispondi={rispondi} />}
          {c.nota && !c.domanda && !spento && <p className="text-sm text-slate-400">{c.nota}</p>}
          {c.giudizio && <p className="text-sm text-slate-400"><b className="font-medium text-slate-300">Controllo:</b> {c.giudizio}</p>}
          {c.esito && <details className="text-sm text-slate-400"><summary className="cursor-pointer">Cosa ha consegnato</summary><p className="mt-1.5 whitespace-pre-line leading-relaxed">{c.esito}</p></details>}
          {c.file.length > 0 && <div className="flex flex-wrap gap-1.5">{c.file.map((f) => <button key={f} type="button" disabled={!diskMeta.some((x) => x.path === f)} onClick={() => setViewer(f)} className="rounded-full border border-slate-700 px-3 py-1 text-sm text-slate-300 hover:border-slate-600 hover:text-slate-100 cursor-pointer disabled:cursor-default disabled:opacity-60">{f.split('/').at(-1)}</button>)}</div>}
          {(c.stato === 'bloccato' || c.stato === 'da controllare') && <div className="flex flex-wrap gap-2 pt-1">{c.stato === 'bloccato' && <Bottone onClick={() => void fai('riprova', { id: c.id })}>Riprova</Bottone>}<Bottone onClick={() => void fai('fatto', { id: c.id })}>Va bene così</Bottone></div>}
        </div>
        {modifica && c.stato === 'da fare' && <Icona nome={`Togli il compito ${n}`} onClick={() => void fai('togli', { id: c.id })} className="!h-8 !w-8"><Trash2 /></Icona>}
      </div>
    </li>
  );
}

/** La prima frase dice tutto; il resto, regole comprese, si apre se serve. */
function Traguardo({ t }: { t: string }) {
  const titolo = primaFrase(t), resto = t.trim().slice(titolo.length).replace(/^[.:\s]+/, '');
  return <><h2 className="font-voce text-[24px] leading-snug text-slate-50">{titolo}</h2>{resto && <details className="mt-2 text-[15px] text-slate-300"><summary className="w-max cursor-pointer text-slate-400 hover:text-slate-200">Richiesta completa</summary><p className="mt-2 max-w-[68ch] whitespace-pre-line leading-relaxed">{resto}</p></details>}</>;
}
