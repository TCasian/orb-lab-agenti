import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useLab } from '../../lab/contesto';
import { leggi, manda, messaggio } from '../../lab/rete';
import { Bottone, campo, Interruttore, Sottoschede } from '../pannello';

export type ClaudeInvitato = { nome: string; cartella: string; finestra: string; inAttesa: number; ponte: boolean; dorme?: string; visto?: number; qui: boolean; /** Nuovo: aspetta il sì per farsi casa. */ chiedeCasa?: boolean; uso?: Record<string, Record<string, number>>; tetto?: number; puo: Record<'codice' | 'web' | 'browser' | 'libero', boolean> };
type Stato = { nascondi?: boolean; acceso: boolean; programma: string; ospiti: ClaudeInvitato[] };
export type Inviti = { stato: Stato | null; regola: (r: object) => Promise<Stato | null>; aggiorna: () => void };

/** Tutti i Claude invitati, anche quelli che nel progetto aperto non lavorano. */
export function useInviti(): Inviti {
  const { avvisa, isola, progetti } = useLab(), [stato, setStato] = useState<Stato | null>(null);
  const segno = (isola.invitati ?? []).map((o) => `${o.nome}${o.ponte}${o.dorme}${o.posta}${o.risponde}${o.missione?.passo}`).join(), claude = progetti.aperto?.claude?.join();
  const aggiorna = useCallback(() => { leggi<Stato>('/api/ospiti').then(setStato).catch(() => {}); }, []);
  useEffect(aggiorna, [segno, claude, aggiorna]);
  const regola = async (r: object) => { try { const s = await manda<Stato>('/api/ospiti/regola', r); setStato(s); return s; } catch (e) { avvisa(messaggio(e), 'male'); return null; } };
  return { stato, regola, aggiorna };
}

/** Mette o toglie un Claude dal progetto aperto. Gli altri progetti non cambiano. */
export function useSposta(inviti: Inviti) {
  const { avvisa, progetti } = useLab();
  return async (chi: string, dentro: boolean) => {
    const p = progetti.aperto; if (!p) return false; const ora = p.claude ?? (inviti.stato?.ospiti ?? []).map((x) => x.nome);
    try { await manda('/api/progetti/cambia', { id: p.id, claude: dentro ? [...ora, chi] : ora.filter((n) => n !== chi) }); await progetti.aggiorna(); inviti.aggiorna(); return true; } catch (e) { avvisa(messaggio(e), 'male'); return false; }
  };
}

const CREA = 'Crea un artifact dal file allegato, senza cambiarne il contenuto. Gli servono due capacità: sample, per chiedere a Claude, e desktop, per installarlo come app.';
const AGGIORNA = 'Aggiorna l\'artifact "Ponte per Orb" che ho già in questo account con il file allegato, senza cambiarne il contenuto. Tieni le capacità sample e desktop. Se non lo trovi, chiedimi il link.';

type Scheda = 'collega' | 'chi' | 'opzioni';
/** Tutto ciò che riguarda la vita di un Claude: il suo artifact, chi è, dove lavora. */
export function GestioneClaude({ o, vecchio, inviti, parti = 'collega' }: { o: ClaudeInvitato; vecchio?: boolean; inviti: Inviti; parti?: Scheda }) {
  const [scheda, setScheda] = useState<Scheda>(parti);
  return (
    <div className="mt-4 border-t border-slate-800 pt-4">
      <Sottoschede etichetta={`Gestione di ${o.nome}`} valore={scheda} onScegli={setScheda} voci={[['collega', 'Collegamento'], ['chi', 'Chi è'], ['opzioni', 'Opzioni']]} />
      {scheda === 'collega' ? <Collega o={o} vecchio={vecchio} /> : scheda === 'chi' ? <ChiE nome={o.nome} ponte={o.ponte} /> : <Opzioni o={o} inviti={inviti} />}
    </div>
  );
}

