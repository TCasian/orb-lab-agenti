import { useEffect, useState } from 'react';

export type Tema = 'sistema' | 'chiaro' | 'scuro';
const leggi = (): Tema => { try { const t = localStorage.getItem('orb-tema'); return t === 'chiaro' || t === 'scuro' ? t : 'sistema'; } catch { return 'sistema'; } };

/** Chiaro, scuro, o come il computer. È una scelta di questo dispositivo, non di Orb. */
export function useTema() {
  const [tema, setTema] = useState<Tema>(leggi);
  useEffect(() => {
    try { if (tema === 'sistema') localStorage.removeItem('orb-tema'); else localStorage.setItem('orb-tema', tema); } catch { /* resta per questa volta */ }
    const pc = window.matchMedia('(prefers-color-scheme: light)');
    const metti = () => {
      const t = tema === 'sistema' ? (pc.matches ? 'chiaro' : 'scuro') : tema;
      document.documentElement.dataset.tema = t;
      document.querySelector('meta[name=theme-color]')?.setAttribute('content', t === 'chiaro' ? '#faf9f6' : '#1f1e1b');
    };
    metti();
    pc.addEventListener('change', metti);
    return () => pc.removeEventListener('change', metti);
  }, [tema]);
  return { tema, setTema };
}
