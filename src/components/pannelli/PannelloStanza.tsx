import { useState } from 'react';
import { useLab } from '../../lab/contesto';
import type { StageMode } from '../../lab/useCorpo';
import { Corpo, Pillole, Sezione, Sottoschede } from '../pannello';
import { CHARACTER_COLOR_PRESETS } from '../worldTypes';
import { Cantiere } from './Cantiere';
import { CorpoEVoce } from './CorpoEVoce';
import { Cronaca } from './Cronaca';
import { Luoghi } from './Luoghi';
import { Negozio } from './Negozio';
import { Oggetti } from './Oggetti';

/** Tutto ciò che si fa sull'isola senza camminarci: guardare, costruire, cambiare. */
export function PannelloStanza() {
  const { activeCharacter, activeRoom, builtObjects, setCharacters, setStageMode, stageMode } = useLab();
  const [scheda, setScheda] = useState<'vita' | 'costruisci' | 'luoghi' | 'corpo'>('vita');
  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-10 pt-5 lg:pt-7">
      <h1 className="mb-4 font-voce text-[28px] font-medium leading-tight text-slate-50">{scheda === 'vita' ? 'Sull\'isola' : scheda === 'corpo' ? 'Orb' : activeRoom.name}</h1>
      <Sottoschede etichetta="Isola" valore={scheda} onScegli={setScheda} voci={[['vita', 'Vita'], ['costruisci', 'Costruisci'], ['luoghi', 'Luoghi'], ['corpo', 'Orb']]} />
      {scheda === 'vita' ? <Cronaca /> : scheda === 'costruisci' ? <div className="space-y-5"><Cantiere /><Negozio />{builtObjects.length > 0 && <Oggetti />}</div> : scheda === 'luoghi' ? <Luoghi /> : (
        <div className="space-y-4"><Corpo>
          <Sezione titolo="Colore"><div className="flex flex-wrap gap-2" role="group" aria-label="Colore di Orb">{CHARACTER_COLOR_PRESETS.map((p) => <button key={p.id} type="button" title={p.name} aria-label={p.name} aria-pressed={activeCharacter.colorTheme.primary === p.primary} onClick={() => setCharacters((prev) => prev.map((c) => (c.id === activeCharacter.id ? { ...c, colorTheme: p } : c)))} className={`h-9 w-9 rounded-full border-2 cursor-pointer transition active:scale-90 ${activeCharacter.colorTheme.primary === p.primary ? 'border-slate-100' : 'border-transparent'}`} style={{ background: p.primary }} />)}</div></Sezione>
          <Sezione titolo="Come la guardi"><Pillole etichetta="Vista" valore={stageMode} onScegli={setStageMode} opzioni={[['room', "Sull'isola"], ['solo', 'Da vicino']] as Array<[StageMode, string]>} /></Sezione></Corpo><CorpoEVoce /></div>
      )}
    </div>
  );
}
