import { Check, ChevronRight, CircleSlash, Clock, Hammer, Play, Plus, SkipForward, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useLab } from '../../lab/contesto';
import { leggi, manda, messaggio } from '../../lab/rete';
import { coloreOspite } from '../../mondo/catalogo';
import { Bottone, campo, Icona, Interruttore, Pagina } from '../pannello';
import { Sfera } from '../Sfera';

type Passo = { titolo: string; cosa: string; chi: string; dopo: number[] };
type Giro = { id: string; t: string; progetto: string; nomeProgetto: string; valori: Record<string, string>; stato: 'al lavoro' | 'finito' | 'fermato' | 'saltato'; fine?: string; file: string[]; nota?: string; risposte: number; orario?: true };
type Orario = { acceso: boolean; giorni: number[]; ora: string; progetto: string; valori: Record<string, string>; perche?: string };
type Workflow = { id: string; nome: string; traguardo: string; passi: Passo[]; tetto: number; orario?: Orario; giri: Giro[]; variabili: string[] };
type Tutto = { workflow: Workflow[]; lavoratori: Array<{ nome: string; tipo: string; pronto: boolean }>; attivo: string; progetti: Array<{ id: string; nome: string }>; occupato: boolean; id?: string };
type Fai = (azione: string, x?: object) => Promise<Tutto | null>;

const GIORNI: Array<[number, string, string]> = [[1, 'L', 'lunedì'], [2, 'M', 'martedì'], [3, 'M', 'mercoledì'], [4, 'G', 'giovedì'], [5, 'V', 'venerdì'], [6, 'S', 'sabato'], [0, 'D', 'domenica']];
const STATO = { 'al lavoro': [Hammer, 'Sta girando', 'text-sky-300'], finito: [Check, 'Finito', 'text-emerald-400'], fermato: [CircleSlash, 'Fermato', 'text-slate-400'], saltato: [SkipForward, 'Saltato', 'text-amber-300'] } as const;
const quando = (t: string) => { const d = new Date(t), g = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 864e5), h = d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }); return g === 0 ? `oggi alle ${h}` : g === 1 ? `ieri alle ${h}` : `${d.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' })}, ${h}`; };
const aParole = (o: Orario) => { const g = GIORNI.filter(([n]) => o.giorni.includes(n)).map(([, , x]) => x); return `${g.length === 7 ? 'ogni giorno' : g.length === 5 && !o.giorni.includes(0) && !o.giorni.includes(6) ? 'dal lunedì al venerdì' : g.length === 1 ? `ogni ${g[0]}` : g.join(', ')} alle ${o.ora}`; };

/** I lavori che si ripetono: i passi sono già decisi, cambia solo ciò che sta fra parentesi quadre. */
export function WorkflowPannello() {
  const { avvisa } = useLab(), [d, setD] = useState<Tutto | null>(null), [nuovo, setNuovo] = useState(false), [errore, setErrore] = useState('');
  const guarda = useCallback(() => leggi<Tutto>('/api/workflow').then(setD).catch(() => {}), []);
  useEffect(() => { void guarda(); const t = window.setInterval(() => { if (document.visibilityState === 'visible') void guarda(); }, 4000); return () => window.clearInterval(t); }, [guarda]);
  const fai: Fai = async (azione, x = {}) => { setErrore(''); try { const r = await manda<Tutto>('/api/workflow', { azione, ...x }); setD(r); return r; } catch (e) { setErrore(messaggio(e)); avvisa(messaggio(e), 'male'); return null; } };
  if (!d) return <Pagina titolo="Workflow">{null}</Pagina>;
  const vuoto = !d.workflow.length;
  return (
    <Pagina titolo="Workflow" nota="Un lavoro che rifai spesso, con i passi già decisi. Valgono in tutti i progetti." azione={!vuoto && <Bottone tono={nuovo ? 'normale' : 'primario'} onClick={() => setNuovo((n) => !n)}><span className="inline-flex items-center gap-2">{!nuovo && <Plus className="h-4 w-4" aria-hidden />}{nuovo ? 'Annulla' : 'Nuovo workflow'}</span></Bottone>}>
      {errore && <p role="alert" className="mb-4 text-sm text-red-300">{errore}</p>}
      {(vuoto || nuovo) && <Nuovo vuoto={vuoto} fai={fai} fatto={() => setNuovo(false)} />}
      <ul className="space-y-3">{d.workflow.map((x) => <Scheda key={x.id} x={x} d={d} fai={fai} />)}</ul>
    </Pagina>
  );
}

