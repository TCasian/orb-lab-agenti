import { useLab } from '../lab/contesto';
import type { SezioneImpostazioni } from '../lab/tipi';
import type { Tema } from '../lab/useTema';
import { VOCI_ALTRE } from './Laterale';
import { Corpo, Pagina, Pillole, Sezione } from './pannello';
import { Accessi } from './pannelli/Accessi';
import { Autonomia } from './pannelli/Autonomia';
import { Carattere } from './pannelli/Carattere';
import { Cervello } from './pannelli/Cervello';
import { CompitiPannello } from './pannelli/CompitiPannello';
import { Diario } from './pannelli/Diario';
import { Memoria } from './pannelli/Memoria';
import { Codice } from './pannelli/Codice';
import { Esperimento } from './pannelli/Esperimento';
import { Permessi } from './pannelli/Permessi';
import { Sistema } from './pannelli/Sistema';

export const SEZIONI: Array<[SezioneImpostazioni, string]> = [['aspetto', 'Aspetto'], ['cervello', 'Cervello'], ['autonomia', 'Autonomia'], ['permessi', 'Permessi'], ['carattere', 'Carattere'], ['esperimento', 'Esperimento'], ['codice', 'Codice'], ['sistema', 'Sistema']];

/** Tutto ciò che si tocca di rado, per argomento. */
const GRUPPI: Array<[string, Array<SezioneImpostazioni | 'memoria' | 'compiti' | 'accessi' | 'diario'>]> = [
  ['Orb', ['cervello', 'autonomia', 'carattere', 'memoria', 'compiti']], ['Cosa può fare', ['permessi', 'accessi']], ['Registro', ['diario', 'sistema']], ['Questa app', ['aspetto', 'codice', 'esperimento']],
];
const PAGINE = ['memoria', 'compiti', 'accessi', 'diario'] as const;
export function Impostazioni() {
  const { sezione, vai, vista } = useLab(), aperta = (PAGINE as readonly string[]).includes(vista) ? vista : sezione;
  const nome = (id: string) => SEZIONI.find(([s]) => s === id)?.[1] ?? VOCI_ALTRE.find(([v]) => v === id)?.[1] ?? id;
  return (
    <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
      <nav aria-label="Impostazioni" className="flex shrink-0 gap-1 overflow-x-auto border-slate-800 px-3 pb-2 [scrollbar-width:none] lg:w-[212px] lg:flex-col lg:gap-0 lg:overflow-y-auto lg:border-r lg:px-2.5 lg:py-12">
        {GRUPPI.map(([g, voci]) => <div key={g} className="flex shrink-0 gap-1 lg:mb-5 lg:block"><p className="hidden px-3 pb-1.5 text-[13px] text-slate-500 lg:block">{g}</p>
          {voci.map((v) => <button key={v} type="button" aria-current={aperta === v ? 'page' : undefined} onClick={() => ((PAGINE as readonly string[]).includes(v) ? vai(v as 'memoria') : vai('impostazioni', v as SezioneImpostazioni))} className={`shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-left text-[15px] transition-colors cursor-pointer lg:block lg:w-full ${aperta === v ? 'bg-slate-800 font-medium text-slate-50' : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-100'}`}>{nome(v)}</button>)}</div>)}
      </nav>
      {vista === 'diario' ? <Diario /> : vista === 'memoria' ? <Pagina titolo="Ricordi" nota="Quello che Orb tiene a mente per te. Puoi correggerla, o dirle tu cosa ricordare."><Memoria /></Pagina>
        : vista === 'accessi' ? <Pagina titolo="Accessi" nota="Gli account e le chiavi che Orb può usare. Le password non le vede mai."><Accessi /></Pagina>
        : vista === 'compiti' ? <Pagina titolo="Compiti per te" nota="Scrivi un obiettivo tuo: Orb lo divide in passi piccoli e ti segue."><CompitiPannello /></Pagina>
        : <Pagina titolo={nome(sezione)}><Contenuto /></Pagina>}
    </div>
  );
}

function Contenuto() {
  const { sezione, setTema, tema } = useLab();
  return (
    <>
      {sezione === 'aspetto' ? (
        <Corpo><Sezione titolo="Tema" nota="Vale solo per questo dispositivo."><Pillole etichetta="Colori" valore={tema} onScegli={setTema} opzioni={[['sistema', 'Come il computer'], ['chiaro', 'Chiaro'], ['scuro', 'Scuro']] as Array<[Tema, string]>} /></Sezione></Corpo>
      ) : sezione === 'cervello' ? <Cervello /> : sezione === 'autonomia' ? <Autonomia /> : sezione === 'permessi' ? <Permessi /> : sezione === 'carattere' ? <Carattere /> : sezione === 'esperimento' ? <Esperimento /> : sezione === 'codice' ? <Codice /> : <Sistema />}
    </>
  );
}
