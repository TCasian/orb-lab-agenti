import { ErroreHttp, get, post, type Rotta } from '../router.ts';
import { aggiungi, avvia, cancella, correggi, dici, dividi, insieme, lavoratori, obiettivo, pausa, riprova, segnaFatto, togli } from '../obiettivo.ts';

const SOLO = "Solo la pagina dell'Architetto può farlo.";
const tutto = () => ({ obiettivo: obiettivo(), lavoratori: lavoratori() });
const AZIONI: Record<string, (b: any) => unknown> = {
  dividi: (b) => dividi(String(b.testo ?? '')), avvia: () => avvia(), dici: (b) => dici(String(b.testo ?? '')), pausa: () => pausa(), aggiungi: () => aggiungi(), cancella: () => cancella(),
  correggi: (b) => correggi(Number(b.id), b), togli: (b) => togli(Number(b.id)), riprova: (b) => riprova(Number(b.id)), fatto: (b) => segnaFatto(Number(b.id)),
};
export const rotteObiettivo: Rotta[] = [
  get('/api/obiettivo', tutto, SOLO),
  /** Un messaggio scritto a tutti in una chat. `insieme` false: sono solo parole, ognuno risponde per sé. */
  post('/api/obiettivo/insieme', async ({ corpo }) => {
    const b = await corpo(), chat = String(b.chat ?? ''); if (!/^[\p{L}\p{N}:_ -]{1,80}$/u.test(chat)) throw new ErroreHttp(400, 'chat non valida');
    try { return { insieme: await insieme({ testo: String(b.testo ?? ''), chat, storia: String(b.storia ?? ''), soli: Array.isArray(b.soli) ? b.soli.map(String).slice(0, 12) : [] }) }; } catch (e) { throw new ErroreHttp(400, e instanceof Error ? e.message : String(e)); }
  }, SOLO),
  post('/api/obiettivo', async ({ corpo }) => {
    const b = await corpo(); if (!Object.hasOwn(AZIONI, String(b?.azione))) throw new ErroreHttp(400, `azione sconosciuta: ${b?.azione}`);
    try { await AZIONI[b.azione](b); } catch (e) { throw new ErroreHttp(400, e instanceof Error ? e.message : String(e)); }
    return tutto();
  }, SOLO),
];