function useStrumenti(chi: string) {
  const { avvisa } = useLab();
  return {
    copia: (testo: string, fatto: string) => void navigator.clipboard.writeText(testo).then(() => avvisa(fatto), () => avvisa('Il browser non permette di copiare.', 'male')),
    scarica: async (cosa: 'ponte' | 'estensione', file: string) => {
      try {
        const r = await fetch(`/api/ospiti/${cosa}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Orb-Architetto': '1' }, body: JSON.stringify({ chi }) });
        if (!r.ok) throw new Error((await r.json()).error);
        const u = URL.createObjectURL(await r.blob()), a = document.createElement('a'); a.href = u; a.download = file; a.click(); window.setTimeout(() => URL.revokeObjectURL(u), 5000);
      } catch (e) { avvisa(messaggio(e), 'male'); }
    },
  };
}

function Passo({ n, titolo, children }: { n: number; titolo: string; children: ReactNode }) {
  return <li className="flex gap-3.5"><span aria-hidden className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-800 text-[13px] font-semibold tabular-nums text-slate-200">{n}</span><div className="min-w-0 flex-1 space-y-2"><p className="font-medium text-slate-100">{titolo}</p><div className="space-y-2 text-[15px] leading-relaxed text-slate-400">{children}</div></div></li>;
}

function Collega({ o, vecchio }: { o: ClaudeInvitato; vecchio?: boolean }) {
  const { copia, scarica } = useStrumenti(o.nome), prima = !o.visto, [tutto, setTutto] = useState(prima), [agg, setAgg] = useState(Boolean(vecchio));
  useEffect(() => { if (vecchio) setAgg(true); }, [vecchio]);
  const stato = vecchio ? 'Acceso, con una versione di prima. Aggiornalo per l\'ultima volta: da lì in poi segue Orb da solo.' : o.ponte ? 'Il ponte è acceso: risponde da solo.' : prima ? 'Non è ancora mai entrato.' : 'Il ponte è spento. Apri la sua app "Ponte per Orb" e premi Accendi il ponte.';
  return (
    <div className="space-y-5">
      <p role="status" className="flex items-center gap-2.5 text-[15px] text-slate-200"><i className={`h-2.5 w-2.5 shrink-0 rounded-full ${vecchio ? 'bg-amber-400' : o.ponte ? 'bg-emerald-500' : 'bg-slate-600'}`} />{stato}</p>
      {!prima && <div className="flex flex-wrap gap-2"><Bottone aria-expanded={agg} onClick={() => { setAgg((a) => !a); setTutto(false); }}>Aggiorna il ponte</Bottone><Bottone aria-expanded={tutto} onClick={() => { setTutto((a) => !a); setAgg(false); }}>Rifai il collegamento</Bottone></div>}
      {agg && !tutto && <ol className="space-y-5">
        <Passo n={1} titolo="Scarica la versione nuova"><Bottone tono="primario" onClick={() => void scarica('ponte', 'ponte-per-orb.html')}>Scarica il ponte</Bottone></Passo>
        <Passo n={2} titolo={`Dalla a ${o.nome}`}><p>Con il suo account, allega il file nella chat in cui avevi creato l'artifact e manda questo testo.</p><Bottone onClick={() => copia(AGGIORNA, 'Copiato. Incollalo nella chat insieme al file.')}>Copia il testo</Bottone></Passo>
        <Passo n={3} titolo="Chiudi e riapri la sua app"><p>Poi premi Collega e Accendi il ponte. L'avviso qui sopra sparisce da solo. Le prossime volte basta aprirla: si accende da sola.</p></Passo>
      </ol>}
      {tutto && <ol className="space-y-5">
        <Passo n={1} titolo="Scarica il ponte"><p>È una paginetta con dentro già il nome {o.nome}.</p><Bottone tono="primario" onClick={() => void scarica('ponte', 'ponte-per-orb.html')}>Scarica il ponte</Bottone></Passo>
        <Passo n={2} titolo="Falla diventare un artifact"><p>Apri Claude per computer con l'account che userà {o.nome}. In una chat nuova allega il file e manda questo testo.</p><Bottone onClick={() => copia(CREA, 'Copiato. Incollalo nella chat insieme al file.')}>Copia il testo</Bottone></Passo>
        <Passo n={3} titolo="Installala come app"><p>Apri l'artifact, premi Installa e conferma. Da lì in poi si usa la sua finestra, non più la chat.</p></Passo>
        <Passo n={4} titolo="Accendi"><p>Nella finestra dell'app premi Prova, poi Collega, poi Accendi il ponte. Il nome scritto lì dev'essere {o.nome}. Se Orb non sta in Desktop\orb, scrivi dov'è la sua cartella.</p>
          <p className={o.ponte ? 'text-emerald-400' : 'text-slate-300'}>{o.ponte ? `Collegato. ${o.nome} è sull'isola.` : 'Aspetto che si accenda. Qui cambia da solo.'}</p></Passo>
      </ol>}
    </div>
  );
}

const somma = (d?: Record<string, number>) => Object.values(d ?? {}).reduce((t, n) => t + n, 0);
const PER: Array<[string, string, string]> = [['chat', 'Chat', '#5b7fe0'], ['missioni', 'Missioni', '#14a396'], ['obiettivo', 'Obiettivo', '#d1a12a'], ['altri', 'Con gli altri', '#c2559a']];
/** Quanto ha speso il suo account: oggi, e negli ultimi sette giorni. */
export function Consumo({ o }: { o: ClaudeInvitato }) {
  const giorni = Array.from({ length: 7 }, (_, i) => new Date(Date.now() - (6 - i) * 86_400_000).toLocaleDateString('sv')), oggi = o.uso?.[giorni[6]] ?? {}, n = somma(oggi), max = Math.max(1, ...giorni.map((g) => somma(o.uso?.[g])));
  if (!giorni.some((g) => somma(o.uso?.[g]))) return null; const voci = PER.filter(([k]) => oggi[k]), pieno = o.tetto && n >= o.tetto * 0.8;
  return (
    <div className="mt-4 flex items-end gap-5 border-t border-slate-800 pt-3.5">
      <div className="min-w-0 flex-1"><p className="text-[15px] text-slate-300"><b className={`font-semibold tabular-nums ${pieno ? 'text-amber-300' : 'text-slate-50'}`}>{n}</b> {n === 1 ? 'risposta' : 'risposte'} oggi{o.tetto ? `, su ${o.tetto}` : ''}</p>
        <div className="mt-1.5 flex h-1.5 gap-px overflow-hidden rounded-full bg-slate-800">{voci.map(([k, , c]) => <i key={k} style={{ width: `${(oggi[k] / Math.max(n, o.tetto ?? n)) * 100}%`, background: c }} />)}</div>
        {voci.length > 0 && <p className="mt-1.5 flex flex-wrap gap-x-3.5 gap-y-0.5 text-[13px] text-slate-400">{voci.map(([k, nome, c]) => <span key={k} className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-full" style={{ background: c }} />{nome} {oggi[k]}</span>)}</p>}</div>
      <div role="img" aria-label={`Ultimi sette giorni: ${giorni.map((g) => somma(o.uso?.[g])).join(', ')}`} className="flex h-10 shrink-0 items-end gap-1">{giorni.map((g, i) => <i key={g} title={`${new Date(g).toLocaleDateString('it-IT', { weekday: 'long' })}: ${somma(o.uso?.[g])}`} className={`w-2.5 rounded-sm ${i === 6 ? 'bg-slate-300' : 'bg-slate-700'}`} style={{ height: `${Math.max(6, (somma(o.uso?.[g]) / max) * 100)}%` }} />)}</div>
    </div>
  );
}

/** Farsi casa: si chiede la prima volta, e parte solo con il sì. */
export function ChiedeCasa({ o, inviti }: { o: ClaudeInvitato; inviti: Inviti }) {
  const { avvisa } = useLab(), [attesa, setAttesa] = useState(false);
  const dico = async (casa: 'sì' | 'no') => { setAttesa(true); try { await manda('/api/ospiti/io', { chi: o.nome, casa }); if (casa === 'sì') avvisa(`${o.nome} comincia. Ciò che fa te lo scrive in chat.`); inviti.aggiorna(); } catch (e) { avvisa(messaggio(e), 'male'); } setAttesa(false); };
  return (
    <div className="mt-4 space-y-3 rounded-xl bg-slate-800/60 p-4 text-[15px] leading-relaxed text-slate-300">
      <p><b className="font-semibold text-slate-100">È il primo arrivo di {o.nome}.</b> Vuoi che si faccia una stanza con il letto, la arredi e scriva chi è? Usa fino a 3 risposte del suo account. Te lo chiedo una volta sola.</p>
      <div className="flex flex-wrap items-center gap-2"><Bottone tono="primario" disabled={attesa || !o.ponte} onClick={() => void dico('sì')}>Sì, fallo</Bottone><Bottone disabled={attesa} onClick={() => void dico('no')}>No</Bottone>{!o.ponte && <span className="text-sm text-slate-400">Per il sì serve il ponte acceso.</span>}</div>
    </div>
  );
}

type Io = { io: string; diario: string; cartella: string; stanza: string };
function ChiE({ nome, ponte }: { nome: string; ponte: boolean }) {
  const { avvisa } = useLab(), [d, setD] = useState<Io | null>(null), [testo, setTesto] = useState('');
  const chiedi = async (x: object = {}) => { try { const r = await manda<Io>('/api/ospiti/io', { chi: nome, ...x }); setD(r); setTesto(r.io); return true; } catch (e) { avvisa(messaggio(e), 'male'); return false; } };
  useEffect(() => { void chiedi(); }, [nome]);
  if (!d) return null;
  return (
    <div className="space-y-5">
      <label className="block space-y-1.5 text-sm text-slate-400"><span>Chi è. Orb glielo rilegge a ogni messaggio: contano i primi 900 caratteri</span><textarea rows={6} maxLength={6000} value={testo} placeholder="Lo scrive lui quando arriva. Puoi farlo anche tu" onChange={(e) => setTesto(e.target.value)} className={campo} /></label>
      {testo !== d.io && <Bottone tono="primario" onClick={() => void chiedi({ testo }).then((ok) => ok && avvisa('Salvato. Vale dal prossimo messaggio.'))}>Salva</Bottone>}
      <div className="space-y-1.5"><p className="text-sm text-slate-400">Il suo diario in questo progetto</p>{/^\s*-/m.test(d.diario) ? <ul className="max-h-44 space-y-1 overflow-y-auto text-[15px] text-slate-300">{d.diario.split('\n').filter((r) => /^\s*-/.test(r)).reverse().map((r, i) => <li key={i}>{r.replace(/^\s*-\s*/, '')}</li>)}</ul> : <p className="text-[15px] text-slate-500">Ancora vuoto.</p>}</div>
      <div className="flex flex-wrap items-center gap-3 text-[15px] text-slate-300"><span>{d.stanza ? `Abita in ${d.stanza}.` : 'Non ha una stanza su quest\'isola.'}</span>{!d.stanza && <Bottone onClick={() => void chiedi({ stanza: true })}>Dagliene una</Bottone>}<Bottone disabled={!ponte} title={ponte ? undefined : 'Serve il ponte acceso'} onClick={() => void chiedi({ casa: 'sì' }).then((ok) => ok && avvisa(`${nome} comincia. Usa fino a 3 risposte e ti scrive in chat.`))}>Chiedigli di arredarla</Bottone></div>
    </div>
  );
}

function Opzioni({ o, inviti }: { o: ClaudeInvitato; inviti: Inviti }) {
  const { avvisa } = useLab(), { copia, scarica } = useStrumenti(o.nome), chi = o.nome, { regola } = inviti, sposta = useSposta(inviti);
  const [nome, setNome] = useState(chi), [finestre, setFinestre] = useState<string[]>([]), [via, setVia] = useState(false), [chiede, setChiede] = useState(false);
  useEffect(() => { leggi<{ finestre: string[] }>('/api/ospiti/finestre').then((x) => setFinestre(x.finestre)).catch(() => {}); }, []);
  const scelte = [...new Set([...finestre, ...(o.finestra ? [o.finestra] : [])])], comando = `node "${inviti.stato?.programma}" --come="${chi}"`;
  const istruzioni = `Usa Desktop Commander per lanciare questo programma sul mio computer:
${comando} aiuto
Leggi ciò che risponde: ti spiega l'isola in cui stai per entrare e i comandi. Poi guardati intorno e presentati all'Architetto con Mondo, azione=parla a=Architetto.
Poi fermati. Quando ti scrivo «Leggi i messaggi dall'isola e rispondi» lancia una volta sola:
${comando} Messaggi
Fai ciò che chiedono tutti insieme, rispondi con Mondo azione=parla a=Architetto, e fermati di nuovo. Non controllare i messaggi da solo e non ripetere il comando per aspettare.`;
  return (
    <div className="space-y-5">
      <div className="space-y-1 border-b border-slate-800 pb-3"><p className="text-sm text-slate-400">Cosa può fare. Ciò che è spento in Impostazioni resta spento anche per lui.</p>
        <Interruttore titolo="Eseguire codice" nota="Nel recinto di Orb, con le stesse conferme che hai scelto per Orb." attivo={o.puo.codice} onCambia={(codice) => void regola({ chi, puo: { codice } })} />
        {o.puo.codice && <Interruttore titolo="Accesso completo al computer" nota="Codice e comandi senza recinto e senza conferme, su tutto il PC, come con Desktop Commander." attivo={o.puo.libero} onCambia={(libero) => { if (libero) setChiede(true); else { setChiede(false); void regola({ chi, puo: { libero } }); } }} />}
        {chiede && !o.puo.libero && <div role="alertdialog" aria-label={`Accesso completo per ${chi}?`} className="my-2 space-y-3 rounded-xl bg-slate-800/60 p-3 text-sm leading-relaxed text-slate-300"><p>{chi} potrà leggere, cambiare e cancellare qualunque file del tuo utente, comprese password salvate, e le chiavi di Orb, senza chiederti niente. Se legge una pagina o un file con istruzioni ingannevoli, potrebbe seguirle.{o.puo.web || o.puo.browser ? ' È più sicuro se spegni web e browser.' : ''}</p><div className="flex flex-wrap gap-2"><Bottone tono="pericolo" onClick={() => void regola({ chi, puo: { libero: true } }).then(() => setChiede(false))}>Dai accesso completo</Bottone><Bottone onClick={() => setChiede(false)}>Lascia il recinto</Bottone></div></div>}
        <Interruttore titolo="Andare sul web" nota="Cerca, legge pagine, prende codice da GitHub." attivo={o.puo.web} onCambia={(web) => void regola({ chi, puo: { web } })} />
        <Interruttore titolo="Usare il browser" nota="Lo stesso di Orb, con una scheda sua e le tue regole per invii e accessi." attivo={o.puo.browser} onCambia={(browser) => void regola({ chi, puo: { browser } })} /></div>
      <div className="space-y-1.5"><label className="block space-y-1.5 text-sm text-slate-400"><span>Come si chiama</span><input value={nome} maxLength={24} onChange={(e) => setNome(e.target.value)} onBlur={() => { if (!nome.trim()) setNome(chi); else if (nome !== chi) void regola({ chi, nome }).then((s) => { if (!s) setNome(chi); }); }} className={campo} /></label><p className="text-sm text-slate-500">Se lo cambi, scrivi lo stesso nome anche nella sua app del ponte.</p></div>
      <details className="rounded-xl border border-slate-800 px-4 py-3"><summary className="cursor-pointer text-[15px] text-slate-200">Usarlo senza ponte</summary>
        <div className="mt-3 space-y-3 text-[15px] leading-relaxed text-slate-400"><p>I messaggi si raccolgono e li legge quando lo chiami tu: «Chiama {chi}» in Conversazione porta davanti la sua finestra e copia la frase da mandargli. Gli servono Desktop Commander oppure l'estensione.</p>
          <label className="block space-y-1.5 text-sm"><span>La sua finestra di Claude</span><select value={o.finestra} onChange={(e) => void regola({ chi, finestra: e.target.value })} className={campo}><option value="">Quella normale</option>{scelte.map((f) => <option key={f} value={f}>{f}{finestre.includes(f) ? '' : ' (chiusa)'}</option>)}</select></label>
          <div className="flex flex-wrap gap-2"><Bottone onClick={() => copia(istruzioni, `Copiate. Incollale in una chat di ${chi}.`)}>Copia le istruzioni per Desktop Commander</Bottone><Bottone onClick={() => void scarica('estensione', 'isola-di-orb.mcpb')}>Scarica l'estensione</Bottone></div></div></details>
      <div className="flex flex-wrap gap-2"><Bottone tono="pericolo" onClick={() => void regola({ chi, nuovaChiave: true }).then((s) => s && avvisa(`Chiave cambiata. Se ${chi} usa l'estensione, scaricala di nuovo. Il ponte continua a funzionare.`))}>Cambia la chiave</Bottone><Bottone onClick={() => void sposta(chi, false).then((ok) => ok && avvisa(`${chi} non è più in questo progetto. Lo riporti da Nuovo agente.`))}>Togli da questo progetto</Bottone><Bottone tono="pericolo" onClick={() => setVia(true)}>Elimina {chi}</Bottone></div>
      {via && <div role="alertdialog" aria-label={`Eliminare ${chi}?`} className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-800/60 p-3 text-sm text-slate-300"><span className="min-w-[24ch] flex-1">Sparisce da ogni progetto e i messaggi non letti si perdono. Stanza e file restano. L'artifact lo elimini tu dal suo account.</span><Bottone tono="pericolo" onClick={() => void regola({ togli: chi })}>Elimina</Bottone><Bottone onClick={() => setVia(false)}>Lascia</Bottone></div>}
    </div>
  );
}
