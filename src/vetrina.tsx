import { useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Check, Play, RotateCcw, X } from 'lucide-react';
import './index.css';
import { Visione } from './components/pannelli/Registrazioni';
import { Sfera } from './components/Sfera';
import { monta, type Riga } from './lab/film';
import { LabContext, type Lab } from './lab/contesto';

/**
 * La demo che si apre senza installare niente: una registrazione vera della demo, da rivedere.
 * Non parla con nessun server. La prepara `npm run sito`.
 */
type Compito = { titolo: string; chi: string; cosa: string };
type Dati = { titolo: string; racconto: string; file: string; traguardo: string; compiti: Compito[]; righe: Riga[]; pagina: string; codice?: string };
const dati = JSON.parse(document.getElementById('dati')!.textContent!) as Dati;
window.fetch = async () => new Response(JSON.stringify({ righe: dati.righe, fino: 1, altro: false }), { headers: { 'Content-Type': 'application/json' } });

type Stato = 'aspetta' | 'al lavoro' | 'rimandato' | 'fatto';
/** A che punto è ogni compito, in quel momento del film: lo dicono gli eventi registrati. */
function statiA(film: number, eventi: ReturnType<typeof monta>['eventi']): Array<{ stato: Stato; giudizio: string }> {
  let aperto = true;
  return dati.compiti.map((c) => {
    const visti = eventi.filter((e) => e.film <= film), giudizi = visti.filter((e) => e.chi === 'Orb' && e.frase.includes(`«${c.titolo}» `)), ultimo = giudizi.at(-1)?.frase ?? '', fatto = / va bene\./.test(ultimo), prima = aperto; aperto = fatto;
    const giudizio = ultimo.replace(/^.*?» (non va ancora: |va bene\. )/, '').replace(/ (Ora tocca a|Lo sistema|Tocca di nuovo a).*$/, '');
    return { stato: fatto ? 'fatto' : ultimo ? 'rimandato' : prima ? 'al lavoro' : 'aspetta', giudizio };
  });
}

