import { useEffect, useState } from 'react';
import { manda, messaggio } from './rete';
import type { Accesso } from './tipi';
import { useBrowserVivo } from './useBrowserVivo';

/** Gli account che Orb chiede e che l'Architetto le concede. */
export function useAccessi(browser: ReturnType<typeof useBrowserVivo>) {
  const [accessi, setAccessi] = useState<Accesso[]>([]);
  const [inCorso, setInCorso] = useState<string | null>(null);
  const [erroreAccesso, setErroreAccesso] = useState('');
  const rileggi = () => fetch('/api/accessi').then((r) => r.json()).then((d) => setAccessi((prima) => (JSON.stringify(prima) === JSON.stringify(d.accessi) ? prima : d.accessi ?? []))).catch(() => {});
  useEffect(() => { rileggi(); const id = window.setInterval(rileggi, 5000); return () => window.clearInterval(id); }, []);
  const fai = async (azione: 'aggiungi' | 'entra' | 'concedi' | 'rifiuta' | 'revoca', dati: Record<string, unknown>): Promise<{ id?: string } | null> => {
    setErroreAccesso('');
    try { const r = await manda<{ id?: string }>(`/api/accessi/${azione}`, dati); await rileggi(); return r; } catch (e) { setErroreAccesso(messaggio(e)); return null; }
  };
  /** L'Architetto entra lui, nel riquadro del browser: la password la vede solo il sito. */
  const entraIn = async (a: Accesso) => { setInCorso(a.id); browser.setLiveView('full'); if (!(await fai('entra', { id: a.id }))) setInCorso(null); };
  const hoFatto = async (a: Accesso) => { if (await fai('concedi', { id: a.id })) { setInCorso(null); browser.setLiveView('pip'); } };
  const lascia = async () => { setInCorso(null); if (browser.live?.manuale) await browser.controllaBrowser(false); };
  return { accessi, inCorso, erroreAccesso, faiAccesso: fai, entraIn, hoFatto, lascia };
}
