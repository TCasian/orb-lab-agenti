import { useEffect, useMemo, useRef, useState } from 'react';
import { Flame, Hourglass, Moon, Sun, Sunset, Volume2, VolumeX, Waves, Wind, X } from 'lucide-react';
import { useLab } from '../../lab/contesto';
import { rifugioSonoro, VOCI, VOLUMI, type Volumi } from '../../lab/suoni';
import { mmss } from '../../lab/useAdesso';
import type { Ora } from '../../mondo/catalogo';

export type Posto = 'camino' | 'falo' | 'mare';
export type Relax = { posto: Posto; luce: Ora; piove: boolean };
const NOMI: Record<Posto, string> = { camino: 'Camino', falo: 'Falò', mare: 'Mare' };
const SERIE: Record<Posto, Volumi> = { camino: { ...VOLUMI, fuoco: 0.6, mare: 0, fusa: 0.25, musica: 0.35 }, falo: { ...VOLUMI, fuoco: 0.5, notte: 0.35, mare: 0.25, musica: 0 }, mare: { ...VOLUMI, fuoco: 0, mare: 0.65, musica: 0.25 } };
type Scelte = { volumi: Record<Posto, Volumi>; muto: boolean; luce: Ora };
const CHIAVE = 'orb-rifugio';
export function ricordate(): Scelte { try { const s = JSON.parse(localStorage.getItem(CHIAVE) ?? '{}'); return { volumi: { camino: { ...SERIE.camino, ...s.volumi?.camino }, falo: { ...SERIE.falo, ...s.volumi?.falo }, mare: { ...SERIE.mare, ...s.volumi?.mare } }, muto: Boolean(s.muto), luce: ['vera', 'tramonto', 'notte'].includes(s.luce) ? s.luce : 'vera' }; } catch { return { volumi: SERIE, muto: false, luce: 'vera' }; } }
const RESPIRO: Array<[string, number, number]> = [['Inspira', 4000, 1], ['Trattieni', 4000, 1], ['Espira', 6000, 0.55]];
const vetro = 'bg-[#0f181b] text-[#fbf1e2]';
const bottone = 'inline-flex h-10 items-center gap-2 rounded-full px-3.5 text-[13px] font-medium cursor-pointer transition hover:bg-white/12 focus-visible:outline-2 focus-visible:outline-[#ffd24a]';
const scelto = 'bg-[#ffd24a] !text-[#1a1605] hover:!bg-[#ffdc70]';

