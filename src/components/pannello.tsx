import { useId, type ReactNode } from 'react';

/** I mattoni dell'interfaccia: tutto passa da qui, così resta coerente. */

export const campo = 'w-full rounded-xl border border-slate-700 bg-campo px-3.5 py-2.5 text-[15px] text-slate-100 placeholder:text-slate-500 transition-[border-color,box-shadow] focus:border-sky-500 focus:outline-none focus:ring-3 focus:ring-sky-500/15 disabled:opacity-50';

/** Una pagina: titolo grande, una riga che dice a cosa serve, contenuto in una colonna che si legge bene. */
export function Pagina({ titolo, nota, azione, larga, children }: { titolo: string; nota?: ReactNode; azione?: ReactNode; larga?: boolean; children: ReactNode }) {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className={`entra mx-auto w-full px-5 pb-16 pt-2 sm:px-8 sm:pt-12 ${larga ? 'max-w-[980px]' : 'max-w-[740px]'}`}>
        <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0 max-w-[56ch]">
            <h1 className="font-voce text-[34px] font-medium leading-tight tracking-[-0.01em] text-slate-50">{titolo}</h1>
            {nota && <p className="mt-1.5 text-[15px] leading-relaxed text-slate-400">{nota}</p>}
          </div>
          {azione}
        </header>
        {children}
      </div>
    </div>
  );
}

export function Corpo({ children }: { children: ReactNode }) {
  return <div className="space-y-4 text-[15px] text-slate-300">{children}</div>;
}

export function Sezione({ titolo, nota, azione, children }: { titolo: string; nota?: ReactNode; azione?: ReactNode; children?: ReactNode }) {
  return (
    <section className="space-y-4 rounded-2xl border border-slate-800 bg-piano p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-slate-100">{titolo}</h2>
          {nota && <p className="mt-1 text-sm leading-relaxed text-slate-400">{nota}</p>}
        </div>
        {azione && <div className="shrink-0">{azione}</div>}
      </div>
      {children}
    </section>
  );
}

const TONI = {
  primario: 'bg-slate-100 font-medium text-slate-950 hover:bg-slate-50',
  normale: 'border border-slate-700 text-slate-200 hover:border-slate-600 hover:bg-slate-800',
  pericolo: 'border border-slate-700 text-red-300 hover:border-red-500/60 hover:bg-red-500/10',
} as const;

