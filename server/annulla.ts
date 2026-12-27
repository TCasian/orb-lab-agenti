/** Errore riconoscibile: il turno è stato fermato dall'Architetto, non è un guasto. */
export class TurnoAnnullato extends Error {
  constructor() { super("Turno annullato dall'Architetto."); this.name = 'TurnoAnnullato'; }
}

/** Rilascia subito chi aspetta quando arriva lo stop, anche se la promessa sotto non sa fermarsi. */
export function annullabile<T>(promessa: Promise<T>, signal: AbortSignal): Promise<T> {
  promessa.catch(() => {});
  if (signal.aborted) return Promise.reject(new TurnoAnnullato());
  return new Promise<T>((ok, ko) => {
    const stop = () => ko(new TurnoAnnullato());
    signal.addEventListener('abort', stop, { once: true });
    promessa.then(ok, ko).finally(() => signal.removeEventListener('abort', stop));
  });
}