/** Dentro un'altra pagina non c'è spazio per titoli e scorrimenti: richiesta, compiti e film, tutto in una schermata. */
const DENTRO = window.self !== window.top;
const COLORE: Record<Stato, string> = { fatto: 'bg-emerald-500/20 text-emerald-100', rimandato: 'bg-red-500/25 text-red-100', 'al lavoro': 'bg-slate-700 text-slate-50', aspetta: 'bg-slate-800/60 text-slate-400' };
/** Una lezione scritta in markdown, resa pagina: titoli, elenchi, codice e paragrafi bastano. */
function inPagina(t: string) {
  if (/^\s*</.test(t)) return t;
  const e = (x: string) => x.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  const corpo = t.split(/(```[\s\S]*?```)/).map((p) => p.startsWith('```') ? `<pre>${p.replace(/^```\w*\n|```$/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;')}</pre>` : p.split('\n').map((r) => { const h = /^(#{1,3}) (.*)/.exec(r); return h ? `<h${h[1].length}>${e(h[2])}</h${h[1].length}>` : /^(\d+\.|-) /.test(r) ? `<p class="v">${e(r)}</p>` : r.trim() ? `<p>${e(r)}</p>` : ''; }).join('')).join('');
  return `<meta charset="utf-8"><style>body{font:18px/1.6 system-ui,sans-serif;color:#16202e;max-width:40rem;margin:0 auto;padding:2rem 1.5rem}h1,h2,h3{line-height:1.2}pre{background:#111a26;color:#e7edf5;padding:1rem;border-radius:.6rem;overflow:auto;font-size:16px}code{background:#e9eef5;padding:.1em .35em;border-radius:.3em}.v{padding-left:1rem;margin:.5rem 0}</style>${corpo}`;
}

/** Quello che hanno consegnato, sopra a tutto. */
const DIALOGO = (chiudi: () => void) => <div role="dialog" aria-modal="true" aria-label="La pagina fatta dagli agenti" onClick={(e) => { if (e.target === e.currentTarget) chiudi(); }} onKeyDown={(e) => { if (e.key === 'Escape') chiudi(); }} className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-3 sm:p-8"><div className="flex h-full w-full max-w-[720px] flex-col overflow-hidden rounded-2xl bg-white"><div className="flex items-center bg-slate-900 px-4 py-2"><b className="flex-1 font-semibold text-slate-50">{dati.file}</b><button type="button" autoFocus aria-label="Chiudi" onClick={() => chiudi()} className="rounded-lg p-2 text-slate-300 hover:bg-slate-800 cursor-pointer"><X className="h-5 w-5" /></button></div><iframe title="La pagina fatta dagli agenti" srcDoc={inPagina(dati.pagina)} sandbox="allow-scripts" className="w-full flex-1" /></div></div>;

function Vetrina() {
  const [film, setFilm] = useState(0), [apre, setApre] = useState(false), eventi = useMemo(() => monta(dati.righe).eventi, []), stati = statiA(film, eventi), finito = stati.every((s) => s.stato === 'fatto');
  const lab = { modelli: {}, avvisa: () => {}, progetti: {}, rooms: [], activeCharacter: { name: 'Orb', colorTheme: { primary: '#8fb4ff' } }, agentiVivi: [], vaultBooks: [], builtObjects: [], resetCameraKey: 0, inPagina: true, caps: {}, chats: [], vai: () => {} } as unknown as Lab;
  const dialogo = apre && DIALOGO(() => setApre(false));
  if (DENTRO) return (
    <LabContext.Provider value={lab}><div className="flex h-[100dvh] flex-col overflow-hidden bg-fondo font-sans text-slate-200">
      <div className="flex flex-col gap-2 px-3 pt-3 lg:flex-row lg:items-center lg:gap-4">
        <p className="min-w-0 flex-1 text-[15px] leading-snug text-slate-100 max-sm:line-clamp-2"><b className="text-[#ffd24a]">Tu:</b> {dati.traguardo}</p>
        <ol className="flex min-w-0 gap-1.5 overflow-x-auto [scrollbar-width:none]">{dati.compiti.map((c, i) => <li key={c.titolo} title={stati[i].giudizio} className={`shrink-0 rounded-full px-3 py-1.5 text-[13px] transition-colors duration-500 ${COLORE[stati[i].stato]}`}>{c.chi}: {stati[i].stato}</li>)}
          <li className="shrink-0"><button type="button" onClick={() => setApre(true)} className={`rounded-full px-3 py-1.5 text-[13px] font-semibold cursor-pointer ${finito ? 'bg-[#ffd24a] text-[#1a1605]' : 'bg-slate-800 text-slate-100 hover:bg-slate-700'}`}>Apri il risultato</button></li></ol>
      </div>
      <section aria-label="La registrazione" className="flex min-h-0 flex-1 flex-col pt-3"><Visione r={{ id: 'demo', nome: '' }} viva={false} onFilm={setFilm} /></section>
    </div>{dialogo}</LabContext.Provider>
  );
  return (
    <LabContext.Provider value={lab}>
      <div className="min-h-[100dvh] bg-fondo font-sans text-slate-200">
        <header className="mx-auto flex max-w-[1360px] items-center gap-3 px-5 py-4"><Sfera misura={24} /><span className="font-voce text-[21px] font-medium text-slate-50">Orb Lab</span><span className="flex-1" />{dati.codice && <a href={dati.codice} className="text-[15px] text-slate-300 underline-offset-4 hover:text-slate-50 hover:underline">Codice</a>}</header>
        <main className="mx-auto max-w-[1360px] px-5 pb-16">
          <div className="grid items-end gap-x-12 gap-y-4 pt-2 lg:grid-cols-[1.05fr_1fr]"><h1 className="font-voce text-[34px] font-medium leading-[1.1] text-slate-50 sm:text-[44px]">{dati.titolo}</h1>
          <p className="max-w-[62ch] text-[17px] leading-relaxed text-slate-300">L'obiettivo: «{dati.traguardo}» {dati.racconto}</p></div>
          <ol className="mt-6 grid gap-3 md:grid-cols-3">{dati.compiti.map((c, i) => { const s = stati[i]; return (
            <li key={c.titolo} className={`rounded-2xl p-4 transition-colors duration-500 ${s.stato === 'rimandato' ? 'bg-red-500/15' : s.stato === 'fatto' ? 'bg-emerald-500/15' : s.stato === 'al lavoro' ? 'bg-slate-800' : 'bg-slate-900'}`}>
              <div className="flex items-center gap-2.5"><span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-[13px] font-semibold ${s.stato === 'fatto' ? 'bg-emerald-400 text-slate-950' : s.stato === 'rimandato' ? 'bg-red-400 text-slate-950' : 'bg-slate-700 text-slate-100'}`}>{s.stato === 'fatto' ? <Check className="h-3.5 w-3.5" strokeWidth={3} aria-label="Fatto" /> : s.stato === 'rimandato' ? <RotateCcw className="h-3.5 w-3.5" strokeWidth={2.6} aria-label="Rimandato" /> : i + 1}</span><b className="font-semibold text-slate-50">{c.titolo}</b><span className="ml-auto text-sm text-slate-400">{c.chi}</span></div>
              <p className="mt-2 min-h-[2.8em] text-[15px] leading-snug text-slate-300">{s.giudizio || (s.stato === 'al lavoro' ? `${c.chi} ci sta lavorando.` : 'Parte quando il compito prima è controllato.')}</p>
            </li>); })}</ol>
          <section aria-label="La registrazione" className="mt-5 flex h-[min(760px,86dvh)] flex-col overflow-hidden rounded-3xl bg-slate-950/40 pt-3 max-lg:h-[92dvh]"><Visione r={{ id: 'demo', nome: '' }} viva={false} onFilm={setFilm} /></section>
          <div className="mt-6 flex flex-wrap items-center gap-4"><button type="button" onClick={() => setApre(true)} className={`inline-flex items-center gap-2 rounded-xl px-5 py-3 text-[16px] font-semibold cursor-pointer transition ${finito ? 'bg-[#ffd24a] text-[#1a1605]' : 'bg-slate-800 text-slate-100 hover:bg-slate-700'}`}><Play className="h-4 w-4 fill-current" aria-hidden />Apri quello che hanno fatto</button>
            <p className="max-w-[60ch] text-[15px] leading-relaxed text-slate-400">È una registrazione. Le parole dei modelli sono scritte prima, così si può provare senza chiavi; strumenti, file, recinto degli script e controllo sono quelli veri.</p></div>
          {finito && <iframe title="Quello che hanno consegnato" srcDoc={inPagina(dati.pagina)} sandbox="allow-scripts" className="mt-6 h-[640px] w-full rounded-2xl bg-white" />}
        </main>
        {dialogo}
      </div>
    </LabContext.Provider>
  );
}
createRoot(document.getElementById('root')!).render(<Vetrina />);
