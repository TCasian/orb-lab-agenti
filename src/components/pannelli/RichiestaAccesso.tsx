import { useState } from 'react';
import { Bottone, campo } from '../pannello';
import { useLab } from '../../lab/contesto';
import type { Accesso } from '../../lab/tipi';

/** Una richiesta di accesso: si entra di persona, si incolla una chiave, o si dice no. */
export function RichiestaAccesso({ a }: { a: Accesso }) {
  const { entraIn, erroreAccesso, faiAccesso, hoFatto, inCorso, lascia } = useLab();
  const [chiave, setChiave] = useState('');
  const [intestazione, setIntestazione] = useState('');
  const dentro = inCorso === a.id;
  return (
    <div className="space-y-3 rounded-lg border border-slate-700 p-3">
      <div>
        <p className="font-semibold text-slate-100">{a.tipo === 'account' ? `Vuole usare un tuo account ${a.servizio}` : `Le serve una chiave di ${a.servizio}`}</p>
        <p className="text-slate-300">{a.motivo}</p>
        <p className="truncate text-xs text-slate-500" title={a.indirizzo}>{a.indirizzo}</p>
      </div>
      {a.tipo === 'account' ? (dentro ? (
        <>
          <p className="text-[13px] text-emerald-200">Entra nel riquadro del browser, come faresti tu. Quando sei dentro premi "Ho fatto". Orb non vede la password: trova il browser già collegato.</p>
          <div className="flex gap-2"><Bottone tono="primario" onClick={() => void hoFatto(a)}>Ho fatto</Bottone><Bottone onClick={() => void lascia()}>Lascia perdere</Bottone></div>
        </>
      ) : (
        <div className="flex gap-2"><Bottone tono="primario" onClick={() => void entraIn(a)}>Entra e concedi</Bottone><Bottone tono="pericolo" onClick={() => void faiAccesso('rifiuta', { id: a.id })}>Rifiuta</Bottone></div>
      )) : (
        <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); void faiAccesso('concedi', { id: a.id, chiave, intestazione }).then((r) => { if (r) setChiave(''); }); }}>
          <input type="password" autoComplete="off" aria-label={`Chiave di ${a.servizio}`} value={chiave} onChange={(e) => setChiave(e.target.value)} placeholder="Incolla la chiave o il token" className={campo} />
          <details className="text-[13px] text-slate-400"><summary className="cursor-pointer">Il servizio vuole un'intestazione diversa?</summary><input aria-label="Nome dell'intestazione" value={intestazione} onChange={(e) => setIntestazione(e.target.value)} placeholder="Authorization" className={`${campo} mt-2`} /></details>
          <p className="text-[13px] text-slate-400">Resta sul server, cifrata. Orb la usa senza vederla, solo verso questo indirizzo.</p>
          <div className="flex gap-2"><Bottone type="submit" tono="primario" disabled={!chiave.trim()}>Concedi</Bottone><Bottone tono="pericolo" onClick={() => void faiAccesso('rifiuta', { id: a.id })}>Rifiuta</Bottone></div>
        </form>
      )}
      {erroreAccesso && <p role="alert" className="text-[13px] text-red-300">{erroreAccesso}</p>}
    </div>
  );
}
