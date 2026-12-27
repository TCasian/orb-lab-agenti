import { useEffect, useRef, useState } from 'react';
import type { BrowserVivo } from './tipi';

/** Il browser di Orb, visto dal vivo e guidato dall'Architetto. */
export function useBrowserVivo() {
  const [liveView, setLiveView] = useState<'off' | 'pip' | 'full'>('off');
  const [live, setLive] = useState<BrowserVivo | null>(null);
  const liveViewRef = useRef(liveView);
  liveViewRef.current = liveView;
  const controllaBrowser = async (prendi: boolean) => {
    try {
      const r = await fetch('/api/browser/controllo', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Orb-Architetto': '1' }, body: JSON.stringify({ prendi, chi: live?.chi }) });
      const d = await r.json();
      if (!r.ok || !d.ok) throw new Error(d.error || 'errore');
      setLive((l) => (l ? { ...l, manuale: d.manuale, captcha: prendi ? l.captcha : false } : l));
    } catch (e) { alert('Browser: ' + String(e instanceof Error ? e.message : e)); }
  };
  // In fila: un clic non deve sorpassare quello prima, né le lettere scambiarsi di posto.
  const tocchiRef = useRef<Promise<unknown>>(Promise.resolve());
  const toccaBrowser = (t: Record<string, unknown>) => {
    tocchiRef.current = tocchiRef.current.then(() => fetch('/api/browser/tocca', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Orb-Architetto': '1' }, body: JSON.stringify(t) })).catch(() => {});
  };
  // ===== Browser dal vivo =====
  // Si guarda sempre, senza foto quando il riquadro è chiuso: così si apre da solo appena Orb naviga o trova un CAPTCHA.
  useEffect(() => {
    let stop = false;
    let timer = 0;
    let eraAttivo = false;
    let eraCaptcha = false;
    let guida = false;
    const tick = async () => {
      const chiuso = liveViewRef.current === 'off';
      try {
        const d = await fetch(`/api/browser/live${chiuso ? '?foto=0' : ''}`).then((r) => r.json()) as BrowserVivo;
        if (stop) return;
        // Uno screenshot saltato non deve far lampeggiare il riquadro.
        setLive((prima) => (d.attivo && !d.img && prima?.url === d.url ? { ...d, img: prima?.img } : !d.attivo && prima && !prima.attivo && prima.azioni.length === d.azioni.length ? prima : d));
        if (chiuso && d.attivo && (!eraAttivo || (d.captcha && !eraCaptcha))) setLiveView('pip');
        eraAttivo = d.attivo;
        eraCaptcha = !!d.captcha;
        guida = !!d.manuale;
      } catch { /* server in riavvio */ }
      if (!stop) timer = window.setTimeout(tick, liveViewRef.current === 'off' ? 3000 : guida ? 200 : 900);
    };
    tick();
    return () => { stop = true; window.clearTimeout(timer); };
  }, []);
  return { live, liveView, setLiveView, controllaBrowser, toccaBrowser };
}