/** Si stacca: l'interfaccia sparisce, resta il fuoco. I comandi tornano quando si muove il mouse. */
export function Rilassati({ relax, posti, onCambia, onEsci }: { relax: Relax; posti: Posto[]; onCambia: (r: Relax) => void; onEsci: () => void }) {
  const { isola, daDecidere, faiMondo, vai } = useLab();
  const [scelte, setScelte] = useState(ricordate), [svelato, setSvelato] = useState(true), [aperto, setAperto] = useState<'suoni' | 'pausa' | null>(null), [avviso, setAvviso] = useState<{ testo: string; vai?: true } | null>(null);
  const [fine, setFine] = useState<number | null>(null), [resta, setResta] = useState(0), [respiro, setRespiro] = useState<number | null>(null), [scuro, setScuro] = useState(true), [costruisce, setCostruisce] = useState(false);
  const suono = useMemo(rifugioSonoro, []), volumi = scelte.volumi[relax.posto], dentro = useRef<HTMLDivElement>(null);
  const passaggio = useRef(0), va = (r: Relax) => { window.clearTimeout(passaggio.current); setScuro(true); passaggio.current = window.setTimeout(() => { onCambia(r); passaggio.current = window.setTimeout(() => setScuro(false), 250); }, 550); };
  const esci = () => { suono.ferma(); setScuro(true); window.setTimeout(onEsci, 450); };
  const esciRef = useRef(esci); esciRef.current = esci;

  useEffect(() => { const t = window.setTimeout(() => setScuro(false), 350); dentro.current?.focus(); return () => { window.clearTimeout(t); window.clearTimeout(passaggio.current); suono.ferma(); }; }, []);
  useEffect(() => { try { localStorage.setItem(CHIAVE, JSON.stringify(scelte)); } catch { /* solo per questa volta */ } }, [scelte]);
  // I suoni partono perché l'Architetto ha premuto "Rilassati": mai da soli, e mai se li aveva spenti.
  useEffect(() => { if (scelte.muto) suono.ferma(); else suono.parti(volumi); }, [scelte.muto]);
  useEffect(() => { for (const [k] of VOCI) suono.volume(k, volumi[k]); }, [volumi]);
  useEffect(() => { const piove = volumi.pioggia > 0; if (piove !== relax.piove) onCambia({ ...relax, piove }); }, [volumi.pioggia, relax.piove]);

  useEffect(() => { let t = 0; const su = () => { setSvelato(true); window.clearTimeout(t); t = window.setTimeout(() => setSvelato(false), 4200); }; su(); window.addEventListener('pointermove', su); window.addEventListener('keydown', su); window.addEventListener('pointerdown', su); return () => { window.clearTimeout(t); window.removeEventListener('pointermove', su); window.removeEventListener('keydown', su); window.removeEventListener('pointerdown', su); }; }, []);
  useEffect(() => { const h = (e: KeyboardEvent) => { if (e.key !== 'Escape') return; e.stopImmediatePropagation(); e.preventDefault(); esciRef.current(); }; window.addEventListener('keydown', h, true); return () => window.removeEventListener('keydown', h, true); }, []);
  useEffect(() => { if (!fine) return; const g = () => { const m = Math.max(0, Math.round((fine - Date.now()) / 1000)); setResta(m); if (!m) { setFine(null); setAvviso({ testo: 'La pausa è finita. Se vuoi restare, resta.' }); suono.avvisa(); } }; g(); const t = window.setInterval(g, 500); return () => window.clearInterval(t); }, [fine]);
  useEffect(() => { if (respiro === null) return; const t = window.setTimeout(() => setRespiro((respiro + 1) % 3), RESPIRO[respiro][1]); return () => window.clearTimeout(t); }, [respiro]);

  // Si chiama solo per ciò che aspetta davvero lui: una domanda, o qualcosa da approvare.
  const visti = useRef<{ ultimo: number; decisioni: number }>({ ultimo: isola.perTe.at(-1)?.id ?? 0, decisioni: daDecidere });
  useEffect(() => {
    const nuovi = isola.perTe.filter((p) => p.id > visti.current.ultimo && p.chiede), piu = daDecidere > visti.current.decisioni; visti.current = { ultimo: Math.max(visti.current.ultimo, isola.perTe.at(-1)?.id ?? 0), decisioni: daDecidere };
    if (!nuovi.length && !piu) return; setAvviso({ testo: nuovi.length ? `${nuovi.at(-1)!.da} ti ha fatto una domanda. Può aspettare.` : 'C\'è una cosa da approvare. Può aspettare.', vai: true }); suono.avvisa();
  }, [isola.perTe, daDecidere]);

  const l = isola.lavoro, attivi = (isola.invitati ?? []).filter((o) => o.missione?.stato === 'al lavoro').length, stato = [attivi ? `${attivi} al lavoro` : '', l && l.tutti && !l.finito ? `${l.fatti} di ${l.tutti} compiti fatti` : ''].filter(Boolean).join(' · ') || 'Tutto tranquillo';
  const vede = svelato || aperto ? 'opacity-100' : 'opacity-0 pointer-events-none focus-within:opacity-100 focus-within:pointer-events-auto', alza = (k: keyof Volumi, x: number) => setScelte((s) => ({ ...s, muto: false, volumi: { ...s.volumi, [relax.posto]: { ...s.volumi[relax.posto], [k]: x } } }));
  const costruisci = async () => { setCostruisce(true); const ok = await faiMondo('stanza', { tipo: 'rifugio' }); setCostruisce(false); if (ok) va({ ...relax, posto: 'camino' }); };
  return (
    <div ref={dentro} tabIndex={-1} role="dialog" aria-label="Rilassati" className={`absolute inset-0 z-20 outline-none ${svelato || aperto ? '' : 'cursor-none'}`} onClick={() => setAperto(null)}>
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_52%,rgba(12,7,4,.62))]" />
      {respiro !== null && <div className="pointer-events-none absolute inset-0 grid place-items-center"><div className="grid h-56 w-56 place-items-center"><span className="col-start-1 row-start-1 h-52 w-52 rounded-full border border-[#ffe3b8]/60 bg-[#ffd24a]/14 ease-in-out" style={{ transform: `scale(${RESPIRO[respiro][2]})`, transition: `transform ${RESPIRO[respiro][1]}ms ease-in-out` }} /><span aria-live="polite" className="col-start-1 row-start-1 font-voce text-[22px] text-[#fff4e2] [text-shadow:0_1px_12px_rgba(0,0,0,.7)]">{RESPIRO[respiro][0]}</span></div></div>}

      <p className={`absolute left-6 top-5 text-[13px] text-[#fbf1e2]/80 transition-opacity duration-700 [text-shadow:0_1px_8px_rgba(0,0,0,.7)] ${vede}`}>{stato}</p>
      <button type="button" onClick={esci} className={`${vetro} ${bottone} absolute right-5 top-4 transition-opacity duration-700 ${vede}`}><X className="h-4 w-4" aria-hidden />Torna al lavoro</button>
      {!posti.includes('camino') && <div className={`${vetro} absolute left-1/2 top-[14%] flex w-max max-w-[88%] -translate-x-1/2 items-center gap-3 rounded-2xl py-2.5 pl-5 pr-2.5 text-[14px] transition-opacity duration-700 max-sm:flex-wrap ${vede}`}><span>Manca il Rifugio: una stanza calda, col camino e il divano.</span><button type="button" disabled={costruisce} onClick={() => void costruisci()} className={`${bottone} ${scelto} disabled:opacity-60`}>{costruisce ? 'Lo costruisco…' : 'Costruiscilo'}</button></div>}
      {avviso && <div role="status" className={`${vetro} entra absolute left-1/2 top-5 flex w-max max-w-[88%] -translate-x-1/2 items-center gap-1 rounded-full py-1.5 pl-5 pr-2 text-[14px]`}><span className="mr-2">{avviso.testo}</span>{avviso.vai && <button type="button" onClick={() => { vai(isola.perTe.some((p) => p.chiede) ? 'chat' : 'richieste'); esci(); }} className={bottone}>Vai a vedere</button>}<button type="button" aria-label="Chiudi l'avviso" onClick={() => setAvviso(null)} className={`${bottone} !px-2.5`}><X className="h-4 w-4" /></button></div>}

      <div onClick={(e) => e.stopPropagation()} className={`absolute bottom-6 left-1/2 flex w-max max-w-[94%] -translate-x-1/2 flex-col items-center gap-2.5 transition-opacity duration-700 ${vede}`}>
        {aperto === 'suoni' && <div className={`${vetro} entra grid grid-cols-[auto_170px] items-center gap-x-4 gap-y-2.5 rounded-3xl px-5 py-4 text-[13px]`}>
          {VOCI.map(([k, n]) => <label key={k} className="contents"><span className={volumi[k] ? '' : 'opacity-75'}>{n}</span><input type="range" min={0} max={1} step={0.05} value={volumi[k]} aria-label={`Volume ${n.toLowerCase()}`} onChange={(e) => alza(k, Number(e.target.value))} className="h-6 w-full accent-[#ffd24a] cursor-pointer" /></label>)}
          <button type="button" onClick={() => setScelte((s) => ({ ...s, muto: !s.muto }))} className={`${bottone} col-span-2 justify-center bg-white/8`}>{scelte.muto ? <Volume2 className="h-4 w-4" aria-hidden /> : <VolumeX className="h-4 w-4" aria-hidden />}{scelte.muto ? 'Riaccendi i suoni' : 'Silenzio'}</button></div>}
        {aperto === 'pausa' && <div className={`${vetro} entra flex items-center gap-1 rounded-full p-1.5`}>{[5, 15, 25].map((m) => <button key={m} type="button" onClick={() => { setFine(Date.now() + m * 60_000); setAvviso(null); setAperto(null); }} className={bottone}>{m} minuti</button>)}<button type="button" onClick={() => { setFine(null); setAperto(null); }} className={bottone}>Senza tempo</button></div>}
        <div className={`${vetro} flex flex-wrap items-center justify-center gap-1 rounded-[26px] p-1.5`}>
          {posti.map((q) => <button key={q} type="button" aria-pressed={relax.posto === q} onClick={() => relax.posto !== q && va({ ...relax, posto: q })} className={`${bottone} ${relax.posto === q ? scelto : ''}`}>{q === 'mare' ? <Waves className="h-4 w-4" aria-hidden /> : <Flame className="h-4 w-4" aria-hidden />}{NOMI[q]}</button>)}
          <i className="mx-1 h-5 w-px bg-white/20 max-sm:hidden" />
          {([['vera', 'Luce di adesso', Sun], ['tramonto', 'Tramonto', Sunset], ['notte', 'Notte', Moon]] as Array<[Ora, string, typeof Sun]>).map(([o, n, I]) => <button key={o} type="button" title={n} aria-label={n} aria-pressed={relax.luce === o} onClick={() => { setScelte((s) => ({ ...s, luce: o })); onCambia({ ...relax, luce: o }); }} className={`${bottone} !px-3 ${relax.luce === o ? scelto : ''}`}><I className="h-4 w-4" /></button>)}
          <i className="mx-1 h-5 w-px bg-white/20 max-sm:hidden" />
          <button type="button" aria-expanded={aperto === 'suoni'} onClick={() => setAperto((a) => (a === 'suoni' ? null : 'suoni'))} className={`${bottone} ${aperto === 'suoni' ? 'bg-white/12' : ''}`}>{scelte.muto ? <VolumeX className="h-4 w-4" aria-hidden /> : <Volume2 className="h-4 w-4" aria-hidden />}Suoni</button>
          <button type="button" aria-expanded={aperto === 'pausa'} onClick={() => setAperto((a) => (a === 'pausa' ? null : 'pausa'))} className={`${bottone} tabular-nums ${aperto === 'pausa' ? 'bg-white/12' : ''}`}><Hourglass className="h-4 w-4" aria-hidden />{fine ? mmss(resta) : 'Pausa'}</button>
          <button type="button" aria-pressed={respiro !== null} onClick={() => setRespiro((r) => (r === null ? 0 : null))} className={`${bottone} ${respiro !== null ? scelto : ''}`}><Wind className="h-4 w-4" aria-hidden />Respira</button>
        </div>
      </div>
      <div className={`pointer-events-none absolute inset-0 bg-[#0d0805] transition-opacity duration-500 ${scuro ? 'opacity-100' : 'opacity-0'}`} />
    </div>
  );
}