function Nuovo({ vuoto, fai, fatto }: { vuoto: boolean; fai: Fai; fatto: () => void }) {
  const [nome, setNome] = useState(''), [testo, setTesto] = useState(''), [attesa, setAttesa] = useState(false);
  return (
    <form className="entra mb-6 space-y-3 rounded-2xl border border-slate-800 bg-piano p-4" onSubmit={async (e) => { e.preventDefault(); setAttesa(true); const r = await fai('crea', { nome, testo }); setAttesa(false); if (r) fatto(); }}>
      <h2 className="text-base font-semibold text-slate-50">Che cosa deve fare ogni volta?</h2>
      <input aria-label="Nome" placeholder="Nome, per esempio Rassegna del lunedì" maxLength={60} value={nome} onChange={(e) => setNome(e.target.value)} className={campo} />
      <textarea aria-label="Che cosa deve fare" rows={3} value={testo} onChange={(e) => setTesto(e.target.value)} placeholder="Cerca le novità della settimana su [tema] e fammi un riassunto di una pagina con le fonti" className={`${campo} leading-relaxed`} />
      <p className="text-sm leading-relaxed text-slate-400">Scrivi fra parentesi quadre ciò che cambia, come [tema]: te lo chiede a ogni avvio. Orb propone i passi, poi li correggi tu.{vuoto ? ' Oppure finisci un obiettivo e premi «Salva come workflow».' : ''}</p>
      <Bottone type="submit" tono="primario" disabled={!testo.trim() || attesa}>{attesa ? 'Orb sta scrivendo i passi' : 'Prepara i passi'}</Bottone>
    </form>
  );
}

