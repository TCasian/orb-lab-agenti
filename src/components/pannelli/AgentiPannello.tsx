import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { useLab } from '../../lab/contesto';
import { manda, messaggio } from '../../lab/rete';
import { coloreOspite, type Invitato } from '../../mondo/catalogo';
import type { SwarmAgent } from '../../types';
import { Bottone, campo, Interruttore, Pagina, Scelta, Sezione, Sottoschede } from '../pannello';
import { ChiedeCasa, Consumo, GestioneClaude, useInviti, useSposta, type ClaudeInvitato, type Inviti } from './Claude';
import { GuidaClaude } from './GuidaClaude';
import { AutonomiaDi, TuttiAutonomi, useAutonomie, type Autonomie } from './VitaPropria';
import { Sfera } from '../Sfera';

/** Gli agenti: aiutanti con un carattere loro, a cui si affida un lavoro. */
export function AgentiPannello() {
  const { isola, progetti, setSpawnForm, setSwarmAgents, spawnForm, swarmAgents, swarmBrains } = useLab(), inviti = useInviti(), autonomie = useAutonomie(), st = inviti.stato, claude = st?.acceso ? st.ospiti.filter((o) => o.qui) : [], altrove = st?.acceso ? st.ospiti.filter((o) => !o.qui) : [], sposta = useSposta(inviti), dove = (n: string) => progetti.elenco.progetti.filter((p) => p.claude?.includes(n)).map((p) => p.nome).join(', ');
  const [errore, setErrore] = useState(''), [scheda, setScheda] = useState<'tutti' | 'guida'>('tutti'), [tipo, setTipo] = useState<'orb' | 'claude'>('orb'), [nuovo, setNuovo] = useState(''), [nome, setNome] = useState('');
  const creaClaude = async () => {
    // Il primo invitato esiste già, col suo nome di partenza: se non è mai entrato si usa quello.
    const vergine = st && !st.acceso && st.ospiti.length === 1 && !st.ospiti[0].visto ? st.ospiti[0].nome : ''; let r = st;
    if (!st?.acceso) { r = await inviti.regola({ acceso: true }); if (!r) return; }
    const prima = new Set(r!.ospiti.map((o) => o.nome)), n = nome.trim(), d = vergine ? (n && n !== vergine ? await inviti.regola({ chi: vergine, nome: n }) : r) : await inviti.regola({ aggiungi: true, ...(n ? { nome: n } : {}) }); if (!d) return;
    setNuovo(d.ospiti.find((o) => !prima.has(o.nome))?.nome ?? vergine); setNome(''); setSpawnForm((f) => ({ ...f, open: false }));
  };
  const crea = async () => {
    setErrore('');
    try {
      const { name, role, brain, personality } = spawnForm;
      const d = await manda('/api/swarm', { action: 'spawn', name: name.trim(), role: role.trim() || 'assistente', brain, personality: personality.trim() || `Sono ${name.trim()}, un agente.`, roomId: 'isola' });
      if (d.agent) { setSwarmAgents((p) => [...p, d.agent]); setSpawnForm({ name: '', role: '', brain: 'cloud', personality: '', open: false }); }
    } catch (e) { setErrore(messaggio(e)); }
  };
  return (
    <Pagina titolo="Agenti" nota="Aiutanti con un carattere loro. Affidi un compito e lo portano avanti da soli." azione={scheda === 'tutti' && <Bottone tono={spawnForm.open ? 'normale' : 'primario'} onClick={() => setSpawnForm((f) => ({ ...f, open: !f.open }))}>{spawnForm.open ? 'Annulla' : <span className="flex items-center gap-1.5"><Plus className="h-4 w-4" aria-hidden />Nuovo agente</span>}</Bottone>}>
      <Sottoschede etichetta="Agenti" valore={scheda} onScegli={setScheda} voci={[['tutti', 'Tutti'], ['guida', 'Guida ai Claude']]} />
      {scheda === 'guida' ? <GuidaClaude /> : <>
      {spawnForm.open && <div className="mb-3"><Scelta etichetta="Che agente" colonne={2} valore={tipo} onScegli={setTipo} opzioni={[{ id: 'orb', nome: 'Agente di Orb', nota: 'Usa i modelli gratuiti di Orb. Cerca sul web ed esegue codice.' }, { id: 'claude', nome: 'Claude', nota: 'Usa un tuo account Claude. Ragiona meglio, e può fare tutto anche lui.' }]} /></div>}
      {spawnForm.open && tipo === 'claude' && (
        <form className="entra mb-5" onSubmit={(e) => { e.preventDefault(); void creaClaude(); }}>
          <Sezione titolo="Nuovo Claude" nota="Dopo ti guido passo passo: file da scaricare, artifact, app da accendere. Sono pochi minuti, una volta sola per account.">
            <input autoFocus aria-label="Nome del Claude" placeholder="Nome, se vuoto lo sceglie Orb" maxLength={24} value={nome} onChange={(e) => setNome(e.target.value)} className={campo} />
            <Bottone type="submit" tono="primario" disabled={!st}>Aggiungi e collega</Bottone>
            {altrove.length > 0 && <div className="space-y-2 border-t border-slate-800 pt-4"><p className="text-sm text-slate-400">Oppure usa qui un Claude che hai già collegato. Il ponte è lo stesso; stanza, file e ricordi di questo progetto partono da zero.</p>{altrove.map((o) => <div key={o.nome} className="flex items-center gap-2.5 text-[15px]"><i className="h-3 w-3 shrink-0 rounded-full" style={{ background: coloreOspite(o.nome) }} /><span className="text-slate-100">{o.nome}</span><span className="min-w-0 flex-1 truncate text-sm text-slate-500">{dove(o.nome) ? `in ${dove(o.nome)}` : 'in nessun progetto'}</span><Bottone onClick={() => void sposta(o.nome, true).then((ok) => { if (ok) setSpawnForm((f) => ({ ...f, open: false })); })}>Usa anche qui</Bottone></div>)}</div>}
          </Sezione>
        </form>
      )}
      {spawnForm.open && tipo === 'orb' && (
        <form className="entra mb-5" onSubmit={(e) => { e.preventDefault(); void crea(); }}>
          <Sezione titolo="Nuovo agente">
            <div className="grid gap-3 sm:grid-cols-2">
              <input autoFocus aria-label="Nome" placeholder="Nome" value={spawnForm.name} onChange={(e) => setSpawnForm((f) => ({ ...f, name: e.target.value }))} className={campo} />
              <input aria-label="Ruolo" placeholder="Ruolo, es. ricercatore" value={spawnForm.role} onChange={(e) => setSpawnForm((f) => ({ ...f, role: e.target.value }))} className={campo} />
            </div>
            <textarea aria-label="Carattere" placeholder="Che carattere ha? Per esempio: pignolo, non lascia passare niente" value={spawnForm.personality} onChange={(e) => setSpawnForm((f) => ({ ...f, personality: e.target.value }))} rows={2} className={`${campo} resize-none`} />
            <label className="block space-y-1.5"><span className="text-sm text-slate-400">Con cosa pensa</span><select value={spawnForm.brain} onChange={(e) => setSpawnForm((f) => ({ ...f, brain: e.target.value }))} className={campo}>{(swarmBrains.length ? swarmBrains : [{ value: 'cloud', label: 'Automatico' }]).map((b) => <option key={b.value} value={b.value}>{b.label}</option>)}</select></label>
            {errore && <p role="alert" className="text-sm text-red-300">{errore}</p>}
            <Bottone type="submit" tono="primario" disabled={!spawnForm.name.trim()}>Crea agente</Bottone>
          </Sezione>
        </form>
      )}
      {claude.length > 0 && <ChiCoordina claude={claude} />}
      {(claude.length > 0 || swarmAgents.length > 0) && <TuttiAutonomi a={autonomie} />}
      {claude.length > 0 && <div className="mb-3 space-y-3">{claude.map((o) => <SchedaClaude key={o.nome} o={o} vista={(isola.invitati ?? []).find((x) => x.nome === o.nome)} inviti={inviti} autonomie={autonomie} apri={o.nome === nuovo} />)}</div>}
      {swarmAgents.length === 0 && claude.length === 0 && !spawnForm.open && <div className="rounded-3xl border border-dashed border-slate-700 px-6 py-14 text-center"><p className="font-voce text-2xl text-slate-200">Nessun agente, per ora.</p><p className="mx-auto mt-2 max-w-[44ch] text-slate-400">Creane uno tu, oppure di' a Orb: «crea un agente che controlli il mio codice». Qui vedi solo quelli di questo progetto.</p></div>}
      <div className="space-y-3">{swarmAgents.map((a) => <Scheda key={a.id} a={a} autonomie={autonomie} />)}</div>
      {st && (st.acceso || st.ospiti.some((o) => o.visto)) && <div className="mt-6 border-t border-slate-800 pt-4"><Interruttore titolo="Inviti aperti" nota="Vale per tutti i Claude. Se lo spegni nessuno di loro entra, e quando riapri li ritrovi com'erano." attivo={st.acceso} onCambia={(acceso) => void inviti.regola({ acceso })} />{st.acceso && <Interruttore titolo="Nascondi le app dei ponti" nota="Spariscono dallo schermo e dalla barra di Windows, ma restano accese e continuano a rispondere. Spegnilo per rivederle, per esempio se un ponte va riacceso a mano." attivo={Boolean(st.nascondi)} onCambia={(nascondi) => void inviti.regola({ nascondi })} />}</div>}
      </>}
    </Pagina>
  );
}

/** Chi capisce le richieste, divide il lavoro e lo controlla, in questo progetto. */
function ChiCoordina({ claude }: { claude: ClaudeInvitato[] }) {
  const { avvisa, isola, progetti } = useLab(), scelto = progetti.aperto?.capo && claude.some((c) => c.nome === progetti.aperto!.capo) ? progetti.aperto.capo : 'Orb', dorme = scelto !== 'Orb' && !claude.find((c) => c.nome === scelto)?.ponte;
  const scegli = (nome: string) => manda('/api/progetti/cambia', { id: progetti.elenco.attivo, capo: nome === 'Orb' ? null : nome }).then((d) => { progetti.setElenco(d); avvisa(`Adesso il gruppo lo coordina ${nome}.`); }).catch((e) => avvisa(messaggio(e), 'male')); void isola;
  return (
    <section aria-label="Chi coordina" className="mb-5 rounded-2xl border border-slate-800 bg-piano p-5">
      <h2 className="text-lg font-semibold text-slate-50">Chi coordina</h2>
      <p className="mb-3 mt-1 text-[15px] leading-relaxed text-slate-400">Quando scrivi a tutti capisce che cosa vuoi, divide il lavoro e lo controlla. Vale per questo progetto.</p>
      <div role="radiogroup" aria-label="Chi coordina" className="flex flex-wrap gap-2">{['Orb', ...claude.map((c) => c.nome)].map((n) => <button key={n} type="button" role="radio" aria-checked={scelto === n} onClick={() => { if (n !== scelto) void scegli(n); }} className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-[15px] font-medium cursor-pointer transition-colors ${scelto === n ? 'border-slate-100 bg-slate-100 text-slate-950' : 'border-slate-700 text-slate-200 hover:border-slate-500'}`}><i className="h-2.5 w-2.5 rounded-full" style={{ background: n === 'Orb' ? '#5aa9ff' : coloreOspite(n) }} />{n}</button>)}</div>
      <p className="mt-3 text-sm text-slate-500">{scelto === 'Orb' ? 'Orb usa i modelli gratuiti: non spende messaggi, ma ogni tanto capisce male.' : dorme ? `Il ponte di ${scelto} è spento: finché non lo riaccendi coordina Orb.` : `${scelto} capisce meglio, ma ogni piano e ogni controllo usa una risposta del suo account. I compiti li fanno gli altri; se tarda, risponde Orb al suo posto.`}</p>
    </section>
  );
}
const COME = { 'al lavoro': 'al lavoro', finita: 'missione finita', bloccata: 'bloccato', 'in pausa': 'in pausa' } as const;
/** Un Claude invitato: riceve missioni come gli altri, ma ogni passo usa i messaggi del suo account. */
function SchedaClaude({ o, vista, inviti, autonomie, apri }: { o: ClaudeInvitato; vista?: Invitato; inviti: Inviti; autonomie: Autonomie; apri: boolean }) {
  const { avvisa, diskMeta, loadDisk, setViewer } = useLab(), [gestisci, setGestisci] = useState(apri), vecchio = vista?.indietro, [testo, setTesto] = useState(''), [passi, setPassi] = useState(8), [errore, setErrore] = useState(''), m = vista?.missione, lavora = m?.stato === 'al lavoro';
  useEffect(() => { if (apri) setGestisci(true); }, [apri]);
  // I file che scrive devono potersi aprire subito, senza ricaricare la pagina.
  const scritti = m?.file.join() ?? ''; useEffect(() => { if (scritti) void loadDisk().catch(() => {}); }, [scritti]);
  const fai = async (corpo: Record<string, unknown>) => { setErrore(''); try { const d = await manda<{ risultato: string }>('/api/ospiti/missione', { a: o.nome, passi, ...corpo }); avvisa(d.risultato); return true; } catch (e) { setErrore(messaggio(e)); return false; } };
  return (
    <article ref={(e) => { if (e && apri && !e.dataset.visto) { e.dataset.visto = '1'; e.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } }} className="entra rounded-2xl border border-slate-800 bg-piano p-5">
      <div className="flex items-start gap-4">
        <span className="mt-1"><Sfera misura={36} colore={coloreOspite(o.nome)} attiva={lavora && o.ponte} /></span>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-semibold leading-tight text-slate-50">{o.nome}</h2>
          <p className="text-[15px] text-slate-400">Claude invitato<span className="text-slate-500">, {m ? `${lavora && !o.ponte ? o.dorme ?? 'ponte spento' : COME[m.stato]}, ${m.passo} passi su ${m.max}` : o.ponte ? 'libero' : o.visto ? o.dorme ?? 'ponte spento' : 'da collegare'}{o.inAttesa ? `, ${o.inAttesa} da leggere` : ''}</span></p>
          {lavora && <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-slate-800" role="progressbar" aria-label="Passi fatti" aria-valuemin={0} aria-valuemax={m.max} aria-valuenow={m.passo}><i className="block h-full rounded-full transition-[width] duration-500" style={{ width: `${(m.passo / m.max) * 100}%`, background: coloreOspite(o.nome) }} /></div>}
          {m && <p className="mt-3 line-clamp-3 text-[15px] leading-relaxed text-slate-300">{m.testo}</p>}
          {m?.perche && <p className="mt-2 text-sm text-slate-400">{m.perche}</p>}
          {m?.ultimo && <p className="voce mt-3 line-clamp-5 whitespace-pre-line border-l-2 pl-3 !text-base text-slate-200" style={{ borderColor: coloreOspite(o.nome) }}>{m.ultimo}</p>}
          {Boolean(m?.file.length) && <div className="mt-3 flex flex-wrap gap-1.5">{m!.file.map((f) => <button key={f} type="button" disabled={!diskMeta.some((x) => x.path === f)} onClick={() => setViewer(f)} className="rounded-full border border-slate-700 px-3 py-1 text-sm text-slate-300 hover:border-slate-600 hover:text-slate-100 cursor-pointer disabled:cursor-default disabled:opacity-60">{f.split('/').at(-1)}</button>)}</div>}
          {vecchio && !gestisci && <p className="mt-3 text-sm text-amber-300">{vista?.vecchio ? "Ha un ponte vecchio: può solo stare sull'isola, senza file, codice e web." : 'Aggiorna il suo ponte per l\'ultima volta: da lì in poi segue Orb da solo.'} <button type="button" onClick={() => setGestisci(true)} className="underline underline-offset-2 cursor-pointer">Aggiornalo</button>.</p>}
          {!o.ponte && o.qui && !gestisci && <p className="mt-3 text-sm text-slate-400">{lavora ? 'La missione aspetta: riparte da sola quando riaccendi il suo ponte.' : 'Per dargli una missione accendi il suo ponte.'}</p>}
        </div>
        <div className="flex shrink-0 gap-1"><Bottone aria-expanded={gestisci} onClick={() => setGestisci((g) => !g)}>{gestisci ? 'Chiudi' : 'Gestisci'}</Bottone>{lavora ? <Bottone onClick={() => void fai({ azione: 'ferma' })}>Ferma</Bottone> : m && m.stato !== 'finita' && <Bottone disabled={!o.ponte} onClick={() => void fai({ azione: 'riprendi' })}>Continua</Bottone>}</div>
      </div>
      {!lavora && o.ponte && o.qui && !gestisci && <form className="mt-4 space-y-2" onSubmit={(e) => { e.preventDefault(); if (testo.trim()) void fai({ testo }).then((ok) => { if (ok) setTesto(''); }); }}>
        <textarea aria-label={`Missione per ${o.nome}`} value={testo} rows={2} onChange={(e) => setTesto(e.target.value)} placeholder="Dagli una missione: cosa deve ottenere, non come" className={campo} />
        <div className="flex flex-wrap items-center justify-between gap-2"><label className="flex items-center gap-2 text-sm text-slate-400">Passi al massimo<input type="number" min={1} max={30} value={passi} onChange={(e) => setPassi(Math.max(1, Math.min(30, Number(e.target.value) || 1)))} className={`${campo} !w-20 !py-1.5`} /></label><Bottone type="submit" tono="primario" disabled={!o.ponte || !testo.trim()}>Affida</Bottone></div>
        <p className="text-[13px] text-slate-500">Ogni passo è una risposta di Claude: usa i messaggi del suo account.</p>
      </form>}
      {errore && <p role="alert" className="mt-2 text-sm text-red-300">{errore}</p>}
      {o.qui && <AutonomiaDi nome={o.nome} a={autonomie} claude puoAdesso={o.ponte} />}
      <Consumo o={o} />
      {o.chiedeCasa && o.qui && <ChiedeCasa o={o} inviti={inviti} />}
      {gestisci && <GestioneClaude o={o} vecchio={vecchio} inviti={inviti} />}
    </article>
  );
}

function Scheda({ a, autonomie }: { a: SwarmAgent; autonomie: Autonomie }) {
  const { caps, diskMeta, setNews, setSwarmAgents, setViewer, swarmMessages } = useLab();
  const [testo, setTesto] = useState('');
  const [errore, setErrore] = useState('');
  const fai = async (corpo: Record<string, unknown>) => { setErrore(''); try { return await manda('/api/swarm', { agentId: a.id, ...corpo }); } catch (e) { setErrore(messaggio(e)); return null; } };
  const cartella = `agenti/${a.name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}/`;
  const file = diskMeta.filter((f) => !f.dir && f.path.startsWith(cartella)).sort((x, y) => y.mtime - x.mtime).slice(0, 4);
  const ultimo = swarmMessages.filter((m) => m.from === a.id).at(-1);
  return (
    <article className="entra rounded-2xl border border-slate-800 bg-piano p-5">
      <div className="flex items-start gap-4">
        <span className="mt-1"><Sfera misura={36} colore={a.color} attiva={a.working} /></span>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-semibold leading-tight text-slate-50">{a.name}</h2>
          <p className="text-[15px] text-slate-400">{a.role}<span className="text-slate-500">, {a.working ? 'al lavoro' : a.stato || 'libero'}</span></p>
          {a.mission && <p className="mt-3 line-clamp-2 text-[15px] leading-relaxed text-slate-300">{a.mission}</p>}
          {ultimo && <p className="voce mt-3 line-clamp-4 border-l-2 pl-3 !text-base text-slate-200" style={{ borderColor: a.color }}>{ultimo.content}</p>}
          {file.length > 0 && <div className="mt-3 flex flex-wrap gap-1.5">{file.map((f) => <button key={f.path} type="button" onClick={() => setViewer(f.path)} className="rounded-full border border-slate-700 px-3 py-1 text-sm text-slate-300 hover:bg-slate-800 cursor-pointer">{f.path.split('/').at(-1)}</button>)}</div>}
        </div>
        <div className="flex shrink-0 gap-1">
          {a.working && <Bottone onClick={() => void fai({ action: 'ferma_agente' })}>Ferma</Bottone>}
          <Bottone tono="pericolo" onClick={() => { if (confirm(`Eliminare ${a.name}? I suoi file restano.`)) void fai({ action: 'remove' }).then((d) => { if (d) setSwarmAgents((p) => p.filter((x) => x.id !== a.id)); }); }}>Elimina</Bottone>
        </div>
      </div>
      <form className="mt-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); const t = testo.trim(); if (t) void fai({ action: 'affida', text: t, capabilities: caps }).then((d) => { if (d?.risultato) { setTesto(''); setNews((n) => [...n, d.risultato]); } }); }}>
        <input aria-label={`Compito per ${a.name}`} value={testo} onChange={(e) => setTesto(e.target.value)} placeholder={a.working ? 'Prima fermalo, poi cambia compito' : 'Dagli un compito'} disabled={a.working} className={`${campo} flex-1`} />
        <Bottone type="submit" tono="primario" disabled={a.working || !testo.trim()}>Affida</Bottone>
      </form>
      <AutonomiaDi nome={a.name} a={autonomie} />
      {errore && <p role="alert" className="mt-2 text-sm text-red-300">{errore}</p>}
    </article>
  );
}
