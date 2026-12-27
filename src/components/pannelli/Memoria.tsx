import { useEffect, useState } from 'react';
import { Bottone, Corpo, Sezione, Vuoto, campo } from '../pannello';
import { INITIAL_FURNITURE_LAYOUT } from '../roomCatalog';
import { useLab } from '../../lab/contesto';
import { leggi, manda, messaggio } from '../../lab/rete';
import type { Ricordo } from '../../lab/tipi';

/** I ricordi di Orb: si leggono, si cambiano, si copiano e si ripristinano. */
export function Memoria() {
  const { loadDisk, logEvent, orbBusy, runId, sessionInfo, setBuiltObjects, setCustomObjects, setRequests, setRoomFurniture, setRooms, setSessionInfo, wipePage } = useLab();
  const [ricordi, setRicordi] = useState<Ricordo[]>([]);
  const [copie, setCopie] = useState<Array<{ nome: string; quando: number; ricordi: number }>>([]);
  const [cerca, setCerca] = useState('');
  const [nuovo, setNuovo] = useState('');
  const [modifica, setModifica] = useState<{ id: number; testo: string } | null>(null);
  const [errore, setErrore] = useState('');
  const carica = async () => {
    const [a, b] = await Promise.all([leggi(`/api/memory?q=${encodeURIComponent(cerca)}`), leggi('/api/memory/copie')]);
    setRicordi(a.ricordi); setCopie(b.copie);
  };
  const fai = async (cosa: () => Promise<unknown>) => { setErrore(''); try { await cosa(); await carica(); } catch (e) { setErrore(messaggio(e)); } };
  useEffect(() => { const t = window.setTimeout(() => { carica().catch((e) => setErrore(messaggio(e))); }, cerca ? 300 : 0); return () => window.clearTimeout(t); }, [cerca]);
  return (
    <Corpo>
      <Sezione titolo="Cosa ricorda" azione={<Bottone onClick={() => void carica()}>Aggiorna</Bottone>} nota={sessionInfo ? `Questa mente ha ${sessionInfo.turns} turni${sessionInfo.createdAt ? ` ed è nata il ${new Date(sessionInfo.createdAt).toLocaleString('it-IT', { dateStyle: 'medium', timeStyle: 'short' })}` : ''}.` : undefined}>
        <input aria-label="Cerca nei ricordi" value={cerca} onChange={(e) => setCerca(e.target.value)} placeholder="Cerca nei ricordi…" className={campo} />
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (nuovo.trim()) void fai(async () => { await manda('/api/memory', { contenuto: nuovo }); setNuovo(''); }); }}>
          <input aria-label="Nuovo ricordo" value={nuovo} onChange={(e) => setNuovo(e.target.value)} placeholder="Falle ricordare qualcosa…" className={`${campo} flex-1`} />
          <Bottone type="submit" tono="primario" disabled={!nuovo.trim()}>Ricorda</Bottone>
        </form>
        {errore && <p role="alert" className="text-[13px] text-red-300">{errore}</p>}
        {ricordi.length === 0 && <Vuoto>{cerca.trim() ? 'Nessun ricordo su questo.' : 'Ancora nessun ricordo. Orb li salva da solo quando impara qualcosa che le servirà.'}</Vuoto>}
        {ricordi.slice(0, 60).map((r) => (
          <div key={r.id} className="border-b border-slate-800/60 pb-2 text-[13px] leading-relaxed">
            {modifica?.id === r.id ? (
              <div className="space-y-1.5">
                <textarea aria-label="Testo del ricordo" value={modifica.testo} onChange={(e) => setModifica({ id: r.id, testo: e.target.value })} rows={3} className={`${campo} !text-xs`} />
                <div className="flex gap-2"><Bottone tono="primario" onClick={() => void fai(async () => { await manda('/api/memory/edit', { id: r.id, contenuto: modifica.testo }); setModifica(null); })}>Salva</Bottone><Bottone onClick={() => setModifica(null)}>Annulla</Bottone></div>
              </div>
            ) : (
              <div className="flex items-start gap-2">
                <span className="min-w-0 flex-1 break-words">{r.argomento && <b className="font-semibold text-slate-100">{r.argomento}: </b>}{r.contenuto}<span className="block text-xs text-slate-500">{r.fonte}, {new Date(r.creato).toLocaleDateString('it-IT')}</span></span>
                <button type="button" onClick={() => setModifica({ id: r.id, testo: r.contenuto })} className="shrink-0 text-xs text-sky-300 cursor-pointer">modifica</button>
                <button type="button" onClick={() => { if (confirm('Eliminare questo ricordo?')) void fai(() => manda('/api/memory/delete', { id: r.id })); }} className="shrink-0 text-xs text-red-300 cursor-pointer">elimina</button>
              </div>
            )}
          </div>
        ))}
      </Sezione>
      <Sezione titolo="Copie di sicurezza" nota="Una copia contiene tutti i ricordi. Ripristinandola tornano com'erano; quelli di adesso vengono salvati prima." azione={<Bottone onClick={() => void fai(() => manda('/api/memory/copie'))}>Fai una copia</Bottone>}>
        {copie.length === 0 && <Vuoto>Nessuna copia ancora.</Vuoto>}
        {copie.slice(0, 10).map((c) => (
          <div key={c.nome} className="flex items-center justify-between gap-3 text-[13px]">
            <span>{new Date(c.quando).toLocaleString('it-IT', { dateStyle: 'medium', timeStyle: 'short' })}<span className="text-slate-500"> · {c.ricordi} ricordi{/prima-del-ripristino/.test(c.nome) ? ', prima di un ripristino' : ''}</span></span>
            <button type="button" onClick={() => { if (confirm(`Ripristinare questa copia? Avrai ${c.ricordi} ricordi. Quelli di adesso restano in una copia nuova.`)) void fai(() => manda('/api/memory/copie/ripristina', { nome: c.nome })); }} className="shrink-0 text-sky-300 cursor-pointer">Ripristina</button>
          </div>
        ))}
      </Sezione>
                  <Sezione titolo="Ricomincia" nota="Prima di cancellare, una copia finisce nella cartella archivio.">
                    <div className="flex items-center justify-between gap-4"><span><span className="block text-slate-100">Nuova vita</span><span className="block text-[13px] text-slate-400">Dimentica tutto. Restano stanza, file e situazione.</span></span>
                      <Bottone tono="pericolo" disabled={!!runId || orbBusy} onClick={async () => {
                    if (!confirm('Nuova vita: Orb perde la conversazione E la memoria condivisa (una copia va in orb/archivio/).\n\nRESTANO: la condizione dell\'esperimento, il vault e i file su disco, e la stanza con tutti gli oggetti costruiti.\nPer togliere anche gli oggetti usa «Svuota stanza 3D» nello Studio, o «Reset totale».\n\nProcedere?')) return;
                    const info = await manda('/api/sessione/nuova').catch((e) => { alert(messaggio(e)); return null; });
                    if (!info) return;
                    setSessionInfo(info); wipePage();
                    logEvent({ kind: 'architetto', text: `✦ NUOVA VITA · sessione ${info.id.slice(0, 8)}` });
                      }}>Nuova vita</Bottone></div>
                    <div className="flex items-center justify-between gap-4"><span><span className="block text-slate-100">Reset totale</span><span className="block text-[13px] text-slate-400">Svuota anche stanza, file e diario. Resta la situazione.</span></span>
                      <Bottone tono="pericolo" disabled={orbBusy} onClick={async () => {
                    if (!confirm('RESET TOTALE: nuova mente, stanza vuota, diario e richieste azzerati.\nLa vecchia vita viene spostata in orb/archivio/ (non cancellata). Resta la condizione dell\'esperimento. Procedere?')) return;
                    const info = await manda('/api/reset').catch((e) => { alert(messaggio(e)); return null; });
                    if (!info) return;
                    setSessionInfo(info); wipePage(); await loadDisk().catch(() => {});
                    setRoomFurniture(INITIAL_FURNITURE_LAYOUT);
                    setRooms((prev) => prev.map((room) => ({ ...room, builtObjects: [] })));
                    setBuiltObjects([]);
                    setRequests([]);
                    setCustomObjects([]);
                    logEvent({ kind: 'architetto', text: `⟲ RESET TOTALE · vecchia vita in ${info.archiviato}` });
                      }}>Reset totale</Bottone></div>
                  </Sezione>
    </Corpo>
  );
}
