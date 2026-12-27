import { RichiestaAccesso } from './RichiestaAccesso';
import { Bottone, Corpo, Sezione, Vuoto } from '../pannello';
import { useLab } from '../../lab/contesto';

/** Tutto ciò che aspetta una decisione. */
export function Richieste() {
  const { accessi, approveRequest, daDecidere, rejectRequest, requests } = useLab();
  return (
            <Corpo>
              <Sezione titolo="Da decidere">
                {daDecidere === 0 && <Vuoto>Niente in attesa. Qui trovi gli oggetti, i pagamenti e gli accessi che Orb ti chiede.</Vuoto>}
                {requests.filter((r) => r.status === 'attesa').map((r) => (
                  <div key={r.id} className="rounded-lg border border-slate-700 p-3 space-y-3">
                    <div className="flex gap-3">
                      <img alt={r.name} src={`data:image/svg+xml;utf8,${encodeURIComponent(r.svg)}`} className="w-20 h-20 rounded-lg bg-slate-900 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-slate-100 font-semibold">{r.name}</p>
                        <p className="text-slate-300">{r.reason}</p>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button onClick={() => approveRequest(r)} className="flex-1 py-2 rounded-lg bg-sky-500 text-slate-950 font-semibold cursor-pointer">Approva</button>
                      <button onClick={() => rejectRequest(r)} className="flex-1 py-2 rounded-lg border border-red-500/60 text-red-300 cursor-pointer">Rifiuta</button>
                    </div>
                  </div>
                ))}
                {accessi.filter((a) => a.stato === 'chiesto').map((a) => <RichiestaAccesso key={a.id} a={a} />)}
              </Sezione>
              {requests.some((r) => r.status !== 'attesa') && <Sezione titolo="Già decise">
                {requests.filter((r) => r.status !== 'attesa').map((r) => (
                  <div key={r.id} className="flex gap-3 items-center rounded-lg border border-slate-600 px-3 py-2">
                    <img alt="" src={`data:image/svg+xml;utf8,${encodeURIComponent(r.svg)}`} className="w-10 h-10 rounded bg-slate-900 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="text-slate-100 truncate">{r.name}</p>
                      <p className="text-slate-400 truncate">{r.reason}</p>
                    </div>
                    <span className={r.status === 'concessa' ? 'text-emerald-300' : 'text-red-300'}>{r.status}</span>
                  </div>
                ))}
              </Sezione>}
            </Corpo>
  );
}
