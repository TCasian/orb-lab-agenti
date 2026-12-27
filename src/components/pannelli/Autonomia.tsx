import { useEffect, useState } from 'react';
import { Corpo, Interruttore, Sezione, campo } from '../pannello';
import { useLab } from '../../lab/contesto';
import { mmss, useAdesso } from '../../lab/useAdesso';

/** Quando si sveglia da sola, e quanto spesso. */
export function Autonomia() {
  const { vita } = useLab();
  const s = vita.stato;
  const ora = useAdesso(Boolean(s.prossimo));
  const [pausa, setPausa] = useState(s.pausaMassima);
  useEffect(() => setPausa(s.pausaMassima), [s.pausaMassima]);
  return (
    <Corpo>
      <Sezione titolo="Vita autonoma" nota="Orb vive sul server: continua anche se chiudi questa pagina, finché Orb è acceso.">
        <Interruttore titolo="Si sveglia da solo" nota="Agisce anche se non le scrivi. Ogni risveglio usa almeno una richiesta." attivo={s.autonoma} onCambia={(v) => void vita.regola({ autonoma: v })} />
        {s.prossimo && !s.occupata && <p className="text-[13px] text-slate-400">Prossimo risveglio tra {mmss(Math.max(0, (s.prossimo - ora) / 1000))}{s.motivo ? `: ${s.motivo}` : ''}</p>}
      </Sezione>
      <Sezione titolo="Limiti">
        <label className="block space-y-2">
          <span className="flex justify-between"><span className="text-slate-100">Pausa più lunga che può scegliere</span><span className="tabular-nums text-slate-400">{pausa >= 60 ? `${Math.round(pausa / 60)} min` : `${pausa} s`}</span></span>
          <input type="range" min={30} max={1800} step={30} value={pausa} onChange={(e) => setPausa(Number(e.target.value))} onPointerUp={() => void vita.regola({ pausaMassima: pausa })} onKeyUp={() => void vita.regola({ pausaMassima: pausa })} className="w-full accent-sky-500" />
          <span className={`block text-[13px] ${pausa < 300 ? 'text-amber-300' : 'text-slate-400'}`}>Con questa pausa: fino a {Math.round(3600 / pausa)} risvegli l'ora. I modelli migliori ne reggono circa 60 al giorno, poi subentra uno più debole.</span>
        </label>
        <label className="flex items-center justify-between gap-4">
          <span><span className="block text-slate-100">Fermati dopo</span><span className="block text-[13px] text-slate-400">Numero di risvegli. 0 vuol dire senza limite.</span></span>
          <input type="number" min={0} max={500} value={s.maxRisvegli} onChange={(e) => void vita.regola({ maxRisvegli: Math.max(0, Number(e.target.value) || 0) })} className={`${campo} !w-20 text-right`} />
        </label>
      </Sezione>
    </Corpo>
  );
}
