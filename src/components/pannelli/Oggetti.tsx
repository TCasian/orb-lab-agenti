import { Bottone, Corpo, Sezione, Vuoto } from '../pannello';
import { useLab } from '../../lab/contesto';

/** Gli oggetti 3D costruiti nella stanza. */
export function Oggetti() {
  const { builtObjects, handleRemoveBuiltObject, handleUpdateBuiltObject, setBuildFullscreen } = useLab();
  return (
    <Corpo>
                  <Sezione titolo="Oggetti costruiti" nota="Clicca un oggetto sull'isola per usarlo." azione={<Bottone tono="primario" onClick={() => setBuildFullscreen(true)}>Costruisci</Bottone>}>
                    {builtObjects.length === 0 && <Vuoto>Non c'è ancora nessun oggetto. Costruiscine uno, oppure chiedilo a Orb.</Vuoto>}
                {builtObjects.map((obj) => (
                  <div key={obj.id} className="rounded-lg border border-slate-700 bg-slate-950/40 p-2 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-slate-100 truncate">{obj.name}</span>
                      <div className="flex items-center gap-1 shrink-0">
                        {!obj.scriptPath && <button type="button" onClick={() => handleUpdateBuiltObject(obj.id, { code: obj.code || '' })} className="px-2 py-1 rounded bg-sky-500/20 text-sky-200 text-[11px] cursor-pointer">Salva</button>}
                        <button type="button" title="Elimina l'oggetto" onClick={() => { if (confirm(`Eliminare «${obj.name}» dall'isola?${obj.scriptPath ? `\n\nLo script ${obj.scriptPath} resta su disco: sparisce solo l'oggetto che lo rappresenta.` : ''}`)) handleRemoveBuiltObject(obj.id); }} className="px-2 py-1 rounded border border-red-500/40 text-red-300 text-[11px] cursor-pointer">Elimina</button>
                      </div>
                    </div>
                    {obj.scriptPath ? (
                      <div className="rounded border border-emerald-500/30 bg-emerald-500/5 p-2 space-y-1">
                        <span className="block text-[11px] text-emerald-200">Esegue lo script <span className="font-mono">{obj.scriptPath}</span></span>
                        <span className="block text-[10px] text-slate-400">Usandolo parte questo file. Lo trovi in File.</span>
                      </div>
                    ) : null}
                    {!obj.scriptPath && <textarea defaultValue={obj.code || ''} onChange={(e) => handleUpdateBuiltObject(obj.id, { code: e.target.value })} className={`w-full min-h-28 rounded bg-slate-950 border border-slate-700 p-2 font-mono text-[11px] text-slate-200`} spellCheck={false} />}
                  </div>
                ))}
                  </Sezione>
                </Corpo>
  );
}
