import { useState } from 'react';
import { useLab } from '../../lab/contesto';
import { Ospiti } from './Ospiti';
import { campo, Corpo, Bottone, Sezione, Vuoto } from '../pannello';

const PUNTO = { evento: '#6f83d6', costruito: '#5aa58c', parole: '#d9768f' } as const;
/** Chi c'è, cosa fa, cosa è successo. E un biglietto da lasciare nella cassetta. */
export function Cronaca() {
  const { isola, faiMondo, rooms } = useLab(), [t, setT] = useState('');
  return (
    <Corpo>
      <Sezione titolo="Chi c'è">
        {isola.abitanti.map((a) => <div key={a.id} className="flex items-start gap-2.5"><i className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: a.id === 'Orb' ? '#5aa9ff' : a.colore }} /><div className="min-w-0 flex-1"><p className="text-sm text-slate-100"><b className="font-semibold">{a.id === 'Architetto' ? 'Tu' : a.nome}</b> <span className="text-slate-400">{a.fa}, {rooms.find((r) => r.id === a.stanza)?.name ?? 'su un\'altra isola'}</span></p></div></div>)}
      </Sezione>
      <Ospiti />
      <Sezione titolo="Lascia un biglietto" nota="Orb e gli agenti lo trovano nella cassetta."><form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); if (t.trim() && await faiMondo('usa', { oggetto: 'cassetta', uso: 'scrivi', testo: t })) setT(''); }}><input aria-label="Biglietto" value={t} maxLength={500} onChange={(e) => setT(e.target.value)} className={campo} /><Bottone type="submit" disabled={!t.trim()}>Lascia</Bottone></form></Sezione>
      <Sezione titolo="Cronaca">{isola.cronaca.length === 0 && <Vuoto>Ancora niente da raccontare.</Vuoto>}
        <ol className="space-y-2.5">{[...isola.cronaca].reverse().slice(0, 40).map((f, i) => <li key={`${f.t}${i}`} className="flex gap-2.5 text-sm leading-snug"><i className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-600" style={f.tipo ? { background: PUNTO[f.tipo] } : undefined} /><span className="text-slate-300"><b className="font-semibold text-slate-100">{f.chi === 'Architetto' ? 'Tu' : f.chi}</b> {f.testo} <time className="text-xs text-slate-500">{new Date(f.t).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}</time></span></li>)}</ol>
      </Sezione>
    </Corpo>
  );
}
