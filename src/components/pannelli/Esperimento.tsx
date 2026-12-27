import { Bottone, Corpo, Sezione, campo } from '../pannello';
import { useLab } from '../../lab/contesto';
import { mmss, useAdesso } from '../../lab/useAdesso';

/** Una sessione a tempo, registrata nel Diario. */
export function Esperimento() {
  const { preset, runId, runMinutes, runStart, setRunMinutes, startRun, stopRun, vai } = useLab();
  const ora = useAdesso(Boolean(runStart));
  const elapsed = runStart ? Math.floor((ora - runStart) / 1000) : 0;
  return (
    <Corpo>
                  <Sezione titolo="Sessione registrata" nota="Azzera la chat, accende la vita autonoma e registra tutto nel Diario fino allo scadere del tempo.">
                    <p>Situazione: <span className="text-slate-100">{preset.label}</span> <button type="button" onClick={() => vai('impostazioni', 'carattere')} className="ml-1 text-sky-300 hover:text-sky-200 cursor-pointer">Cambia</button></p>
                    <label className="flex items-center justify-between gap-4"><span className="text-slate-100">Durata in minuti</span><input type="number" min={1} max={600} value={runMinutes} disabled={!!runId} onChange={(e) => setRunMinutes(Math.max(1, Number(e.target.value) || 1))} className={`${campo} !w-24 text-right`} /></label>
                    {runId ? <Bottone tono="pericolo" largo onClick={stopRun}>Ferma la sessione ({mmss(elapsed)})</Bottone> : <Bottone tono="primario" largo onClick={startRun}>Avvia la sessione</Bottone>}
                  </Sezione>
                </Corpo>
  );
}
