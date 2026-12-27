import { FileText, MessageCircle, Pencil, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLab } from '../../lab/contesto';
import { manda, messaggio } from '../../lab/rete';
import type { VistaProgetto } from '../../lab/useProgetti';
import { coloreOspite } from '../../mondo/catalogo';
import { TINTE } from '../isola/stanze';
import { Bottone, campo, Icona, Pagina, Sezione } from '../pannello';
import { primaFrase } from '../../mondo/regole';

/** L'isola vista dall'alto, in piccolo: si riconosce il progetto dalla sua pianta. */
export function Pianta({ stanze, lato = 84 }: { stanze: VistaProgetto['stanze']; lato?: number }) {
  if (!stanze.length) return <span className="block rounded-2xl border border-dashed border-slate-700" style={{ width: lato, height: lato }} />;
  const xs = stanze.map((s) => s.x), zs = stanze.map((s) => s.z), x0 = Math.min(...xs), z0 = Math.min(...zs), w = Math.max(...xs) - x0 + 1, h = Math.max(...zs) - z0 + 1, c = Math.min(26, (lato - 14) / Math.max(w, h));
  return (
    <span aria-hidden className="relative block shrink-0 overflow-hidden rounded-2xl" style={{ width: lato, height: lato, background: '#4fb3d3' }}>
      <span className="absolute rounded-[40%] bg-[#ecd9a4]" style={{ inset: Math.max(3, (lato - Math.max(w, h) * c) / 2 - 9) }} />
      {stanze.map((s) => <i key={`${s.x},${s.z}`} className="absolute rounded-[4px]" style={{ left: (lato - w * c) / 2 + (s.x - x0) * c + 1, top: (lato - h * c) / 2 + (s.z - z0) * c + 1, width: c - 2, height: c - 2, background: s.luogo === 'stagno' ? '#58a9cc' : ['giardino', 'piazza', 'bosco', 'prato', 'rampa', 'serra', 'mostra'].includes(s.luogo) ? '#7cb963' : (TINTE[s.tema] ?? TINTE.classic).muro }} />)}
    </span>
  );
}

/** Le cartelle dei progetti: ognuna è un'isola a sé, con la sua gente, le sue chat, i suoi file. */
export function Progetti() {
  const { progetti: p } = useLab(), [nuovo, setNuovo] = useState(false), [errore, setErrore] = useState('');
  useEffect(() => { void p.aggiorna(); }, []);
  return (
    <Pagina titolo="Progetti" nota="Ogni progetto è un'isola a parte: agenti, chat, file, ricordi e obiettivo sono solo suoi. Lavora quello aperto; gli altri aspettano e riprendono quando li riapri." azione={<Bottone tono={nuovo ? 'normale' : 'primario'} onClick={() => setNuovo((n) => !n)}><span className="inline-flex items-center gap-2">{!nuovo && <Plus className="h-4 w-4" aria-hidden />}{nuovo ? 'Annulla' : 'Nuovo progetto'}</span></Bottone>}>
      {errore && <p role="alert" className="mb-3 text-sm text-red-300">{errore}</p>}
      {nuovo && <Modulo onFatto={async (dati) => { const { id } = await manda<{ id: string }>('/api/progetti/crea', dati); await p.aggiorna(); await p.apri(id); }} testo="Crea e apri" />}
      <ul className="space-y-3">{p.elenco.progetti.map((x) => <Cartella key={x.id} x={x} onErrore={setErrore} />)}</ul>
    </Pagina>
  );
}

