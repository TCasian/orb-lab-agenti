import { useEffect } from 'react';
import { RotateCcw, X } from 'lucide-react';

/** Come ci si sente a camminare sull'isola. Si salva nel browser. */
export type Passo = { fov: number; altezza: number; velocita: number; corsa: number; salto: number; sguardo: number; lontano: number; dondolio: number; inverti: boolean; mirino: boolean; aiuti: boolean };
export const DI_SERIE: Passo = { fov: 72, altezza: 1.3, velocita: 3, corsa: 1.7, salto: 0.62, sguardo: 1, lontano: 1, dondolio: 0.6, inverti: false, mirino: true, aiuti: false };
const LIMITI = { fov: [50, 105, 1], altezza: [0.6, 2.2, 0.05], velocita: [1.5, 7, 0.25], corsa: [1.1, 3, 0.1], salto: [0.2, 2, 0.05], sguardo: [0.2, 3, 0.1], lontano: [0.45, 1.9, 0.05], dondolio: [0, 1.5, 0.1] } as const;
export function passoSalvato(): Passo {
  try { const s = JSON.parse(localStorage.getItem('orb-passo') ?? '{}'), out: Passo = { ...DI_SERIE, sguardo: Number(localStorage.getItem('orb-sguardo')) || 1 }; for (const [k, v] of Object.entries(s)) if (Object.hasOwn(LIMITI, k)) { const [a, b] = LIMITI[k as keyof typeof LIMITI]; if (Number.isFinite(v)) (out as any)[k] = Math.min(b, Math.max(a, Number(v))); } else if (typeof (DI_SERIE as any)[k] === 'boolean') (out as any)[k] = v === true; return out; } catch { return DI_SERIE; }
}
const VOCI: Array<[string, Array<[keyof typeof LIMITI, string, (v: number) => string]>]> = [
  ['Vista', [['fov', 'Campo visivo', (v) => `${v}°`], ['altezza', 'Altezza degli occhi', (v) => `${v.toFixed(2)} m`], ['lontano', "Distanza dall'alto", (v) => `${Math.round(v * 100)}%`], ['dondolio', 'Dondolio del passo', (v) => (v ? `${Math.round(v * 100)}%` : 'fermo')]]],
  ['Movimento', [['velocita', 'Velocità', (v) => `${v.toFixed(1)} m/s`], ['corsa', 'Corsa', (v) => `×${v.toFixed(1)}`], ['salto', 'Altezza del salto', (v) => `${v.toFixed(2)} m`], ['sguardo', 'Velocità dello sguardo', (v) => `×${v.toFixed(1)}`]]],
];
const TASTI: Array<[string, string]> = [['W A S D', 'cammina'], ['Maiusc', 'corri'], ['Spazio', 'salta'], ['E', 'usa'], ['V', 'prima persona'], ['F', 'schermo intero'], ['O', 'questo pannello'], ['Esc', 'libera il mouse']];
const SCELTE: Array<['inverti' | 'mirino' | 'aiuti', string]> = [['aiuti', 'Mostra i comandi mentre cammino'], ['mirino', 'Mirino al centro'], ['inverti', 'Mouse su e giù invertito']];

export function PannelloPasso({ passo, onPasso, onChiudi }: { passo: Passo; onPasso: (p: Passo) => void; onChiudi: () => void }) {
  useEffect(() => { const h = (e: KeyboardEvent) => { if (e.key !== 'Escape' && e.key.toLowerCase() !== 'o') return; e.stopImmediatePropagation(); e.preventDefault(); onChiudi(); }; window.addEventListener('keydown', h, true); return () => window.removeEventListener('keydown', h, true); }, [onChiudi]);
  return (
    <div role="dialog" aria-label="Come cammini" className="entra pointer-events-auto absolute right-3 top-14 z-10 flex max-h-[calc(100%-72px)] w-[330px] max-w-[calc(100%-24px)] flex-col gap-4 overflow-y-auto rounded-2xl bg-[#0f181b] p-4 text-[13px] text-white shadow-2xl">
      <div className="flex items-center justify-between"><h2 className="font-voce text-[19px]">Come cammini</h2><span className="flex"><button type="button" title="Rimetti com'era" aria-label="Rimetti com'era" onClick={() => onPasso(DI_SERIE)} className="rounded-lg p-2 cursor-pointer hover:bg-white/12"><RotateCcw className="h-4 w-4" /></button><button type="button" aria-label="Chiudi" onClick={onChiudi} className="rounded-lg p-2 cursor-pointer hover:bg-white/12"><X className="h-4 w-4" /></button></span></div>
      {VOCI.map(([t, l]) => <section key={t} className="space-y-2"><h3 className="font-semibold">{t}</h3>{l.map(([k, n, f]) => <label key={k} className="grid grid-cols-[1fr_auto] items-center gap-x-3"><span className="text-white/80">{n}</span><span className="tabular-nums">{f(passo[k])}</span><input type="range" min={LIMITI[k][0]} max={LIMITI[k][1]} step={LIMITI[k][2]} value={passo[k]} aria-label={n} onChange={(e) => onPasso({ ...passo, [k]: Number(e.target.value) })} className="col-span-2 h-5 w-full cursor-pointer accent-[#ffd24a]" /></label>)}</section>)}
      <section className="space-y-1.5">{SCELTE.map(([k, n]) => <label key={k} className="flex cursor-pointer items-center justify-between gap-3 py-0.5"><span className="text-white/80">{n}</span><input type="checkbox" checked={passo[k]} onChange={(e) => onPasso({ ...passo, [k]: e.target.checked })} className="h-4 w-4 cursor-pointer accent-[#ffd24a]" /></label>)}</section>
      <section><h3 className="mb-1.5 font-semibold">Tasti</h3><dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">{TASTI.map(([k, n]) => <div key={k} className="contents"><dt><kbd className="rounded bg-white/14 px-1.5 py-0.5 text-[12px]">{k}</kbd></dt><dd className="text-white/80">{n}</dd></div>)}</dl></section>
    </div>
  );
}
