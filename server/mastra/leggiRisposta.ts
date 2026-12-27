import { orbReplySchema, type OrbReply } from './orbSchema.ts';

/**
 * Legge il JSON di Orb dal testo del modello, senza una seconda chiamata.
 * Ritorna null se non c'è un JSON utilizzabile: solo allora vale la pena
 * spendere un'altra richiesta per farlo riformattare.
 */
export function leggiRisposta(testo: string): OrbReply | null {
  const pulito = String(testo ?? '').replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const inizio = pulito.indexOf('{');
  const fine = pulito.lastIndexOf('}');
  if (inizio < 0 || fine <= inizio) return null;
  let dati: any;
  try { dati = JSON.parse(pulito.slice(inizio, fine + 1)); } catch { return null; }
  if (!dati || typeof dati !== 'object' || Array.isArray(dati)) return null;
  // Azione nuda al posto della risposta completa.
  if (typeof dati.type === 'string' && !dati.actions) {
    const { say, thought, mood, wake_in_sec, wake_reason, ...azione } = dati;
    dati = { say: say || `Azione: ${azione.type} ${azione.name ?? ''}`.trim(), thought, mood, wake_in_sec, wake_reason, actions: [azione] };
  }
  if (dati.action && !dati.actions) dati.actions = [dati.action];
  if (!Array.isArray(dati.actions)) dati.actions = [];
  dati.actions = dati.actions.filter((a: any) => a && typeof a.type === 'string');
  if (typeof dati.wake_in_sec === 'string') dati.wake_in_sec = Number(dati.wake_in_sec) || undefined;
  if ((typeof dati.say !== 'string' || !dati.say.trim()) && typeof dati.thought === 'string') dati.say = dati.thought;
  // Un umore inventato non deve costare l'intera risposta: si scarta il campo.
  for (let giro = 0; giro < 4; giro++) {
    const esito = orbReplySchema.safeParse(dati);
    if (esito.success) return esito.data.say.trim() ? esito.data : null;
    const campo = esito.error.issues[0]?.path[0];
    if (typeof campo !== 'string' || campo === 'say' || campo === 'actions') return null;
    delete dati[campo];
  }
  return null;
}