function Cartella({ x, onErrore }: { x: VistaProgetto; onErrore: (t: string) => void }) {
  const { avvisa, progetti: p } = useLab(), aperto = x.id === p.elenco.attivo, [cambia, setCambia] = useState(false), [via, setVia] = useState(false), [lavora, setLavora] = useState(false), o = x.obiettivo;
  const prova = async (f: () => Promise<unknown>) => { onErrore(''); try { await f(); } catch (e) { onErrore(messaggio(e)); } };
  const elimina = async (forza = false): Promise<void> => {
    setLavora(true); onErrore('');
    try {
      const d = await manda<{ aperto: boolean; liberi: string[] }>('/api/progetti/elimina', { id: x.id, nome: x.nome, forza }); if (d.aperto) { window.location.reload(); return; }
      await p.aggiorna(); avvisa(`${x.nome} eliminato.${d.liberi.length ? ` ${d.liberi.join(' e ')} ora non ${d.liberi.length > 1 ? 'lavorano' : 'lavora'} in nessun progetto: ${d.liberi.length > 1 ? 'li' : 'lo'} rimetti da Modifica.` : ''}`);
    } catch (e) { const chi = /^OCCUPATI: (.+)/.exec(messaggio(e))?.[1]; setLavora(false); if (!chi) onErrore(messaggio(e)); else if (confirm(`${chi} sta lavorando proprio adesso in questo progetto. Lo elimino lo stesso?`)) return elimina(true); }
  };
  const cifre = [x.soloChat ? 'Solo chat' : `${x.stanze.length} ${x.stanze.length === 1 ? 'luogo' : 'luoghi'}`, x.agenti.length ? `${x.agenti.length} ${x.agenti.length === 1 ? 'agente' : 'agenti'}` : ''].filter(Boolean).join(', ');
  return (
    <li className={`entra rounded-2xl border bg-piano p-4 ${aperto ? 'border-slate-500' : 'border-slate-800'}`}>
      <div className="flex gap-4">
        {x.soloChat ? <span aria-hidden className="grid h-[84px] w-[84px] shrink-0 place-items-center rounded-2xl bg-slate-800" style={{ color: x.colore }}><MessageCircle className="h-8 w-8" /></span> : <Pianta stanze={x.stanze} />}
        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-2"><h2 className="min-w-0 flex-1 truncate text-lg font-semibold leading-tight text-slate-50"><i className="mr-2 inline-block h-2.5 w-2.5 rounded-full align-middle" style={{ background: x.colore }} />{x.nome}</h2>
            <Icona nome={`Modifica ${x.nome}`} onClick={() => setCambia((c) => !c)} className="!h-8 !w-8"><Pencil /></Icona>{x.id !== 'casa' && <Icona nome={`Elimina ${x.nome}`} onClick={() => setVia((v) => !v)} className="!h-8 !w-8"><Trash2 /></Icona>}</div>
          {x.descrizione && <p className="mt-0.5 line-clamp-2 text-[15px] leading-snug text-slate-400">{x.descrizione}</p>}
          {o && <div className="mt-2"><p className="truncate text-sm text-slate-300">{primaFrase(o.traguardo)}</p><div className="mt-1 flex items-center gap-2"><span className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800"><i className="block h-full rounded-full" style={{ width: `${o.tutti ? (o.fatti / o.tutti) * 100 : 0}%`, background: x.colore }} /></span><span className="text-xs tabular-nums text-slate-400">{o.fatti} su {o.tutti}</span></div></div>}
          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-400"><span>{cifre}</span><span className="inline-flex items-center gap-1.5"><MessageCircle className="h-3.5 w-3.5" aria-hidden />{x.chat} chat</span><span className="inline-flex items-center gap-1.5"><FileText className="h-3.5 w-3.5" aria-hidden />{x.file} file</span>
            <span className="ml-auto">{aperto ? <b className="font-medium text-slate-100">Aperto</b> : <Bottone disabled={Boolean(p.apre)} onClick={() => void prova(() => p.apri(x.id))}>{p.apre === x.id ? 'Apro' : 'Apri'}</Bottone>}</span></div>
        </div>
      </div>
      {via && <div role="alertdialog" aria-label={`Eliminare ${x.nome}?`} className="entra mt-3 space-y-3 rounded-xl border border-red-500/30 bg-red-500/5 p-4 text-[15px] text-slate-200"><p>{`Eliminare «${x.nome}» cancella per sempre la sua isola, ${x.agenti.length ? `${x.agenti.length === 1 ? "l'agente" : `i ${x.agenti.length} agenti`}, ` : ''}${x.chat} chat, ${x.file} file, i ricordi e l'obiettivo. Non si può annullare.`}{x.claude?.length ? ` ${x.claude.join(' e ')} ${x.claude.length > 1 ? 'restano' : 'resta'} fra i tuoi Claude.` : ''}{aperto ? ' Poi torni alla prima isola.' : ''}</p><div className="flex flex-wrap gap-2"><Bottone tono="pericolo" disabled={lavora} onClick={() => void elimina()}>{lavora ? 'Elimino' : 'Elimina per sempre'}</Bottone>{!aperto && <Bottone disabled={lavora} onClick={() => void prova(async () => { const d = await manda<{ dove: string }>('/api/progetti/archivia', { id: x.id }); await p.aggiorna(); avvisa(`Archiviato in ${d.dove}`); })}>Metti in archivio</Bottone>}<Bottone disabled={lavora} onClick={() => setVia(false)}>Annulla</Bottone></div></div>}
      {cambia && <div className="mt-4"><Modulo x={x} testo="Salva" onFatto={async (dati) => { await manda('/api/progetti/cambia', { id: x.id, ...dati }); await p.aggiorna(); setCambia(false); }} /></div>}
    </li>
  );
}

const COLORI = ['#14a396', '#5b7fe0', '#e0733d', '#c2559a', '#d1a12a', '#8a5fd0', '#4a9d5b', '#c0483f'];
function Modulo({ x, testo, onFatto }: { x?: VistaProgetto; testo: string; onFatto: (d: object) => Promise<void> }) {
  const { progetti: p } = useLab(), [nome, setNome] = useState(x?.nome ?? ''), [descrizione, setDescrizione] = useState(x?.descrizione ?? ''), [colore, setColore] = useState(x?.colore ?? COLORI[p.elenco.progetti.length % COLORI.length]), [claude, setClaude] = useState<string[] | null>(x ? x.claude : []), [tutti, setTutti] = useState<string[]>([]), [errore, setErrore] = useState(''), [attesa, setAttesa] = useState(false), [soloChat, setSoloChat] = useState(x?.soloChat === true);
  // Gli invitati si chiedono tutti, anche quelli che nel progetto aperto non lavorano.
  useEffect(() => { fetch('/api/ospiti', { headers: { 'X-Orb-Architetto': '1' } }).then((r) => r.json()).then((d) => setTutti(d.acceso ? d.ospiti.map((o: { nome: string }) => o.nome) : [])).catch(() => {}); }, []);
  const c = claude ?? tutti;
  return (
    <form className="entra mb-5" onSubmit={async (e) => { e.preventDefault(); setErrore(''); setAttesa(true); try { await onFatto({ nome, descrizione, colore, claude, soloChat }); } catch (er) { setErrore(messaggio(er)); } setAttesa(false); }}>
      <Sezione titolo={x ? 'Modifica' : 'Nuovo progetto'} nota={x ? undefined : 'Nessun agente: li aggiungi tu, e restano qui. Permessi, cervello e voce restano i tuoi di sempre.'}>
        <input autoFocus aria-label="Nome" placeholder="Nome, per esempio Negozio online" maxLength={48} value={nome} onChange={(e) => setNome(e.target.value)} className={campo} />
        <label className="block space-y-1.5 text-sm text-slate-400"><span>Di che cosa si tratta. Orb e il gruppo lo leggono</span><textarea rows={3} maxLength={1500} value={descrizione} onChange={(e) => setDescrizione(e.target.value)} className={campo} /></label>
        <div role="radiogroup" aria-label="Come ci lavori" className="grid gap-2 sm:grid-cols-2">{([[false, "Con l'isola", 'Vedi gli agenti muoversi e puoi costruire. Parte dalla stanza di Orb.'], [true, 'Solo chat', 'Chat, file e obiettivo. Niente 3D da caricare, e nessuno ne parla.']] as Array<[boolean, string, string]>).map(([v, n, d]) => <button key={n} type="button" role="radio" aria-checked={soloChat === v} onClick={() => setSoloChat(v)} className={`rounded-xl border p-3 text-left cursor-pointer transition-colors ${soloChat === v ? 'border-slate-300 bg-slate-800' : 'border-slate-700 hover:border-slate-500'}`}><b className="block text-[15px] font-medium text-slate-50">{n}</b><span className="mt-0.5 block text-sm leading-snug text-slate-400">{d}</span></button>)}</div>
        {x && soloChat !== (x.soloChat === true) && <p className="text-sm text-slate-400">{soloChat ? "L'isola resta com'è, solo nascosta: la ritrovi rimettendo «Con l'isola»." : "Torna l'isola di questo progetto, com'era."}</p>}
        <div role="radiogroup" aria-label="Colore" className="flex flex-wrap gap-2">{COLORI.map((k) => <button key={k} type="button" role="radio" aria-checked={colore === k} aria-label={k} onClick={() => setColore(k)} className={`h-8 w-8 rounded-full border-2 cursor-pointer transition active:scale-90 ${colore === k ? 'border-slate-100' : 'border-transparent'}`} style={{ background: k }} />)}</div>
        {tutti.length > 0 && <fieldset className="space-y-1.5"><legend className="text-sm text-slate-400">{x ? 'I suoi Claude' : 'Vuoi portarci un Claude che hai già? Di solito no: ogni progetto ha i suoi'}</legend><div className="flex flex-wrap gap-1.5">{tutti.map((n) => <button key={n} type="button" aria-pressed={c.includes(n)} onClick={() => setClaude(c.includes(n) ? c.filter((y) => y !== n) : [...c, n])} className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-sm cursor-pointer ${c.includes(n) ? 'border-slate-300 text-slate-50' : 'border-slate-700 text-slate-500'}`}><i className="h-2.5 w-2.5 rounded-full" style={{ background: coloreOspite(n), opacity: c.includes(n) ? 1 : 0.35 }} />{n}</button>)}</div></fieldset>}
        {errore && <p role="alert" className="text-sm text-red-300">{errore}</p>}
        <Bottone type="submit" tono="primario" disabled={!nome.trim() || attesa}>{attesa ? 'Un attimo' : testo}</Bottone>
      </Sezione>
    </form>
  );
}
