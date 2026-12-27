import { useLab } from '../../lab/contesto';
import type { Meteo, Ora } from '../../mondo/catalogo';
import { all_aperto, TINTE } from '../isola/stanze';
import { COLORE_DI, muriDi, PER_MURI, PER_TERRA, type Finitura } from '../../mondo/modelli';
import type { Stanza } from '../../mondo/regole';
import type { RoomThemeId } from '../worldTypes';
import { DiChi } from './Cantiere';
import { campo, Corpo, Bottone, Pillole, Sezione } from '../pannello';

const TEMI: Array<[RoomThemeId, string]> = [['classic', 'Azzurro'], ['sunrise', 'Terracotta'], ['ivory', 'Crema'], ['obsidian', 'Grigio'], ['amethyst', 'Lilla'], ['emerald', 'Verde']];
const NOMI: Record<string, string> = { intonaco: 'Intonaco', mattoni: 'Mattoni', legno: 'Legno', pietra: 'Pietra', carta: 'Carta da parati', ceramica: 'Piastrelle', tappeto: 'Moquette', erba: 'Erba', sabbia: 'Sabbia', terriccio: 'Terra' };
/** Di che cosa sono fatti muri e pavimento, e di che colore. */
function Finiture({ nome, materie, ora, base, onScegli }: { nome: string; materie: string[]; ora: Finitura; base?: string; onScegli: (f: Finitura) => void }) {
  return (
    <div className="space-y-1.5"><p className="text-sm text-slate-400">{nome}</p>
      <div className="flex flex-wrap items-center gap-1.5">
        {materie.map((m) => <button key={m} type="button" aria-pressed={ora.m === m} onClick={() => onScegli({ m, c: COLORE_DI[m] })} className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-sm cursor-pointer transition ${ora.m === m ? 'border-slate-100 text-slate-50' : 'border-slate-700 text-slate-300 hover:border-slate-500'}`}><i className="h-3 w-3 rounded-full" style={{ background: COLORE_DI[m] }} />{NOMI[m]}</button>)}
        <input type="color" aria-label={`Colore: ${nome.toLowerCase()}`} title="Colore" value={ora.c ?? base ?? '#cccccc'} onChange={(e) => onScegli({ ...ora, c: e.target.value })} className="h-8 w-10 cursor-pointer rounded-lg border border-slate-700 bg-transparent p-0.5" />
      </div>
    </div>
  );
}
/** I luoghi dell'isola, quelli nuovi, il cielo. */
export function Luoghi() {
  const { activeRoom, faiMondo, isola, regolaIsola, setRooms } = useLab(), s = activeRoom as unknown as Stanza;
  const cambia = (campi: object) => setRooms((prev) => prev.map((r) => (r.id === activeRoom.id ? { ...r, ...campi } : r)));
  return (
    <Corpo>
      <Sezione titolo="Questo luogo">
        <input aria-label="Nome del luogo" value={activeRoom.name} maxLength={30} onChange={(e) => cambia({ name: e.target.value })} className={campo} />
        {!all_aperto(s) && <DiChi valore={s.di ?? ''} onCambia={(chi) => void faiMondo('assegna', { id: activeRoom.id, chi })} />}
        {!all_aperto(s) && <div className="flex flex-wrap gap-2" role="group" aria-label="Stile della stanza">{TEMI.map(([id, n]) => <button key={id} type="button" title={n} aria-label={n} aria-pressed={activeRoom.theme === id} onClick={() => cambia({ theme: id, muri: null, pavimento: null })} className={`h-9 w-9 rounded-full border-2 cursor-pointer transition active:scale-90 ${activeRoom.theme === id ? 'border-slate-100' : 'border-transparent'}`} style={{ background: TINTE[id].muro }} />)}</div>}
        {!all_aperto(s) && <Finiture nome="Muri" materie={PER_MURI} ora={muriDi(s)} base={TINTE[activeRoom.theme]?.muro} onScegli={(muri) => cambia({ muri })} />}
        <Finiture nome="Pavimento" materie={PER_TERRA} ora={s.pavimento ?? {}} base={TINTE[activeRoom.theme]?.terra} onScegli={(pavimento) => cambia({ pavimento })} />
        {!all_aperto(s) && <Pillole etichetta="Finestre per ogni muro che dà fuori" valore={String(s.finestre ?? 'serie')} onScegli={(f) => cambia({ finestre: f === 'serie' ? null : Number(f) })} opzioni={[['serie', 'Di serie'], ['0', 'Nessuna'], ['1', 'Una'], ['2', 'Due'], ['3', 'Tre']] as Array<[string, string]>} />}
        <div className="flex flex-wrap gap-2"><Bottone tono="pericolo" onClick={() => void faiMondo('demolisci', { cosa: 'dentro', id: activeRoom.id })}>Svuota</Bottone><Bottone tono="pericolo" onClick={() => void faiMondo('demolisci', { cosa: 'stanza', id: activeRoom.id })}>Demolisci il luogo</Bottone></div>
      </Sezione>
      <Sezione titolo="Cielo">
        <Pillole etichetta="Ora" valore={isola.ora} onScegli={(ora) => void regolaIsola({ ora })} opzioni={[['vera', 'Ora vera'], ['alba', 'Alba'], ['giorno', 'Giorno'], ['tramonto', 'Tramonto'], ['notte', 'Notte']] as Array<[Ora, string]>} />
        <Pillole etichetta="Tempo, poi cambia da solo" valore={isola.meteo} onScegli={(meteo) => void regolaIsola({ meteo })} opzioni={[['sereno', 'Sereno'], ['nuvoloso', 'Nuvole'], ['pioggia', 'Pioggia'], ['temporale', 'Temporale'], ['nebbia', 'Nebbia'], ['neve', 'Neve']] as Array<[Meteo, string]>} />
      </Sezione>
      <Sezione titolo="Ricominciare" nota="Demolendo tutto resta un prato vuoto. Chi ci abita rimane, e le demolizioni si possono annullare, una alla volta.">
        <div className="flex flex-wrap gap-2"><Bottone tono="pericolo" onClick={() => { if (confirm("Demolire tutta l'isola? Puoi annullare subito dopo.")) void faiMondo('demolisci', { cosa: 'tutto' }); }}>Demolisci tutto</Bottone><Bottone onClick={() => void faiMondo('annulla')}>Annulla l'ultima demolizione</Bottone></div>
      </Sezione>
    </Corpo>
  );
}
