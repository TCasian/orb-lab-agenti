import { useState } from 'react';
import { Bottone, Corpo, Sezione, campo } from '../pannello';

/** L'editor dei file del progetto. */
export function Codice() {
  const [codePath, setCodePath] = useState('');
  const [codeBuf, setCodeBuf] = useState<string | null>(null);
  const [codeMsg, setCodeMsg] = useState('');
  return (
    <Corpo>
                  <Sezione titolo="Modifica un file del progetto" nota="Apri e salva qualunque file di codice o testo del progetto. Solo tu (l'Architetto): Orb non può usarlo. Esclusi .env e chiavi. Dopo aver modificato codice del server, riavvia Orb per applicarlo.">
                    <div className="flex gap-2">
                      <input value={codePath} onChange={(e) => setCodePath(e.target.value)} placeholder="es. prompt-orb.md · server/navigatore.ts · src/App.tsx" className={`${campo} flex-1 font-mono !text-xs`} />
                      <Bottone onClick={async () => { setCodeMsg('Carico…'); setCodeBuf(null); try { const r = await fetch(`/api/file?path=${encodeURIComponent(codePath.trim())}`, { headers: { 'X-Orb-Architetto': '1' } }); const d = await r.json(); if (!r.ok) throw new Error(d.error || 'errore'); setCodeBuf(d.content); setCodeMsg(`${d.content.length} caratteri`); } catch (e) { setCodeMsg('Errore: ' + String(e instanceof Error ? e.message : e)); } }}>Carica</Bottone>
                    </div>
                    {codeBuf !== null && <textarea value={codeBuf} onChange={(e) => setCodeBuf(e.target.value)} rows={20} spellCheck={false} className={`${campo} font-mono !text-xs leading-relaxed`} />}
                    <div className="flex items-center gap-3">
                      {codeBuf !== null && <Bottone tono="primario" onClick={async () => { setCodeMsg('Salvo…'); try { const r = await fetch('/api/file', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Orb-Architetto': '1' }, body: JSON.stringify({ path: codePath.trim(), content: codeBuf }) }); const d = await r.json(); if (!r.ok) throw new Error(d.error || 'errore'); setCodeMsg(`Salvato (${d.bytes} caratteri). Se è codice del server, riavvia Orb per applicarlo.`); } catch (e) { setCodeMsg('Errore: ' + String(e instanceof Error ? e.message : e)); } }}>Salva</Bottone>}
                      <span className="text-[13px] text-slate-400">{codeMsg}</span>
                    </div>
                  </Sezione>
                </Corpo>
  );
}
