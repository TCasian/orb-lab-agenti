import { useState } from 'react';
import { RichiestaAccesso } from './RichiestaAccesso';
import { Bottone, Corpo, Pillole, Sezione, Vuoto, campo } from '../pannello';
import { useLab } from '../../lab/contesto';
import type { Accesso } from '../../lab/tipi';

/** Gli account e le chiavi che Orb può usare. */
export function Accessi() {
  const { accessi, erroreAccesso, faiAccesso } = useLab();
  const [tipo, setTipo] = useState<'account' | 'chiave'>('account');
  const [servizio, setServizio] = useState('');
  const [indirizzo, setIndirizzo] = useState('');
  const di = (stato: Accesso['stato']) => accessi.filter((a) => a.stato === stato);
  const chiesti = di('chiesto'), concessi = di('concesso'), rifiutati = di('rifiutato');
  return (
    <Corpo>
      <Sezione titolo="In attesa" nota="Quando a Orb serve un account o una chiave lo chiede, e lo trovi qui e in Richieste.">
        {chiesti.length === 0 && <Vuoto>Nessuna richiesta.</Vuoto>}
        {chiesti.map((a) => <RichiestaAccesso key={a.id} a={a} />)}
      </Sezione>
      <Sezione titolo="Può usare">
        {concessi.length === 0 && <Vuoto>Niente ancora.</Vuoto>}
        {concessi.map((a) => (
          <div key={a.id} className="flex items-center justify-between gap-3">
            <span className="min-w-0"><span className="block text-slate-100">{a.servizio}</span><span className="block truncate text-[13px] text-slate-400">{a.tipo === 'account' ? 'Il browser è già dentro' : 'Chiave API'} · {a.indirizzo.replace(/^https:\/\//, '')}</span></span>
            <Bottone tono="pericolo" onClick={() => { if (confirm(`Togliere a Orb l'accesso a ${a.servizio}?`)) void faiAccesso('revoca', { id: a.id }); }}>Togli</Bottone>
          </div>
        ))}
      </Sezione>
      <Sezione titolo="Dalle un accesso tu" nota="Un account: entri tu nel browser di Orb. Una chiave: la incolli, e lei la usa senza vederla. Ogni invio aspetta comunque il tuo sì, finché non lo togli in Permessi.">
        <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); void faiAccesso('aggiungi', { servizio, indirizzo, tipo }).then((r) => { if (r) { setServizio(''); setIndirizzo(''); } }); }}>
          <Pillole etichetta="Che cosa" valore={tipo} onScegli={setTipo} opzioni={[['account', 'Un account'], ['chiave', 'Una chiave API']] as Array<['account' | 'chiave', string]>} />
          <input aria-label="Servizio" value={servizio} onChange={(e) => setServizio(e.target.value)} placeholder="Servizio, es. Reddit" className={campo} />
          <input aria-label="Indirizzo" value={indirizzo} onChange={(e) => setIndirizzo(e.target.value)} placeholder={tipo === 'account' ? 'Pagina di accesso, es. www.reddit.com/login' : 'Base delle API, es. api.netlify.com/api/v1'} className={campo} />
          <Bottone type="submit" tono="primario" disabled={!servizio.trim() || !indirizzo.trim()}>Continua</Bottone>
        </form>
        {erroreAccesso && <p role="alert" className="text-[13px] text-red-300">{erroreAccesso}</p>}
      </Sezione>
      {rifiutati.length > 0 && <Sezione titolo="Rifiutati" nota="Orb non li richiede. Toglili da qui se cambi idea.">
        {rifiutati.map((a) => <div key={a.id} className="flex items-center justify-between gap-3 text-[13px]"><span>{a.servizio}</span><button type="button" onClick={() => void faiAccesso('revoca', { id: a.id })} className="text-sky-300 cursor-pointer">Togli</button></div>)}
      </Sezione>}
    </Corpo>
  );
}
