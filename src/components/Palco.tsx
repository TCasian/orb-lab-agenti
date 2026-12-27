import { PanelRightClose } from 'lucide-react';
import { BrowserLive } from './BrowserLive';
import { Icona } from './pannello';
import { OrbMascot } from './OrbMascot';
import { Isola } from './isola/Isola';
import { useLab } from '../lab/contesto';
import type { BackdropMode, SizeOption } from '../lab/useCorpo';

/** La parte grande della pagina: l'isola, la mascotte o il browser. */
export function Palco({ accanto, onChiudi }: { accanto: boolean; onChiudi: () => void }) {
  const { activeCharacter, autoSpin, backdrop, buildFullscreen, controllaBrowser, handPose, live, liveView, mood, mouth, rotation, setAutoSpin, setBackdrop, setLiveView, setRotation, setSize, size, speed, stageMode, toccaBrowser, progetti } = useLab();
  const stageSurfaceClass =
    backdrop === 'dark' ? 'bg-[#1f1e1b] text-slate-100' : backdrop === 'transparent' ? 'checker-transparent text-slate-100' : 'bg-white text-[#1f1e1b]';

  return (
        <section aria-label="L'isola di Orb" className={`flex min-h-0 min-w-0 flex-col gap-2 p-2.5 ${accanto ? 'w-[42%] max-w-[760px] shrink-0 pl-0' : 'flex-1'}`}>
          {liveView === 'full' && <BrowserLive live={live} big onClose={onChiudi} onControllo={controllaBrowser} onTocca={toccaBrowser} />}
          <div className={`relative ${liveView === 'full' ? 'hidden' : 'flex-1'} min-h-[220px] overflow-hidden rounded-3xl border border-slate-800 bg-slate-900`}>
            {accanto && <Icona nome="Nascondi l'isola" onClick={onChiudi} className="vetro absolute left-3 top-3 z-30 !text-slate-200"><PanelRightClose /></Icona>}
            {liveView === 'pip' && (
              <div className="absolute bottom-3 left-3 right-3 z-40 sm:left-auto sm:w-[58%] sm:min-w-[300px]">
                <BrowserLive live={live} onClose={() => setLiveView('off')} onExpand={() => setLiveView('full')} onControllo={controllaBrowser} onTocca={toccaBrowser} />
              </div>
            )}

            {!progetti.conIsola ? null : stageMode === 'room' && !buildFullscreen ? (
              <Isola accanto={accanto} />
            ) : stageMode === 'solo' ? (
              <div className={`w-full h-full flex flex-col items-center justify-center gap-4 p-6 ${stageSurfaceClass}`}>
                <OrbMascot
                  size={size}
                  mood={mood}
                  mouth={mouth}
                  handPose={handPose}
                  speed={speed}
                  colorTheme={activeCharacter.colorTheme}
                  yaw={rotation.yaw}
                  pitch={rotation.pitch}
                  roll={rotation.roll}
                  interactive
                  onRotateChange={setRotation}
                />
                <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
                  <span className="font-semibold">{activeCharacter.name}</span>
                  <button
                    type="button"
                    onClick={() => setAutoSpin((s) => !s)}
                    className={`px-2.5 py-1 rounded-lg border cursor-pointer ${autoSpin ? 'border-sky-500 bg-sky-500/15 text-sky-300' : 'border-slate-700 text-slate-300'}`}
                  >
                    {autoSpin ? 'Rotazione attiva' : 'Ruota auto'}
                  </button>
                  {(['dark', 'transparent', 'light'] as BackdropMode[]).map((bg) => (
                    <button
                      key={bg}
                      type="button"
                      onClick={() => setBackdrop(bg)}
                      className={`px-2.5 py-1 rounded-lg border cursor-pointer ${backdrop === bg ? 'border-sky-500 text-sky-300' : 'border-slate-700 opacity-75'}`}
                    >
                      {bg === 'dark' ? 'Scuro' : bg === 'transparent' ? 'Griglia' : 'Chiaro'}
                    </button>
                  ))}
                  {([140, 240, 320] as SizeOption[]).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setSize(sz)}
                      className={`px-2 py-1 rounded-lg border tabular-nums cursor-pointer ${size === sz ? 'border-sky-500 text-sky-300' : 'border-slate-700 opacity-75'}`}
                    >
                      {sz}px
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </section>
  );
}
