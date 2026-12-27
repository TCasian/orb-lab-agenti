import type { OrbHandPose, OrbMood, OrbMouthMode } from '../OrbMascot';
import { Bottone, Corpo, Pillole, Sezione, campo } from '../pannello';
import { useLab } from '../../lab/contesto';
import { HAND_POSE_OPTIONS, MOOD_OPTIONS } from '../../lab/costanti';
import type { SpeedOption } from '../../lab/useCorpo';

/** Espressione, gesti e voce di Orb. */
export function CorpoEVoce() {
  const { dispatchPhysicalAction, handPose, handleCreatePhysicalFolder, handleObsidianAction, handleReadFilePieceByPiece, handleWritePhysicalFile, ascolta, italianVoices, mood, mouth, setHandPose, setMood, setMouth, setSpeed, setVoicePitch, setVoiceRate, setVoiceURI, speed, voicePitch, voiceRate, voiceURI, voices } = useLab();
  return (
    <Corpo>
                  <Sezione titolo="Espressione">
                    <Pillole etichetta="Umore" valore={mood} onScegli={setMood} opzioni={MOOD_OPTIONS.map((m) => [m.id, m.label] as [OrbMood, string])} />
                    <Pillole etichetta="Mani" valore={handPose} onScegli={setHandPose} opzioni={HAND_POSE_OPTIONS.map((h) => [h.id, h.label] as [OrbHandPose, string])} />
                    <Pillole etichetta="Bocca" valore={mouth} onScegli={setMouth} opzioni={[['none', 'Neutra'], ['smile', 'Sorriso'], ['talk', 'Parla'], ['happy', 'Felice']] as Array<[OrbMouthMode, string]>} />
                    <Pillole etichetta="Velocità delle animazioni" valore={speed} onScegli={setSpeed} opzioni={[[0.7, 'Lenta'], [1, 'Normale'], [1.4, 'Veloce']] as Array<[SpeedOption, string]>} />
                  </Sezione>
                  <Sezione titolo="Gesti" nota="Solo animazioni: non usano il cervello.">
                    <div className="grid grid-cols-2 gap-2">
                      <Bottone onClick={() => dispatchPhysicalAction('write', { targetKind: 'desk', durationMs: 3600, label: 'Usa Terminale PC', notice: 'PC: SCRIVE', mood: 'energetic', handPose: 'grip', mouth: 'talk' })}>Usa il PC</Bottone><Bottone onClick={handleCreatePhysicalFolder}>Crea cartella</Bottone>
                      <Bottone onClick={() => handleWritePhysicalFile('day')}>Scrivi un libro</Bottone><Bottone onClick={() => handleReadFilePieceByPiece()}>Sfoglia un libro</Bottone>
                      <Bottone onClick={() => handleObsidianAction('write')}>Scrivi nel vault</Bottone><Bottone onClick={() => handleObsidianAction('read')}>Sfoglia il vault</Bottone>
                    </div>
                  </Sezione>
                  <Sezione titolo="Voce" azione={<Bottone onClick={() => ascolta('Ciao Architetto! Sono qui, nella mia stanza. Che cosa facciamo oggi?')}>Prova</Bottone>}>
                    <p className="text-[13px] leading-relaxed text-slate-400">Nessuno parla da solo: premi l'altoparlante sotto a un messaggio. Gli altri usano la stessa voce, ognuno con un tono suo.</p>
                    <select aria-label="Voce" value={voiceURI} onChange={(e) => setVoiceURI(e.target.value)} className={campo}><option value="">Automatica ({italianVoices[0]?.name ?? 'nessuna voce italiana'})</option>{(italianVoices.length ? italianVoices : voices).map((v) => <option key={v.voiceURI} value={v.voiceURI}>{v.name}</option>)}</select>
                    <label className="block text-[13px] text-slate-400"><span className="flex justify-between"><span>Velocità</span><span className="tabular-nums text-slate-300">{voiceRate.toFixed(2)}×</span></span><input type="range" min={0.7} max={2} step={0.05} value={voiceRate} onChange={(e) => setVoiceRate(Number(e.target.value))} className="w-full accent-sky-500" /></label>
                    <label className="block text-[13px] text-slate-400">Tono di Orb<input type="range" min={0.5} max={1.8} step={0.05} value={voicePitch} onChange={(e) => setVoicePitch(Number(e.target.value))} className="w-full accent-sky-500" /></label>
                  </Sezione>
                </Corpo>
  );
}