function Scheda({ x, d, fai }: { x: Workflow; d: Tutto; fai: Fai }) {
  const { vai } = useLab(), [apre, setApre] = useState<'' | 'avvia' | 'passi' | 'orario' | 'storico' | 'via'>(''), [valori, setValori] = useState<Record<string, string>>(x.giri[0]?.valori ?? {}), [attesa, setAttesa] = useState(false);
  const ultimo = x.giri[0], gira = ultimo?.stato === 'al lavoro', scheda = (s: typeof apre) => setApre((a) => (a === s ? '' : s));
  const avvia = async () => { setAttesa(true); const r = await fai('avvia', { id: x.id, valori }); setAttesa(false); if (r) vai('obiettivo'); };
  const [I, stato, tinta] = STATO[ultimo?.stato ?? 'finito'];
  return (
    <li className="entra rounded-2xl border border-slate-800 bg-piano p-4">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-semibold leading-tight text-slate-50">{x.nome}</h2>
          <p className="mt-1 line-clamp-2 text-[15px] leading-snug text-slate-400"><ConVariabili t={x.traguardo} /></p>
        </div>
        {gira ? <Bottone onClick={() => vai('obiettivo')}>Guarda come va</Bottone> : <Bottone tono="primario" disabled={d.occupato || attesa} title={d.occupato ? 'Qui c\'è già un obiettivo aperto' : undefined} onClick={() => (x.variabili.length ? scheda('avvia') : void avvia())}><span className="inline-flex items-center gap-2"><Play className="h-4 w-4" aria-hidden />Avvia</span></Bottone>}
      </div>
      {d.occupato && !gira && <p className="mt-2 text-sm text-slate-500">In questo progetto c'è già un obiettivo aperto: finiscilo o chiudilo, poi lo avvii.</p>}
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-slate-400">
        <Voce attiva={apre === 'passi'} onClick={() => scheda('passi')}>{x.passi.length} {x.passi.length === 1 ? 'passo' : 'passi'}</Voce>
        <Voce attiva={apre === 'orario'} onClick={() => scheda('orario')}><Clock className={`h-3.5 w-3.5 ${x.orario?.acceso ? 'text-emerald-400' : ''}`} aria-hidden />{x.orario?.acceso ? aParole(x.orario) : 'Solo a mano'}</Voce>
        {ultimo ? <Voce attiva={apre === 'storico'} onClick={() => scheda('storico')}><I className={`h-3.5 w-3.5 ${tinta} ${gira ? 'animate-pulse' : ''}`} aria-hidden />{stato} {quando(ultimo.fine ?? ultimo.t)}</Voce> : <span className="px-1">Mai avviato</span>}
        <span className="ml-auto"><Icona nome={`Elimina ${x.nome}`} onClick={() => scheda('via')} className="!h-8 !w-8"><Trash2 /></Icona></span>
      </div>
      {x.orario?.acceso && x.orario.perche && <p className="mt-2 text-sm text-amber-300">Oggi non è ancora partito: {x.orario.perche}.</p>}
      {apre === 'avvia' && <form className="entra mt-4 space-y-3 border-t border-slate-800 pt-4" onSubmit={(e) => { e.preventDefault(); void avvia(); }}><Valori nomi={x.variabili} valori={valori} onCambia={setValori} fuoco /><Bottone type="submit" tono="primario" disabled={attesa || x.variabili.some((v) => !valori[v.toLowerCase()]?.trim())}>{attesa ? 'Parte' : 'Avvia adesso'}</Bottone></form>}
      {apre === 'passi' && <Passi key={JSON.stringify(x.passi)} x={x} d={d} fai={fai} />}
      {apre === 'orario' && <Quando x={x} d={d} fai={fai} />}
      {apre === 'storico' && <Storico x={x} d={d} />}
      {apre === 'via' && <div role="alertdialog" aria-label={`Eliminare ${x.nome}?`} className="entra mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/5 p-3 text-[15px] text-slate-200"><span className="min-w-[24ch] flex-1">Eliminare «{x.nome}» con il suo storico? I file già prodotti restano.</span><Bottone tono="pericolo" onClick={() => void fai('elimina', { id: x.id })}>Elimina</Bottone><Bottone onClick={() => setApre('')}>Annulla</Bottone></div>}
    </li>
  );
}
const Voce = ({ attiva, onClick, children }: { attiva: boolean; onClick: () => void; children: React.ReactNode }) => <button type="button" aria-expanded={attiva} onClick={onClick} className={`-mx-1 inline-flex items-center gap-1.5 rounded-lg px-1 py-0.5 hover:text-slate-100 cursor-pointer ${attiva ? 'text-slate-100' : ''}`}>{children}<ChevronRight className={`h-3.5 w-3.5 text-slate-500 transition-transform ${attiva ? 'rotate-90' : ''}`} aria-hidden /></button>;
const ConVariabili = ({ t }: { t: string }) => <>{t.split(/(\[[^[\]\n]{2,40}\](?!\())/g).map((p, i) => (i % 2 ? <b key={i} className="font-medium text-sky-300">{p.slice(1, -1)}</b> : p))}</>;

function Valori({ nomi, valori, onCambia, fuoco }: { nomi: string[]; valori: Record<string, string>; onCambia: (v: Record<string, string>) => void; fuoco?: boolean }) {
  return <>{nomi.map((n, i) => <label key={n} className="block space-y-1.5 text-sm text-slate-300"><span className="first-letter:uppercase">{n}</span><input autoFocus={fuoco && i === 0} maxLength={300} value={valori[n.toLowerCase()] ?? ''} onChange={(e) => onCambia({ ...valori, [n.toLowerCase()]: e.target.value })} className={campo} /></label>)}</>;
}

function Passi({ x, d, fai }: { x: Workflow; d: Tutto; fai: Fai }) {
  const { swarmAgents } = useLab(), [nome, setNome] = useState(x.nome), [traguardo, setTraguardo] = useState(x.traguardo), [passi, setPassi] = useState(x.passi), [tetto, setTetto] = useState(String(x.tetto));
  const cambiato = nome !== x.nome || traguardo !== x.traguardo || tetto !== String(x.tetto) || JSON.stringify(passi) !== JSON.stringify(x.passi), metti = (i: number, y: Partial<Passo>) => setPassi((l) => l.map((p, k) => (k === i ? { ...p, ...y } : p)));
  // Togliendone uno, chi lo aspettava non aspetta più nessuno e i numeri dopo scalano.
  const togli = (i: number) => setPassi((l) => l.filter((_, k) => k !== i).map((p) => ({ ...p, dopo: p.dopo.filter((n) => n !== i + 1).map((n) => (n > i + 1 ? n - 1 : n)) })));
  const nomi = [...new Set([...d.lavoratori.map((l) => l.nome), ...x.passi.map((p) => p.chi)])].filter(Boolean), colore = (n: string) => swarmAgents.find((a) => a.name === n)?.color ?? (n ? coloreOspite(n) : '#94a3b8');
  return (
    <form className="entra mt-4 space-y-4 border-t border-slate-800 pt-4" onSubmit={(e) => { e.preventDefault(); void fai('modifica', { id: x.id, nome, traguardo, passi, tetto: Number(tetto) }); }}>
      <label className="block space-y-1.5 text-sm text-slate-400"><span>Nome</span><input value={nome} maxLength={60} onChange={(e) => setNome(e.target.value)} className={campo} /></label>
      <label className="block space-y-1.5 text-sm text-slate-400"><span>Che cosa deve fare. Fra parentesi quadre ciò che cambia, come [tema]</span><textarea rows={2} value={traguardo} onChange={(e) => setTraguardo(e.target.value)} className={campo} /></label>
      <ol className="space-y-2.5">{passi.map((p, i) => (
        <li key={i} className="flex items-start gap-3 rounded-xl border border-slate-800 p-3">
          <span className="mt-2 w-4 shrink-0 text-right text-sm tabular-nums text-slate-500">{i + 1}</span>
          <div className="min-w-0 flex-1 space-y-2">
            <input aria-label={`Titolo del passo ${i + 1}`} value={p.titolo} onChange={(e) => metti(i, { titolo: e.target.value })} className={`${campo} !py-1.5 font-medium`} />
            <textarea aria-label={`Che cosa deve esserci alla fine del passo ${i + 1}`} rows={2} placeholder="Che cosa deve esistere alla fine" value={p.cosa} onChange={(e) => metti(i, { cosa: e.target.value })} className={`${campo} !py-2 !text-sm`} />
            <div className="flex flex-wrap items-center gap-2 text-sm text-slate-400"><Sfera misura={16} colore={colore(p.chi)} /><select aria-label={`Chi fa il passo ${i + 1}`} value={p.chi} onChange={(e) => metti(i, { chi: e.target.value })} className={`${campo} !w-auto !py-1`}><option value="">Chi è libero</option>{nomi.map((n) => <option key={n} value={n}>{n}{d.lavoratori.some((l) => l.nome === n) ? '' : ' (non è qui)'}</option>)}</select>
              {i > 0 && <span className="inline-flex flex-wrap items-center gap-1.5">dopo{passi.slice(0, i).map((_, k) => <button key={k} type="button" aria-pressed={p.dopo.includes(k + 1)} aria-label={`Dopo il passo ${k + 1}`} onClick={() => metti(i, { dopo: p.dopo.includes(k + 1) ? p.dopo.filter((n) => n !== k + 1) : [...p.dopo, k + 1].sort((a, b) => a - b) })} className={`h-7 min-w-7 rounded-lg border px-2 tabular-nums cursor-pointer ${p.dopo.includes(k + 1) ? 'border-slate-100 bg-slate-100 text-slate-950' : 'border-slate-700 hover:border-slate-500'}`}>{k + 1}</button>)}</span>}</div>
          </div>
          {passi.length > 1 && <Icona nome={`Togli il passo ${i + 1}`} onClick={() => togli(i)} className="!h-8 !w-8"><Trash2 /></Icona>}
        </li>))}</ol>
      {passi.length < 10 && <Bottone onClick={() => setPassi((l) => [...l, { titolo: 'Passo nuovo', cosa: '', chi: '', dopo: l.length ? [l.length] : [] }])}><span className="inline-flex items-center gap-2"><Plus className="h-4 w-4" aria-hidden />Aggiungi un passo</span></Bottone>}
      <label className="block space-y-1.5 text-sm text-slate-400"><span>Risposte dei Claude per ogni giro, al massimo. Arrivato lì si ferma e te lo chiede</span><input type="number" min={1} max={200} value={tetto} onChange={(e) => setTetto(e.target.value)} className={`${campo} !w-28`} /></label>
      <Bottone type="submit" tono="primario" disabled={!cambiato || !nome.trim() || !traguardo.trim()}>{cambiato ? 'Salva' : 'Salvato'}</Bottone>
    </form>
  );
}

function Quando({ x, d, fai }: { x: Workflow; d: Tutto; fai: Fai }) {
  const o = x.orario, [giorni, setGiorni] = useState(o?.giorni ?? [1]), [ora, setOra] = useState(o?.ora ?? '09:00'), [progetto, setProgetto] = useState(o?.progetto ?? d.attivo), [valori, setValori] = useState<Record<string, string>>(o?.valori ?? {}), acceso = o?.acceso ?? false;
  const manda = (si: boolean) => void fai('orario', { id: x.id, acceso: si, giorni, ora, progetto, valori }), cambiato = acceso && (ora !== o!.ora || progetto !== o!.progetto || giorni.slice().sort().join() !== o!.giorni.slice().sort().join() || JSON.stringify(valori) !== JSON.stringify(o!.valori));
  return (
    <div className="entra mt-4 space-y-4 border-t border-slate-800 pt-4">
      <div className="flex flex-wrap items-center gap-3"><div className="flex gap-1.5">{GIORNI.map(([n, l, nome]) => <button key={n} type="button" aria-pressed={giorni.includes(n)} aria-label={nome} title={nome} onClick={() => setGiorni((g) => (g.includes(n) ? g.filter((y) => y !== n) : [...g, n]))} className={`h-9 w-9 rounded-full border text-sm cursor-pointer ${giorni.includes(n) ? 'border-slate-100 bg-slate-100 font-medium text-slate-950' : 'border-slate-700 text-slate-400 hover:border-slate-500'}`}>{l}</button>)}</div><label className="flex items-center gap-2 text-sm text-slate-400">alle<input type="time" value={ora} onChange={(e) => setOra(e.target.value)} className={`${campo} !w-auto !py-1.5`} /></label></div>
      <label className="flex flex-wrap items-center gap-2 text-sm text-slate-400">nel progetto<select value={progetto} onChange={(e) => setProgetto(e.target.value)} className={`${campo} !w-auto !py-1.5`}>{d.progetti.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></label>
      <Valori nomi={x.variabili} valori={valori} onCambia={setValori} />
      <Interruttore titolo="Parte da solo" nota={`Parte se Orb è acceso, quel progetto è aperto e non c'è un altro obiettivo in corso. Ci prova per tre ore, poi salta il giro. Ogni volta può usare fino a ${x.tetto} risposte dei Claude.`} attivo={acceso} onCambia={manda} />
      {cambiato && <Bottone tono="primario" onClick={() => manda(true)}>Salva l'orario</Bottone>}
    </div>
  );
}

function Storico({ x, d }: { x: Workflow; d: Tutto }) {
  const { setViewer } = useLab();
  return (
    <ol className="entra mt-4 divide-y divide-slate-800 border-t border-slate-800">{x.giri.map((g) => { const [I, nome, tinta] = STATO[g.stato], v = Object.values(g.valori).join(', '); return (
      <li key={g.id} className="space-y-1.5 py-3 text-sm text-slate-400">
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1"><span className={`inline-flex items-center gap-1.5 ${tinta}`}><I className="h-4 w-4" aria-hidden />{nome}</span><span className="text-slate-300">{quando(g.t)}</span>{v && <span>{v}</span>}<span>{g.nomeProgetto}</span>{g.risposte > 0 && <span>{g.risposte} {g.risposte === 1 ? 'risposta' : 'risposte'}</span>}{g.orario && <span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5" aria-hidden />da solo</span>}</p>
        {g.nota && <p>{g.nota}</p>}
        {g.file.length > 0 && <div className="flex flex-wrap gap-1.5">{g.file.map((f) => <button key={f} type="button" disabled={g.progetto !== d.attivo} title={g.progetto !== d.attivo ? `Apri il progetto ${g.nomeProgetto} per leggerlo` : f} onClick={() => setViewer(f)} className="rounded-full border border-slate-700 px-3 py-1 text-slate-300 hover:border-slate-600 hover:text-slate-100 cursor-pointer disabled:cursor-default disabled:opacity-60">{f.split('/').at(-1)}</button>)}</div>}
      </li>); })}</ol>
  );
}
