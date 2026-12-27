import { useLab } from '../../lab/contesto';
import { coloreOspite } from '../../mondo/catalogo';
import { Bottone, Sezione, Vuoto } from '../pannello';

/** Chi è invitato, in due righe: tutto il resto si fa in Agenti. */
export function Ospiti() {
  const { isola, vai } = useLab(), l = isola.invitati ?? [];
  return (
    <Sezione titolo="Claude invitati" azione={<Bottone onClick={() => vai('agenti')}>Gestisci</Bottone>}>
      {l.length ? <ul className="space-y-2">{l.map((o) => <li key={o.nome} className="flex items-center gap-2.5 text-[15px]"><i className="h-3 w-3 shrink-0 rounded-full" style={{ background: coloreOspite(o.nome) }} /><span className="text-slate-100">{o.nome}</span><span className="ml-auto text-sm text-slate-400">{o.posta ? `${o.posta} da leggere, ` : ''}{o.indietro ? 'ponte da aggiornare' : o.ponte ? 'risponde da solo' : o.dorme ?? 'ponte spento'}</span></li>)}</ul> : <Vuoto>Nessuno in questo progetto. Si aggiungono da Agenti.</Vuoto>}
    </Sezione>
  );
}
