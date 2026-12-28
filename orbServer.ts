import { rotteAbilita } from './server/rotte/abilita.ts';
import fs from 'fs';
import type { Plugin } from 'vite';
import { STANZA_DIR } from './server/config.ts';
import { creaRouter, post } from './server/router.ts';
import { eseguiTurno, turnoOrb } from './server/orb/turno.ts';
import { accendiIdentita } from './server/identita.ts';
import { separa } from './server/progetti.ts';
import { nasce } from './server/vita.ts';
import { creaMondo, mondo } from './server/mondo.ts';
import { accendiRegistro } from './server/registro.ts';
import { rotteCondivisione } from './server/rotte/condivisione.ts';
import { rotteRegistro } from './server/rotte/registro.ts';
import { lavoroVista } from './server/vetrina.ts';
import { rotteAccessi } from './server/rotte/accessi.ts';
import { rotteBrowser } from './server/rotte/browser.ts';
import { rotteBuild } from './server/rotte/build.ts';
import { rotteCervelli } from './server/rotte/cervelli.ts';
import { pagineStanza, rotteFile } from './server/rotte/file.ts';
import { rotteMondo } from './server/rotte/mondo.ts';
import { cercaLinguaggi } from './server/programmi.ts';
import { rotteOspiti } from './server/rotte/ospiti.ts';
import { accendiFlussi } from './server/flussi.ts';
import { accendiAutonomia } from './server/autonomia.ts';
import { accendiObiettivo } from './server/obiettivo.ts';
import { rotteObiettivo } from './server/rotte/obiettivo.ts';
import { rotteWorkflow } from './server/rotte/workflow.ts';
import { rotteProgetti } from './server/rotte/progetti.ts';
import { rotteMemoria } from './server/rotte/memoria.ts';
import { rottePrompt } from './server/rotte/prompt.ts';
import { rotteSwarm } from './server/rotte/swarm.ts';
import { rotteVita } from './server/rotte/vita.ts';
import { rotteViva } from './server/rotte/viva.ts';

/**
 * Il server di Orb, dentro Vite. Qui c'è solo l'elenco delle aree:
 * ogni rotta sta in server/rotte/, il turno di Orb in server/orb/turno.ts.
 */
fs.mkdirSync(STANZA_DIR, { recursive: true });

export const api = creaRouter([
  post('/api/orb', turnoOrb),
  ...rotteViva, ...rotteVita, ...rotteMemoria, ...rotteFile, ...rottePrompt, ...rotteCervelli,
  ...rotteSwarm, ...rotteBrowser, ...rotteAccessi, ...rotteBuild, ...rotteMondo, ...rotteOspiti, ...rotteProgetti, ...rotteObiettivo, ...rotteWorkflow, ...rotteRegistro, ...rotteCondivisione, ...rotteAbilita,
]);

export function orbBrain(): Plugin {
  const monta = (s: { middlewares: { use: (h: any) => unknown } }) => {
    separa(); nasce(eseguiTurno); accendiIdentita(); creaMondo(); void cercaLinguaggi();
    accendiObiettivo(); accendiFlussi(); accendiAutonomia(); accendiRegistro({ mondo, lavoro: lavoroVista });
    for (const h of [pagineStanza, api]) s.middlewares.use(h); };
  return { name: 'orb-brain', configureServer: monta, configurePreviewServer: monta };
}
