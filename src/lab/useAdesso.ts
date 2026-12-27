import { useEffect, useState } from 'react';

/** L'ora, aggiornata ogni secondo, solo per chi la mostra: prima un orologio in cima ridisegnava tutta la pagina. */
export function useAdesso(attivo = true): number {
  const [ora, setOra] = useState(Date.now());
  useEffect(() => {
    if (!attivo) return;
    setOra(Date.now());
    const id = window.setInterval(() => setOra(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [attivo]);
  return ora;
}
export const mmss = (sec: number) => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
