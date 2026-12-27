import fs from 'fs';
import path from 'path';
import { ErroreHttp, get, post, type Rotta } from '../router.ts';
import { cartellaLog, SESSION_FILE, STANZA_DIR } from '../config.ts';
import { decidiApprovazione, elencoApprovazioni, svuotaApprovazioni } from '../approvazioni.ts';
import { fermaTutti, sincronizza } from '../agenti.ts';
import { impostaConferma } from '../permissions.ts';
import { navigatore } from '../navigatore.ts';
import { archiviaMemoria } from '../sharedMemory.ts';
import { leggiLavori, svuotaLavori, togliLavoro } from '../lavoro.ts';
import { loadSession, newSession } from '../orb/sessione.ts';
import { mondo } from '../mondo.ts';
import { vita } from '../vita.ts';

/** Sessione, approvazioni e i due modi di ricominciare: mente nuova o reset totale. */
const marca = () => new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);

/** Mette in archivio la memoria e ferma tutto ciò che stava lavorando per la mente vecchia. */
function chiudiMente(dest: string) {
  vita()?.azzera();
  archiviaMemoria(dest);
  svuotaApprovazioni();
  svuotaLavori();
  fermaTutti();
  navigatore.chiudi();
}

export const rotteVita: Rotta[] = [
  // L'interruttore vale da subito, anche per un turno già partito e per gli agenti al lavoro.
  post('/api/permessi', async ({ corpo }) => { const { capabilities } = await corpo(); impostaConferma(capabilities?.approvaPython !== false); sincronizza(capabilities ?? {}); return { ok: true }; }, "Solo la pagina dell'Architetto può cambiare i permessi."),
  get('/api/approvazioni', () => ({ inAttesa: elencoApprovazioni() })),
  post('/api/approvazioni', async ({ corpo }) => {
    const { id, ok } = await corpo();
    return { ok: decidiApprovazione(String(id), ok === true) };
  }, "Solo la pagina dell'Architetto può approvare."),
  get('/api/lavoro', () => ({ lavori: leggiLavori() })),
  post('/api/lavoro/chiudi', async ({ corpo }) => { togliLavoro(String((await corpo()).chi ?? 'Orb')); return { ok: true }; }, "Solo la pagina dell'Architetto può chiudere un lavoro."),
  get('/api/sessione', () => loadSession()),
  post('/api/sessione/nuova', () => {
    // La mente nuova parte senza la memoria di quella vecchia, che resta in archivio/.
    try { chiudiMente(path.resolve('archivio', `${marca()}-mente`)); }
    catch (e) { throw new ErroreHttp(500, `memoria non archiviata, nuova vita annullata: ${String(e)}`.slice(0, 300)); }
    return newSession();
  }, "Solo la pagina dell'Architetto può farlo."),
  post('/api/reset', () => {
    // Reset totale: la vecchia vita va in archivio/, niente viene cancellato.
    const nome = marca();
    const dest = path.resolve('archivio', nome);
    try {
      // Prima si ferma tutto: un agente al lavoro riscriveva file nella stanza appena svuotata.
      chiudiMente(dest);
      for (const [cartella, src] of [['stanza', STANZA_DIR], ['logs', cartellaLog()]]) {
        if (!fs.existsSync(src)) continue;
        fs.cpSync(src, path.join(dest, cartella), { recursive: true });
        for (const figlio of fs.readdirSync(src)) fs.rmSync(path.join(src, figlio), { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
      }
      if (fs.existsSync(SESSION_FILE)) { fs.copyFileSync(SESSION_FILE, path.join(dest, 'sessione.json')); fs.rmSync(SESSION_FILE, { force: true }); }
      const isola = mondo();
      if (isola) { fs.writeFileSync(path.join(dest, 'isola.json'), JSON.stringify(isola.s)); isola.ricomincia(); }
    } catch (e) { throw new ErroreHttp(500, `reset non riuscito: ${String(e)}`.slice(0, 300)); }
    fs.mkdirSync(STANZA_DIR, { recursive: true });
    return { ...newSession(), archiviato: `archivio/${nome}` };
  }, "Solo la pagina dell'Architetto può farlo."),
];