export function Bottone({ tono = 'normale', largo, className = '', ...resto }: { tono?: keyof typeof TONI; largo?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" {...resto} className={`rounded-xl px-3.5 py-2 text-sm transition-[background-color,border-color,transform] duration-150 active:scale-[.98] cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 ${TONI[tono]} ${largo ? 'w-full' : ''} ${className}`} />;
}

/** Un pulsante fatto solo di icona: il nome lo dice al passaggio e ai lettori di schermo. */
export function Icona({ nome, attiva, className = '', children, ...resto }: { nome: string; attiva?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" title={nome} aria-label={nome} {...resto} className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 [&_svg]:h-[18px] [&_svg]:w-[18px] ${attiva ? 'bg-slate-800 text-slate-50' : 'text-slate-400 hover:bg-slate-800 hover:text-slate-100'} ${className}`}>{children}</button>;
}

export function Interruttore({ titolo, nota, attivo, onCambia, disabilitato }: { titolo: string; nota?: ReactNode; attivo: boolean; onCambia: (v: boolean) => void; disabilitato?: boolean }) {
  const id = useId();
  return (
    <div className={`flex items-center justify-between gap-6 py-1 ${disabilitato ? 'opacity-45' : ''}`}>
      <div className="min-w-0">
        <span id={id} className="block text-slate-100">{titolo}</span>
        {nota && <span className="mt-0.5 block text-sm leading-snug text-slate-400">{nota}</span>}
      </div>
      <button type="button" role="switch" aria-checked={attivo} aria-labelledby={id} disabled={disabilitato} onClick={() => onCambia(!attivo)}
        className={`relative h-[26px] w-11 shrink-0 rounded-full transition-colors duration-200 cursor-pointer disabled:cursor-not-allowed ${attivo ? 'bg-sky-500' : 'bg-slate-600'}`}>
        <span className={`absolute left-[3px] top-[3px] h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200 ease-morbido ${attivo ? 'translate-x-[18px]' : ''}`} />
      </button>
    </div>
  );
}

/** Scelta singola fra poche opzioni, con una riga che dice cosa comporta. */
export function Scelta<T extends string>({ etichetta, valore, opzioni, onScegli, colonne = 1, disabilitato }: { etichetta: string; valore: T; opzioni: Array<{ id: T; nome: string; nota?: string; spenta?: boolean }>; onScegli: (id: T) => void; colonne?: 1 | 2; disabilitato?: boolean }) {
  return (
    <div role="radiogroup" aria-label={etichetta} className={`grid gap-2 ${colonne === 2 ? 'sm:grid-cols-2' : ''}`}>
      {opzioni.map((o) => (
        <button key={o.id} type="button" role="radio" aria-checked={valore === o.id} disabled={disabilitato || o.spenta} onClick={() => onScegli(o.id)}
          className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-left transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-45 ${valore === o.id ? 'border-sky-500 bg-sky-500/8' : 'border-slate-700 hover:border-slate-600 hover:bg-slate-800/50'}`}>
          <span aria-hidden className={`mt-1 h-4 w-4 shrink-0 rounded-full border-[1.5px] transition-[border-width] ${valore === o.id ? 'border-[5px] border-sky-500' : 'border-slate-500'}`} />
          <span className="min-w-0"><span className="block font-medium text-slate-100">{o.nome}</span>{o.nota && <span className="mt-0.5 block text-sm leading-snug text-slate-400">{o.nota}</span>}</span>
        </button>
      ))}
    </div>
  );
}

/** Pillole piccole, per scelte rapide come umore o ora del giorno. */
export function Pillole<T extends string | number>({ etichetta, valore, opzioni, onScegli }: { etichetta: string; valore: T; opzioni: Array<[T, string]>; onScegli: (id: T) => void }) {
  return (
    <div className="space-y-2">
      <span className="block text-sm text-slate-400">{etichetta}</span>
      <div role="radiogroup" aria-label={etichetta} className="flex flex-wrap gap-1.5">
        {opzioni.map(([id, nome]) => (
          <button key={String(id)} type="button" role="radio" aria-checked={valore === id} onClick={() => onScegli(id)}
            className={`rounded-full border px-3.5 py-1.5 text-sm transition-colors cursor-pointer ${valore === id ? 'border-slate-100 bg-slate-100 text-slate-950' : 'border-slate-700 text-slate-300 hover:border-slate-600 hover:bg-slate-800'}`}>{nome}</button>
        ))}
      </div>
    </div>
  );
}

/** Le voci di secondo livello di una pagina. */
export function Sottoschede<T extends string>({ valore, voci, onScegli, etichetta }: { valore: T; voci: Array<[T, string]>; onScegli: (id: T) => void; etichetta: string }) {
  return (
    <div role="tablist" aria-label={etichetta} className="-mx-1 mb-5 flex gap-1 overflow-x-auto p-1 [scrollbar-width:none] sm:flex-wrap [&::-webkit-scrollbar]:hidden">
      {voci.map(([id, nome]) => (
        <button key={id} type="button" role="tab" aria-selected={valore === id} onClick={() => onScegli(id)}
          className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm transition-colors cursor-pointer ${valore === id ? 'bg-slate-800 font-medium text-slate-50' : 'text-slate-400 hover:text-slate-100'}`}>{nome}</button>
      ))}
    </div>
  );
}

export function Vuoto({ children }: { children: ReactNode }) {
  return <p className="py-3 text-[15px] leading-relaxed text-slate-500">{children}</p>;
}
