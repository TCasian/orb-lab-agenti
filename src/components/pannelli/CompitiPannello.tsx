import { Bottone, Corpo, Interruttore, Sezione, Vuoto, campo } from '../pannello';
import { useLab } from '../../lab/contesto';

/** I compiti dell'Architetto, scelti da Orb. */
export function CompitiPannello() {
  const { coachGoal, coachMode, coachTasks, setCoachGoal, setCoachMode, setCoachTasks } = useLab();
  return (
    <Corpo>
                  <Sezione titolo="Da fare" nota="Li fai tu, non Orb. Al massimo tre alla volta: quando li spunti arrivano i prossimi." azione={coachTasks.some((t) => t.done) ? <Bottone onClick={() => setCoachTasks((prev) => prev.filter((t) => !t.done))}>Togli i completati</Bottone> : undefined}>
                    <Interruttore titolo="Orb mi fa da coach" nota="Spento: Orb lavora solo ai suoi progetti." attivo={coachMode} onCambia={setCoachMode} />
                    {coachMode && <input aria-label="Il tuo obiettivo" value={coachGoal} onChange={(e) => setCoachGoal(e.target.value)} maxLength={500} placeholder="Il tuo obiettivo, es. imparare Python in un mese" className={campo} />}
                    {coachTasks.length === 0 && <Vuoto>{!coachMode ? 'Nessun compito.' : coachGoal.trim() ? 'I compiti arrivano al prossimo messaggio o risveglio di Orb.' : 'Scrivi un obiettivo per cominciare.'}</Vuoto>}
              {coachTasks.filter((t) => !t.done).map((task) => (
                <div key={task.id} className="rounded-lg border border-slate-600 bg-slate-800/60 p-3 flex items-start gap-3">
                  <button onClick={() => setCoachTasks((prev) => prev.map((t) => t.id === task.id ? { ...t, done: true } : t))} className="mt-0.5 w-5 h-5 rounded border-2 border-slate-500 hover:border-green-400 shrink-0 cursor-pointer flex items-center justify-center hover:bg-green-400/20 transition-colors" title="Segna come fatto" />
                  <div className="flex-1 min-w-0">
                    <p className="text-slate-100 leading-snug">{task.text}</p>
                    <div className="flex gap-2 mt-1">
                      <span className={`text-xs px-1.5 py-0.5 rounded ${task.priority === 'alta' ? 'bg-red-500/20 text-red-300' : task.priority === 'media' ? 'bg-amber-500/20 text-amber-300' : 'bg-slate-500/20 text-slate-400'}`}>{task.priority}</span>
                      <span className="text-xs px-1.5 py-0.5 rounded bg-slate-700 text-slate-300">{task.category}</span>
                    </div>
                  </div>
                  <button onClick={() => setCoachTasks((prev) => prev.filter((t) => t.id !== task.id))} className="text-slate-500 hover:text-red-400 cursor-pointer text-lg leading-none" title="Rimuovi">×</button>
                </div>
              ))}
              {coachTasks.filter((t) => t.done).length > 0 && (
                <div className="pt-2 border-t border-slate-700">
                  <span className="text-xs text-slate-500 uppercase tracking-wider">Completati</span>
                  {coachTasks.filter((t) => t.done).map((task) => (
                    <div key={task.id} className="flex items-center gap-2 py-1.5 text-slate-500">
                      <span className="text-green-500">✓</span>
                      <span className="line-through">{task.text}</span>
                    </div>
                  ))}
                </div>
              )}
                  </Sezione>
                </Corpo>
  );
}
