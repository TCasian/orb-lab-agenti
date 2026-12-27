import { ArrowLeft } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useLab } from '../../lab/contesto';
import { manda, messaggio } from '../../lab/rete';
import { diSerie, voce } from '../../mondo/catalogo';
import { leggiModello, promptModello } from '../../mondo/modelli';
import { ricetta } from '../isola/arredi';
import { anteprima, miniature } from '../isola/miniature';
import { Bottone, campo, Corpo, Sezione } from '../pannello';

/** Cose che il programma aggiunge da sé sopra il modello: chi lo ridisegna deve lasciare il posto. */
const NOTE: Record<string, string> = {
  cavalletto: 'Il gioco aggiunge da solo il quadro dipinto: un rettangolo di 0.8 x 0.62 metri centrato in [0, 1.02, 0.09], appena inclinato indietro. Lascia lì una tela vuota.',
  systasks: 'Il gioco aggiunge da solo il foglio delle novità: un rettangolo di 1.16 x 0.84 metri centrato in [0, 1.11, 0.045], rivolto verso +z. Lascialo libero.',
  falo: 'Il gioco aggiunge da solo le fiamme al centro, da terra fino a 0.8 metri. Tu disegna legna, sassi e sedute.',
};

/** Creare o cambiare un modello: Orb scrive il prompt, un'AI qualsiasi risponde, qui si controlla e si mette. */
export function Officina({ tipo, onChiudi }: { tipo?: string; onChiudi: () => void }) {
  const { avvisa, faiMondo, isola, modelli, setPiazza, setRoomMode } = useLab();
  const v = tipo ? voce(tipo) : undefined, serie = diSerie(tipo), cambiato = Boolean(tipo && modelli[tipo]);
  const [nome, setNome] = useState(v?.nome ?? ''), [richiesta, setRichiesta] = useState(''), [risposta, setRisposta] = useState(''), [attesa, setAttesa] = useState(''), [inviato, setInviato] = useState('');
  const prompt = useMemo(() => promptModello({ nome: nome.trim(), richiesta, diSerie: serie, nota: tipo ? NOTE[tipo] : undefined, ...(tipo && v ? { attuale: { nome: v.nome, cosa: v.cosa, pezzi: ricetta(tipo), usi: modelli[tipo]?.usi, anima: modelli[tipo]?.anima } } : {}) }), [nome, richiesta, tipo, modelli]);
  const letto = useMemo(() => (risposta.trim() ? leggiModello(risposta) : null), [risposta]);
  const foto = useMemo(() => (letto?.bozza ? anteprima(letto.bozza.pezzi) : ''), [letto]), ora = useMemo(() => (tipo ? miniature([tipo])[tipo] : ''), [tipo, modelli]);
  const pronto = Boolean(tipo || nome.trim() || richiesta.trim());

  const copia = () => void navigator.clipboard.writeText(prompt).then(() => avvisa('Prompt copiato. Incollalo in una chat, poi porta qui la risposta.'), () => avvisa('Il browser non permette di copiare.', 'male'));
  const chiedi = async (a: string) => {
    setAttesa(a);
    try {
      const d = await manda<{ testo?: string; ponte?: boolean }>('/api/mondo/disegna', { a, prompt, nome: nome.trim(), tipo });
      if (d.testo !== undefined) setRisposta(d.testo); else setInviato(d.ponte ? `${a} ha ricevuto la richiesta. Il modello ${tipo ? "cambia sull'isola" : 'compare nel catalogo'} da solo appena risponde.` : `La richiesta è nella cassetta di ${a}. Se il suo ponte è acceso risponde da solo, altrimenti premi «Chiama ${a}» in Conversazione.`);
    } catch (e) { avvisa(messaggio(e), 'male'); }
    setAttesa('');
  };
  const usa = async () => {
    if (!(await faiMondo('modello', { testo: risposta, tipo, nome: tipo ? undefined : nome.trim() || undefined }))) return;
    onChiudi();
  };
  return (
    <Corpo>
      <div className="flex items-center gap-2"><button type="button" aria-label="Torna al catalogo" onClick={onChiudi} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100 cursor-pointer"><ArrowLeft className="h-4 w-4" /></button><h2 className="text-base font-semibold text-slate-100">{tipo ? `Cambia ${v?.nome}` : 'Un modello nuovo'}</h2></div>
      <Sezione titolo="Descrivilo" nota={tipo ? 'Il prompt contiene già il modello di adesso: di\' solo cosa vuoi diverso.' : 'Bastano due parole. Più dettagli dai, più gli somiglia.'}>
        {ora && <img src={ora} alt={`Com'è adesso: ${v?.nome}`} className="mx-auto h-28 w-28" />}
        {!tipo && <label className="block space-y-1.5 text-sm text-slate-400"><span>Nome</span><input value={nome} maxLength={40} placeholder="Mulino a vento" onChange={(e) => setNome(e.target.value)} className={campo} /></label>}
        <label className="block space-y-1.5 text-sm text-slate-400"><span>{tipo ? 'Cosa cambiare' : 'Com\'è fatto'}</span><textarea value={richiesta} rows={3} placeholder={tipo ? 'Più grande, in legno scuro, con dettagli in ottone' : 'Di pietra chiara, tetto rosso, pale bianche'} onChange={(e) => setRichiesta(e.target.value)} className={campo} /></label>
      </Sezione>
      <Sezione titolo="Chi lo disegna" nota="Con un Claude invitato fa tutto da sé. Con il prompt copiato puoi usare qualsiasi chat, anche gratuita.">
        <div className="flex flex-wrap gap-2">
          <Bottone tono="primario" disabled={!pronto} onClick={copia}>Copia il prompt</Bottone>
          {(isola.invitati ?? []).map((o) => <Bottone key={o.nome} disabled={!pronto || Boolean(attesa)} onClick={() => void chiedi(o.nome)}>Manda a {o.nome}</Bottone>)}
          <Bottone disabled={!pronto || Boolean(attesa)} onClick={() => void chiedi('orb')}>{attesa === 'orb' ? 'Sta disegnando' : 'Usa i modelli di Orb'}</Bottone>
        </div>
        {inviato && <p role="status" className="text-sm leading-relaxed text-slate-300">{inviato}</p>}
        <details className="text-sm text-slate-400"><summary className="cursor-pointer">Leggi il prompt</summary><pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap rounded-xl bg-slate-900/60 p-3 text-xs leading-relaxed">{prompt}</pre></details>
      </Sezione>
      <Sezione titolo="La risposta" nota="Incolla tutto quello che ti ha scritto: il modello lo trova Orb.">
        <textarea aria-label="Risposta dell'AI" value={risposta} rows={4} spellCheck={false} placeholder={'{"nome":"...","pezzi":[...]}'} onChange={(e) => setRisposta(e.target.value)} className={`${campo} font-mono !text-xs`} />
        {letto?.bozza && <div className="space-y-2"><img src={foto} alt="Anteprima del modello" className="mx-auto h-56 w-56" /><p className="text-center text-sm text-slate-300">{tipo ? v?.nome : nome.trim() || letto.bozza.nome}, {letto.bozza.pezzi.length} pezzi</p></div>}
        {Boolean(letto?.avvisi.length) && <ul className={`space-y-1 text-sm ${letto?.bozza ? 'text-slate-400' : 'text-red-300'}`}>{letto!.avvisi.slice(0, 5).map((x) => <li key={x}>{x}</li>)}</ul>}
        {letto?.bozza && <Bottone tono="primario" largo onClick={() => void usa()}>{tipo ? 'Usa questo aspetto' : 'Metti nel catalogo'}</Bottone>}
      </Sezione>
      {cambiato && <div className="flex flex-wrap gap-2">{!serie && <Bottone onClick={() => { setRoomMode('arrange'); setPiazza({ kind: tipo! }); onChiudi(); }}>Mettilo sull'isola</Bottone>}<Bottone tono="pericolo" onClick={() => void faiMondo('viaModello', { id: tipo }).then((ok) => ok && onChiudi())}>{serie ? "Torna all'originale" : "Elimina, anche dall'isola"}</Bottone></div>}
    </Corpo>
  );
}
