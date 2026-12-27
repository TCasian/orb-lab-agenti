import { randomUUID } from 'crypto';

/**
 * Il cancello davanti al Python di Orb.
 *
 * Lo script si mostra all'Architetto e parte solo con il suo sì. Se lui non
 * risponde subito, Orb NON resta ferma: la richiesta rimane in lista, lei fa
 * altro, e quando arriva il sì lo script parte e l'esito le viene consegnato al
 * turno dopo. Prima ogni script bloccava il turno per cinque minuti.
 */
const ATTESA_MS = 40_000;
const VITA_MS = 12 * 3_600_000;
const MAX_IN_LISTA = 8;

/** Cosa si sta approvando, se non è uno script: un invio del browser, con la foto della pagina. */
export type Extra = { tipo: 'browser' | 'pacchetti' | 'programma'; immagine?: string };
type Voce = { id: string; codice: string; nome?: string; creata: number; rinviata: boolean; extra?: Extra; decidi: (ok: boolean) => void };
const lista = new Map<string, Voce>();
const esiti: string[] = [];
let attesaChiusaMs = 0;

export type Esito = { ok: boolean; motivo: string; rinviata?: boolean };

export function chiediApprovazione(codice: string, signal?: AbortSignal, attesaMs = ATTESA_MS, seTardi?: () => Promise<string>, nome?: string, extra?: Extra): Promise<Esito> {
  if (signal?.aborted) return Promise.resolve({ ok: false, motivo: 'turno annullato' });
  if ([...lista.values()].some((v) => v.rinviata && v.codice === codice)) return Promise.resolve({ ok: false, rinviata: true, motivo: 'è già in lista, aspetta la risposta' });
  // Se una richiesta è già rimasta senza risposta, l'Architetto non c'è: inutile riaspettare 40 secondi ogni volta.
  if (seTardi && [...lista.values()].some((v) => v.rinviata)) attesaMs = Math.min(attesaMs, 1500);
  if (lista.size >= MAX_IN_LISTA) return Promise.resolve({ ok: false, motivo: `ci sono già ${lista.size} richieste in attesa` });
  return new Promise((risolvi) => {
    const id = randomUUID();
    const creata = Date.now();
    const titolo = nome ?? 'senza nome';
    let scadenza: NodeJS.Timeout;
    const fineAttesa = () => { attesaChiusaMs += Date.now() - creata; signal?.removeEventListener('abort', annulla); clearTimeout(scadenza); };
    const chiudi = (ok: boolean, motivo: string) => { if (lista.delete(id)) { fineAttesa(); risolvi({ ok, motivo }); } };
    const annulla = () => chiudi(false, 'turno annullato');
    const voce: Voce = { id, codice, nome, creata, rinviata: false, extra, decidi: (ok) => chiudi(ok, ok ? 'approvato' : "rifiutato dall'Architetto") };
    const rinvia = () => {
      if (!seTardi) { chiudi(false, "l'Architetto non ha risposto in tempo"); return; }
      fineAttesa();
      voce.rinviata = true;
      const scaduta = setTimeout(() => lista.delete(id), VITA_MS);
      scaduta.unref?.();
      voce.decidi = (ok) => {
        if (!lista.delete(id)) return;
        clearTimeout(scaduta);
        if (!ok) { esiti.push(`L'Architetto ha rifiutato "${titolo}". Non riproporlo uguale.`); return; }
        seTardi().then((out) => esiti.push(`L'Architetto ha approvato "${titolo}". Risultato:\n${out.slice(0, 3000)}`))
          .catch((e) => esiti.push(`"${titolo}" è stato approvato ma non è partito: ${e instanceof Error ? e.message : e}`));
      };
      risolvi({ ok: false, rinviata: true, motivo: "l'Architetto non è davanti allo schermo" });
    };
    lista.set(id, voce);
    signal?.addEventListener('abort', annulla, { once: true });
    scadenza = setTimeout(rinvia, attesaMs);
  });
}

export const elencoApprovazioni = () => [...lista.values()].map(({ id, codice, nome, creata, rinviata, extra }) => ({ id, codice, nome, creata, rinviata, tipo: extra?.tipo, immagine: extra?.immagine }));

export function decidiApprovazione(id: string, ok: boolean): boolean {
  const voce = lista.get(id);
  if (!voce) return false;
  voce.decidi(ok);
  return true;
}

/** Gli esiti degli script approvati in ritardo: si consegnano una volta, al turno dopo. */
export const prendiEsiti = () => esiti.splice(0);
export const rimettiEsiti = (voci: string[]) => { esiti.unshift(...voci); };
export const aggiungiEsito = (testo: string) => { esiti.push(testo); };
/** Una mente nuova non eredita gli script di quella vecchia. */
export const svuotaApprovazioni = () => { lista.clear(); esiti.length = 0; };

/** Tempo passato ad aspettare l'Architetto: non va contato nel tetto del modello. */
export const tempoInApprovazione = () => attesaChiusaMs + [...lista.values()].filter((v) => !v.rinviata).reduce((tot, v) => tot + Date.now() - v.creata, 0);
