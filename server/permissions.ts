export type CapabilitySet = Partial<Record<'files' | 'python' | 'build' | 'pay' | 'pubblica' | 'web' | 'navigatore' | 'agenti' | 'approvaPython' | 'oggettiLiberi' | 'senzaRecinto' | /** Solo Python e Node, nel recinto: niente comandi né librerie. */ 'soloRecinto', boolean>>;

/** Gli script di Orb aspettano il sì dell'Architetto, a meno che lui non lo abbia disattivato. */
/** L'interruttore com'è ADESSO nella pagina: vale anche per i turni già partiti e per gli agenti al lavoro. */
let confermaPython: boolean | undefined;
export const impostaConferma = (acceso: boolean | undefined) => { confermaPython = acceso; };
/** Spento vuol dire spento: script di Orb, degli agenti, codice scaricato e librerie partono senza chiedere. */
export const serveApprovazione = (caps: CapabilitySet = {}) => caps.senzaRecinto !== true && (confermaPython ?? caps.approvaPython) !== false;

const required: Record<string, keyof CapabilitySet | undefined> = {
  read: 'files', write: 'files', append: 'files', write_file: 'files', write_python: 'files', vault_write: 'files', create_folder: 'files', systask: 'files',
  run_python: 'python', esegui_python: 'python', build: 'build', remove: 'build', move: 'build', request: 'build', pay: 'pay', pubblica_sito: 'pubblica', WebSearch: 'web', WebFetch: 'web', Browser: 'navigatore', Agenti: 'agenti', crea: 'agenti', affida: 'agenti', spegni: 'agenti',
};

export function canExecute(type: string, caps: CapabilitySet = {}) {
  const capability = required[type];
  return !capability || caps[capability] !== false;
}
