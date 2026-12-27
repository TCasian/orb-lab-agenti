import { useEffect, useRef, useState } from 'react';
import { FolderUp, Loader2, Trash2 } from 'lucide-react';
import { useLab } from '../../lab/contesto';
import { dividi, pronta, scelte, trascinate, type Voce } from '../../lab/cartelle';
import { leggi, manda, messaggio } from '../../lab/rete';
import { Bottone, Icona, Pagina } from '../pannello';

type Abilita = { id: string; nome: string; descrizione: string; accesa: boolean; file: number; peso: number; avviso?: string };
const peso = (n: number) => (n > 1e6 ? `${(n / 1e6).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(n / 1000))} KB`);

/** Trascini una cartella con le istruzioni per fare bene una cosa, e gli agenti la sanno fare. */
export function AbilitaPannello() {
  const { avvisa, progetti, setViewer } = useLab(), [lista, setLista] = useState<Abilita[] | null>(null), [sopra, setSopra] = useState(false), [carica, setCarica] = useState(''), [via, setVia] = useState<string | null>(null), input = useRef<HTMLInputElement>(null);
  useEffect(() => { leggi<{ abilita: Abilita[] }>('/api/abilita').then((d) => setLista(d.abilita)).catch((e) => avvisa(messaggio(e), 'male')); }, [progetti.elenco.attivo]);
  const fai = async (azione: string, x: object = {}) => { const d = await manda<{ abilita: Abilita[]; nuova?: Abilita }>('/api/abilita', { azione, ...x }); setLista(d.abilita); return d.nuova; }, prova = (azione: string, x: object) => fai(azione, x).catch((e) => { avvisa(messaggio(e), 'male'); return undefined; });
  const metti = async (attesa: Promise<Voce[]> | Voce[]) => {
    setCarica('Leggo la cartella…');
    try {
      const gruppi = dividi(await attesa); if (!gruppi.length) throw new Error('Trascina una cartella, non un file solo.'); if (gruppi.length > 12) throw new Error(`Qui dentro ci sono ${gruppi.length} abilità: trascina solo quelle che ti servono.`);
      for (const g of gruppi) { setCarica(`Preparo ${g.nome}…`); const { file, saltati } = await pronta(g.voci), a = await fai('metti', { nome: g.nome, file }); if (a) avvisa(`${a.nome} è pronta${saltati ? `. ${saltati} file troppo grandi lasciati fuori` : ''}.`); }
    } catch (e) { avvisa(messaggio(e), 'male'); } finally { setCarica(''); }
  };
  return (
    <Pagina larga titolo="Abilità" nota="Istruzioni pronte per fare bene una cosa. Le accendi qui, poi in chat dici: usa questa per…">
      <div onDragOver={(e) => { e.preventDefault(); setSopra(true); }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setSopra(false); }} onDrop={(e) => { e.preventDefault(); setSopra(false); void metti(trascinate(e.dataTransfer)); }}
        className={`mb-8 flex flex-col items-center gap-3 rounded-3xl border-2 border-dashed px-6 py-10 text-center transition-colors ${sopra ? 'border-sky-500 bg-sky-500/8' : 'border-slate-700'}`}>
        {carica ? <Loader2 className="h-7 w-7 animate-spin text-slate-300" aria-hidden /> : <FolderUp className="h-7 w-7 text-slate-300" strokeWidth={1.6} aria-hidden />}
        <p className="text-[17px] text-slate-100" aria-live="polite">{carica || (sopra ? 'Lasciala qui' : 'Trascina qui la cartella di un\'abilità')}</p>
        {!carica && <><p className="max-w-[46ch] text-sm text-slate-400">Va bene anche un repository intero: prendo solo le parti con un file SKILL.md.</p><Bottone onClick={() => input.current?.click()}>Scegli una cartella</Bottone></>}
        <input ref={input} type="file" hidden multiple {...({ webkitdirectory: '' } as object)} onChange={(e) => { if (e.target.files?.length) void metti(scelte(e.target.files)); e.target.value = ''; }} />
      </div>
      <ul className="divide-y divide-slate-800">{lista?.map((a) => (
        <li key={a.id} className="flex items-start gap-4 py-5">
          <div className={`min-w-0 flex-1 transition-opacity ${a.accesa ? '' : 'opacity-60'}`}>
            <button type="button" onClick={() => setViewer(`abilita/${a.id}/SKILL.md`)} className="text-left text-[17px] font-semibold text-slate-50 underline-offset-4 hover:underline cursor-pointer">{a.nome}</button>
            <p className="mt-1 max-w-[72ch] text-[15px] leading-relaxed text-slate-300">{a.descrizione}</p>
            {a.avviso && <p className="mt-2 max-w-[72ch] text-sm leading-relaxed text-amber-300/90">{a.avviso}</p>}
            <p className="mt-2 text-sm text-slate-500">{a.accesa ? `In chat scrivi: usa ${a.nome} per…` : 'Spenta: nessuno la vede.'} · {a.file} file, {peso(a.peso)}</p>
            {via === a.id && <p className="entra mt-3 flex flex-wrap items-center gap-2 text-sm text-slate-200">La tolgo da questo progetto? La tua cartella resta dov'è.<Bottone tono="pericolo" onClick={() => { setVia(null); void prova('togli', { id: a.id }); }}>Togli</Bottone><Bottone onClick={() => setVia(null)}>Tienila</Bottone></p>}
          </div>
          <button type="button" role="switch" aria-checked={a.accesa} aria-label={`${a.nome} ${a.accesa ? 'accesa' : 'spenta'}`} onClick={() => void prova('accendi', { id: a.id, accesa: !a.accesa })} className={`mt-0.5 h-7 w-12 shrink-0 rounded-full p-1 transition-colors cursor-pointer ${a.accesa ? 'bg-sky-500' : 'bg-slate-700'}`}><i className={`block h-5 w-5 rounded-full bg-white transition-transform ${a.accesa ? 'translate-x-5' : ''}`} /></button>
          <Icona nome={`Togli ${a.nome}`} onClick={() => setVia(a.id)}><Trash2 /></Icona>
        </li>))}</ul>
    </Pagina>
  );
}
