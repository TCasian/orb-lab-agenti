import { ExternalLink } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLab } from '../../lab/contesto';
import { leggi, manda, messaggio } from '../../lab/rete';
import { Bottone, campo, Interruttore, Sezione } from '../pannello';

type Modello = { nome: string; oggi: number; limite: number | null; fermoFino: number | null; perche?: string };
type Servizio = { id: string; nome: string; nota: string; dove?: string; serveChiave: boolean; haChiave: boolean; daEnv: boolean; acceso: boolean; rifiutata: boolean; oggi: number; limite: number | null; modelli: Modello[] };
type Quadro = { dentro: boolean; fuori: boolean; fornitori: Servizio[] };
const alle = (t: number) => `${new Date(t).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}${new Date(t).toDateString() === new Date().toDateString() ? '' : ' di domani'}`;

/** I servizi che danno modelli gratis: si collega una chiave, e Orb sceglie da solo a chi chiedere. */
export function Fornitori({ onCambia }: { onCambia: () => void }) {
  const [q, setQ] = useState<Quadro | null>(null), [errore, setErrore] = useState('');
  useEffect(() => {
    let viva = true; const giro = () => leggi<Quadro>('/api/modelli').then((d) => { if (viva) { setQ(d); setErrore(''); } }).catch((e) => { if (viva) setErrore(messaggio(e)); });
    void giro(); const t = window.setInterval(giro, 8000); return () => { viva = false; window.clearInterval(t); };
  }, []);
  const fai = async (via: string, dati: object) => { setQ(await manda<Quadro>(`/api/modelli/${via}`, dati)); onCambia(); };
  if (!q) return errore ? <p role="alert" className="text-sm text-red-300">{errore}</p> : null;
  const accesi = q.fornitori.filter((f) => f.acceso).length;
  return (
    <>
      {q.fuori && <Sezione titolo="Chi sceglie il modello"><Interruttore titolo="Lo fa Orb" nota={q.dentro ? 'Non serve più tenere acceso FreeLLMAPI. Spegnendolo torni a usare quello.' : 'Adesso passa tutto da FreeLLMAPI, che gira a parte. Accendendolo Orb fa da solo, con le chiavi che metti qui sotto.'} attivo={q.dentro} onCambia={(v) => void fai('dentro', { dentro: v }).catch((e) => setErrore(messaggio(e)))} /></Sezione>}
      <Sezione titolo="Servizi gratuiti" nota={`Più ne colleghi, meno ti fermi: se uno è al limite Orb passa a un altro. ${accesi === 1 ? 'Adesso ne usa uno.' : `Adesso ne usa ${accesi}.`} Una chiave per servizio: resta cifrata su questo PC.`}>
        {errore && <p role="alert" className="text-sm text-red-300">{errore}</p>}
        <ul className="divide-y divide-slate-800">{q.fornitori.map((f) => <Voce key={f.id} f={f} fai={fai} />)}</ul>
      </Sezione>
    </>
  );
}

function Voce({ f, fai }: { f: Servizio; fai: (via: string, dati: object) => Promise<void> }) {
  const { avvisa } = useLab(), [apre, setApre] = useState(false), [chiave, setChiave] = useState(''), [attesa, setAttesa] = useState(false), [errore, setErrore] = useState('');
  const prova = async (via: string, dati: object, detto?: string) => { setAttesa(true); setErrore(''); try { await fai(via, { id: f.id, ...dati }); setChiave(''); setApre(false); if (detto) avvisa(detto); } catch (e) { setErrore(messaggio(e)); } finally { setAttesa(false); } };
  const fermi = f.modelli.filter((m) => m.fermoFino), stato = f.rifiutata ? 'Chiave rifiutata' : !f.haChiave ? 'Da collegare' : !f.acceso ? 'Spento' : fermi.length === f.modelli.length ? `In pausa fino alle ${alle(Math.min(...fermi.map((m) => m.fermoFino!)))}` : 'Pronto', tinta = stato === 'Pronto' ? 'bg-emerald-400' : f.rifiutata ? 'bg-red-400' : stato.startsWith('In pausa') ? 'bg-amber-400' : 'bg-slate-600';
  return (
    <li className="py-4 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1 basis-60">
          <div className="flex flex-wrap items-center gap-x-2.5"><i aria-hidden className={`h-2 w-2 rounded-full ${tinta}`} /><b className="font-medium text-slate-100">{f.nome}</b><span className="text-sm text-slate-400">{stato}</span></div>
          <p className="mt-1 text-sm leading-snug text-slate-400">{f.nota}</p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          {f.serveChiave && !apre && (!f.haChiave || f.rifiutata) && <Bottone onClick={() => setApre(true)}>{f.rifiutata ? 'Cambia chiave' : 'Collega'}</Bottone>}
          {f.haChiave && !f.rifiutata && <Bottone disabled={attesa} onClick={() => void prova('accendi', { acceso: !f.acceso })}>{f.acceso ? 'Spegni' : 'Accendi'}</Bottone>}
          {f.serveChiave && f.haChiave && !f.daEnv && <Bottone tono="pericolo" disabled={attesa} onClick={() => { if (confirm(`Tolgo la chiave di ${f.nome} da questo PC?`)) void prova('togli', {}); }}>Togli</Bottone>}
        </div>
      </div>
      {apre && <form className="entra mt-3 space-y-2.5" onSubmit={(e) => { e.preventDefault(); void prova('chiave', { chiave }, `${f.nome} è collegato.`); }}>
        <a href={f.dove} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-sm text-sky-300 underline underline-offset-2">Prendi la chiave su {f.nome}<ExternalLink className="h-3.5 w-3.5" aria-hidden /></a>
        <div className="flex flex-wrap gap-2"><input autoFocus type="password" autoComplete="off" spellCheck={false} aria-label={`Chiave di ${f.nome}`} placeholder="Incollala qui" value={chiave} onChange={(e) => setChiave(e.target.value)} className={`${campo} min-w-[200px] flex-1`} /><Bottone type="submit" tono="primario" disabled={!chiave.trim() || attesa}>{attesa ? 'La provo' : 'Prova e salva'}</Bottone><Bottone onClick={() => { setApre(false); setChiave(''); setErrore(''); }}>Annulla</Bottone></div>
      </form>}
      {errore && <p role="alert" className="mt-2 text-sm text-red-300">{errore}</p>}
      {f.acceso && <details className="mt-2 text-sm text-slate-400"><summary className="w-fit cursor-pointer hover:text-slate-200">Oggi {f.oggi} {f.oggi === 1 ? 'richiesta' : 'richieste'}{f.limite ? ` su ${f.limite}` : ''}, {f.modelli.length} modelli</summary>
        <ul className="mt-2 space-y-1.5">{f.modelli.map((m) => <li key={m.nome} title={m.perche} className="flex flex-wrap justify-between gap-x-4"><span className="min-w-0 break-words text-slate-300">{m.nome}</span><span className="tabular-nums">{m.fermoFino ? `fermo fino alle ${alle(m.fermoFino)}` : `${m.oggi}${m.limite ? ` su ${m.limite}` : ''}`}</span></li>)}</ul></details>}
    </li>
  );
}
