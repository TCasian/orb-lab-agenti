import { perOspite } from '../ospitalita.ts';
import { guidaOggetti } from '../../src/mondo/modelli.ts';
import { abilitaInBreve } from '../abilita.ts';
import fs from 'fs';
import path from 'path';
import type { Contesto } from '../router.ts';
import { cartellaLog, EXPERIMENT, STANZA_DIR } from '../config.ts';
import { extractJson } from '../http.ts';
import { elencoApprovazioni, prendiEsiti, rimettiEsiti, aggiungiEsito } from '../approvazioni.ts';
import { eseguiPython } from '../esecuzioni.ts';
import { normalizzaAzione, difettoScrittura } from '../azioni.ts';
import { annullabile, TurnoAnnullato } from '../annulla.ts';
import { recordMetric, recordSharedError, ricordiInBreve } from '../sharedMemory.ts';
import { accessiInBreve } from '../accessi.ts';
import { canExecute, impostaConferma, type CapabilitySet } from '../permissions.ts';
import { safeStanzaPath } from '../stanzaFs.ts';
import { risveglio } from '../risveglio.ts';
import { affida, creaAgente, sincronizza, elencoAgenti, elimina, fermaTutti, spegni, CERVELLI } from '../agenti.ts';
import { listAgents } from '../../agentSwarm.ts';
import { leggiBoard, scriviBoard } from '../board.ts';
import { localStatus } from '../../localBrain.ts';
import { runOrb, type OrbRunResult } from '../mastra/runOrb.ts';
import { contestoTurno } from '../mastra/contesto.ts';
import { daAzione, listStanza, saveAllCreations, saveCreation } from './creazioni.ts';
import { loadReminder, loadSystem } from './prompt.ts';
import { quantoMondo } from './quantoMondo.ts';
import { chiudiSeDetto, passoAttuale } from '../lavoro.ts';
import { chiedeAzione, ultimeAzioni } from '../risveglio.ts';
import { navigatore } from '../navigatore.ts';
import { mondo } from '../mondo.ts';
import { orbDaPresentare } from '../identita.ts';
import { obiettivoInBreve } from '../obiettivo.ts';
import { invitati } from '../ospiti.ts';
import { validaParti } from '../../src/components/formeSchema.ts';
import type { ToolEvent } from '../mastra/tools.ts';
import { loadSession, saveSession } from './sessione.ts';

/** Un turno alla volta. */
let busy: Promise<unknown> = Promise.resolve();
/** Oltre questo numero di proposte in attesa, Orb non ne può aggiungere altre. */
const MAX_PROPOSTE = 3;

/** Le dipendenze che mancano davvero: file che non esistono e che non vengono scritti in questo stesso turno. */
function dipendenzeMancanti(dipendenze: string[], actions: Array<{ type?: string; name?: string }>): string[] {
  const pulito = (v: unknown) => String(v ?? '').replace(/\\/g, '/').replace(/^\.?\/+/, '').toLowerCase();
  const inScrittura = new Set(actions.filter((a) => /^(write|write_file|append|vault_write)$/.test(String(a.type))).map((a) => pulito(a.name)));
  return dipendenze.filter((dip) => {
    if (inScrittura.has(pulito(dip))) return false;
    const file = pulito(dip) ? safeStanzaPath(STANZA_DIR, dip) : null;
    return !(file && fs.existsSync(file));
  });
}


function logLine(obj: unknown) {
  try {
    fs.mkdirSync(cartellaLog(), { recursive: true });
    fs.appendFileSync(path.join(cartellaLog(), `orb-${new Date().toISOString().slice(0, 10)}.jsonl`), JSON.stringify(obj) + '\n');
  } catch { /* il registro non deve mai far fallire un turno */ }
}

/** Ciò che la pagina sa e il server no: stanza, permessi, modello scelto. */
export type RichiestaTurno = { /** Ogni chat ha la sua memoria. */ chat?: string; /** Ciò che hanno detto gli altri nella stessa chat. */ altri?: string; messages?: Array<{ role: string; content: string }>; roomState?: any; experiment?: string; capabilities?: CapabilitySet; model?: string; cloudModel?: string; openRouterModel?: string };

/** File e note si leggono dal disco: così sono giusti anche quando nessuna pagina è aperta. */
async function conFile(stato: any) {
  const tutti = (await listStanza()).filter((f) => !f.dir && f.path !== 'agenti/board.md');
  return {
    ...(stato ?? {}),
    ...(mondo() ? { oggetti3D: mondo()!.s.stanze.flatMap((s) => s.builtObjects.map((o) => ({ nome: o.name, tuo: o.author === 'ai' }))) } : {}),
    fileRealiNellaStanza: tutti.map((f) => f.path).slice(-150),
    vault: tutti.filter((f) => f.path.startsWith('vault/')).map((f) => ({ nota: f.path, contenuto: f.content.slice(0, 1500) })),
  };
}

/** POST /api/orb: un turno solo, senza passare dalla vita di Orb. La usano le prove. */
export async function turnoOrb({ res, corpo }: Contesto): Promise<unknown> {
  // Se la pagina chiude la richiesta, il turno si ferma anche qui.
  const stop = new AbortController();
  res.on('close', () => { if (!res.writableEnded) stop.abort(); });
  try { return await eseguiTurno(await corpo(), stop.signal); } catch (e) {
    // Fermato dall'Architetto: non è un errore e la pagina non aspetta più risposta.
    if (e instanceof TurnoAnnullato) { if (!res.writableEnded) res.end(); return undefined; }
    throw e;
  }
}

/** Un turno di Orb. `traccia` riceve gli strumenti mentre li usa. */
export async function eseguiTurno(richiestaTurno: RichiestaTurno, segnale: AbortSignal, traccia: ToolEvent[] = []) {
  const stop = { signal: segnale };
  let esitiTurno: string[] = [];
  let richiesta = '';
  try {
    const { messages: grezzi, experiment, capabilities, model, cloudModel, openRouterModel } = richiestaTurno;
    const roomState = await conFile(richiestaTurno.roomState);
    const messages: Array<{ role: string; content: string }> = Array.isArray(grezzi) ? grezzi : [];
    // La pagina manda "mastra:cloud"; il prefisso resta accettato ma non cambia più niente.
    const cervello = String(model || 'auto').replace(/^mastra:?/, '') || 'auto';
    const EXP = experiment || EXPERIMENT;
    const maxWake = Math.min(7200, Math.max(30, Number(roomState?.pausaMassimaSec) || 180));
    const system = `${loadSystem(!!roomState?.coachMode)}${EXP ? `\n\nCondizione sperimentale: ${EXP}` : ''}\n\nwake_in_sec: MIN 20, MAX ${maxWake} secondi.`;
    const last = messages.filter((m) => m.role === 'user').at(-1)?.content ?? '[TICK]';
    richiesta = last;
    // Script approvati mentre Orb faceva altro: il risultato le arriva adesso.
    esitiTurno = prendiEsiti();
    const sveglia = last.startsWith('[TICK]') ? risveglio(last, STANZA_DIR) : null;
    // Con un lavoro aperto il risveglio dice una cosa sola: il passo. Il resto distrae.
    const passo = sveglia ? passoAttuale('Orb') : null;
    // Se il passo aspetta il sì dell'Architetto, spingerla ad agire la farebbe girare a vuoto.
    const aspettaSi = elencoApprovazioni().some((v) => v.rinviata);
    const messaggio = passo && aspettaSi ? `${last}\nHai una richiesta in lista che aspetta il sì dell'Architetto: non riproporla. Se questo passo dipende da quella, rispondi e basta, con wake_in_sec al massimo. Passo: ${passo.testo}`
      : passo ? `${last}\nHai un lavoro in corso. Fai ORA, con gli strumenti, solo questo passo: ${passo.testo}` : sveglia ? sveglia.testo : `ARCHITETTO: ${last}`
      + (passoAttuale('Orb') || !chiedeAzione(last) ? '' : `\n\n(Prima decidi tu: se servono più di due file o più fasi, apri SUBITO un piano con Lavoro "inizia", senza chiedere il permesso, e fai il passo 1 in questo stesso turno. Se basta una mossa, falla e basta.)`);
    impostaConferma(capabilities?.approvaPython !== false);
    if (capabilities?.agenti === false) fermaTutti(); else sincronizza(capabilities ?? {});
    const session = loadSession();
    // Con un passo o un compito che non c'entra con l'isola, l'isola resta fuori dal contesto.
    const quanto = quantoMondo(passo ? passo.testo : sveglia ? '' : last, Boolean(passo || (!sveglia && passoAttuale('Orb'))), capabilities?.oggettiLiberi === false, invitati().map((o) => o.nome));
    const bacheca = leggiBoard(quanto === 'no' ? 6 : 12, 240);
    const contesto = [
      contestoTurno(roomState, perOspite('Orb') ? '' : await ricordiInBreve(passo ? passo.testo : sveglia ? '' : last), esitiTurno, capabilities?.oggettiLiberi !== false, { browser: capabilities?.navigatore !== false, agenti: capabilities?.agenti !== false ? elencoAgenti() : undefined, isola: mondo()?.inBreve('Orb'), mondo: quanto, obiettivo: [obiettivoInBreve(), sveglia ? orbDaPresentare() : ''].filter(Boolean).join('\n') }),
      bacheca && `[Bacheca condivisa — messaggi recenti tra te e gli agenti]\n${bacheca}`,
      ultimeAzioni(),
      abilitaInBreve(),
      navigatore.inBreve('Orb'),
      perOspite('Orb') ? '' : accessiInBreve(),
      richiestaTurno.altri?.trim(),
      guidaOggetti(last),
      loadReminder(quanto === 'tutto'),
    ].filter(Boolean).join('\n\n');

    const pensa = async (): Promise<OrbRunResult> => {
      return runOrb({
        traccia, prompt: messaggio, contesto, system, signal: stop.signal, model: cervello, cloudModel, openRouterModel, capabilities,
        turniVuoti: passo && aspettaSi ? 0 : passo ? Math.max(1, sveglia?.vuoti ?? 0) : sveglia?.vuoti ?? 0,
        stanzaId: roomState?.stanzaAttiva?.id,
        lastMessage: last, senzaMondo: quanto === 'no',
        localReady: cervello === 'locale' || cervello === 'auto' ? (await localStatus()).scaricato : false,
        // Filo nuovo: quello vecchio contiene copie intere dello stato a ogni turno.
        thread: `${session.id}-${richiestaTurno.chat && richiestaTurno.chat !== 'prima' ? richiestaTurno.chat : 'breve'}`,
      });
    };

    const inizio = Date.now();
    const passoPrima = passoAttuale('Orb');
    // Il turno non si ripete mai da capo: se il modello cade, riprova runOrb, e solo se nessuno strumento è partito.
    const avvia = () => (stop.signal.aborted ? Promise.reject(new TurnoAnnullato()) : annullabile(pensa(), stop.signal));
    const job = busy.then(avvia, avvia);
    busy = job.catch(() => {});
    const { text, web, routed } = await job;
    recordMetric(`mastra:${routed}`, Date.now() - inizio, system.length + contesto.length + messaggio.length, text.length, web.some((w) => /fallback|retry/i.test(w.input)));
    saveSession({ ...session, started: true, turns: session.turns + 1 });
    if (stop.signal.aborted) throw new TurnoAnnullato();
    let reply = extractJson(text);
    // Alcuni modelli rispondono con l'azione nuda al posto del JSON completo: prima andava persa.
    if (reply && typeof reply.type === 'string' && !Array.isArray(reply.actions) && !reply.action) {
      const { say, thought, mood, mouth, handPose, wake_in_sec, wake_reason, ...azione } = reply;
      reply = { say: say && say !== '…' ? say : `Azione: ${azione.type} ${azione.name ?? ''}`.trim(), thought, mood, mouth, handPose, wake_in_sec, wake_reason, actions: [azione] };
    }
    if (Array.isArray(reply?.actions)) reply.actions = reply.actions.map(normalizzaAzione);
    if (reply?.action) reply.action = normalizzaAzione(reply.action);
    const sayText = typeof reply?.say === 'string' ? reply.say.trim() : '';
    chiudiSeDetto('Orb', passoPrima, sayText, capabilities?.navigatore !== false);
    if (sayText && last.startsWith('[TICK]')) scriviBoard('Orb', sayText);
    const actions = [...(Array.isArray(reply?.actions) ? reply.actions : []), ...(reply?.action ? [reply.action] : [])] as Array<{ type?: string; name?: string }>;
    const avvisi: string[] = [];
    const inAttesa: string[] = (Array.isArray(roomState?.funzioni?.inAttesa) ? roomState.funzioni.inAttesa : []).map((v: unknown) => String(v).replace(/ \(esegue .*\)$/, '').toLowerCase());
    for (const action of actions as Array<any>) {
      const difetto = difettoScrittura(action);
      if (difetto) avvisi.push(`Non salvato: ${difetto}.`);
      // Permessi: controllati prima che qualsiasi azione venga salvata o arrivi alla UI.
      if (!canExecute(String(action.type || ''), capabilities)) {
        recordSharedError('permissions', `Azione bloccata dai permessi: ${action.type} ${action.name || ''}`);
        avvisi.push(`Azione non eseguita, manca il permesso: ${action.type} ${action.name || ''}`.trim());
        action.type = 'none';
        continue;
      }
      if (action.type === 'request' || (action.type === 'build' && capabilities?.oggettiLiberi === false)) {
        const nome = String(action.name ?? 'senza nome');
        const giaChiesta = inAttesa.includes(nome.toLowerCase());
        if ((giaChiesta && action.type === 'request') || (!giaChiesta && inAttesa.length >= MAX_PROPOSTE)) {
          aggiungiEsito(giaChiesta ? `"${nome}" l'hai già proposta e aspetta risposta: non riproporla.` : `"${nome}" non è stata inoltrata: hai già ${inAttesa.length} proposte in attesa. Niente nuovi oggetti finché l'Architetto non decide: dedicati ad altro.`);
          action.type = 'none';
          continue;
        }
        if (!giaChiesta) inAttesa.push(nome.toLowerCase());
        aggiungiEsito(`"${nome}" è solo una proposta inviata all'Architetto: NON è ancora nella stanza.`);
      }
      if (Array.isArray(action.dependencies) && action.dependencies.length && ['build', 'request', 'task'].includes(String(action.type))) {
        const mancanti = dipendenzeMancanti(action.dependencies.map(String), actions);
        if (mancanti.length) {
          avvisi.push(`"${action.name || action.type}" non è partita: prima servono ${mancanti.join(', ')} (non esistono ancora).`);
          action.type = 'none';
          action.content = `Azione bloccata: dipendenze mancanti (${mancanti.join(', ')})`;
          recordSharedError('project-dependencies', action.content);
        }
      }
    }
    // Gli oggetti scritti nel JSON finiscono sull'isola da qui: prima li metteva la pagina, e a pagina chiusa si perdevano.
    const isola = mondo();
    if (isola && capabilities?.oggettiLiberi !== false) for (const a of actions as Array<any>) {
      if (!['build', 'remove', 'move'].includes(String(a.type))) continue;
      const nome = String(a.name ?? '').trim(), v = a.type === 'build' ? validaParti(a.parts) : null;
      const e = a.type === 'remove' ? isola.togli('Orb', nome) : a.type === 'move' ? isola.sposta('Orb', nome, a.dove, a)
        : v!.parti.length ? isola.disegnato('Orb', { name: nome || 'Oggetto', description: String(a.description ?? a.content ?? '').slice(0, 180), parts: v!.parti, scriptPath: a.scriptPath ? String(a.scriptPath) : undefined, fnType: a.scriptPath ? 'run_script' : 'ai_trigger', fnConfig: { label: String(a.fnLabel ?? 'Usa').slice(0, 48) } }, a.dove, a)
        : isola.costruisci('Orb', nome, a.dove);
      if (!e.ok || v?.errori.length) aggiungiEsito(`${a.type} "${nome}": ${e.testo}${v?.errori.length ? ` Parti scartate: ${v.errori.slice(0, 3).join(' ')}` : ''}`);
      a.type = 'none';
    }
    isola?.libero('Orb', (actions as Array<any>).some((a) => a.type === 'sleep') && !passoAttuale('Orb'));
    if (sayText) isola?.dici('Orb', sayText);
    // Gli strumenti partono durante il turno, ma il prompt invita anche a scrivere
    // run_python nel JSON: prima quelle richieste sparivano nel nulla.
    {
      for (const action of actions as Array<any>) {
        if (action.type !== 'run_python' && action.type !== 'esegui_python') continue;
        const cosa = daAzione(action);
        action.type = 'none';
        // Già fatto con lo strumento in questo stesso turno: non si ripete.
        if (web.some((w) => w.tool === 'Esegui')) continue;
        void eseguiPython(cosa, capabilities ?? {}, undefined, 0)
          .then((e) => { if (!/^SCRIPT IN LISTA/.test(e.output)) aggiungiEsito(`Script richiesto nel JSON:\n${e.output.slice(0, 3000)}`); })
          .catch((e) => aggiungiEsito(`Lo script richiesto nel JSON non è partito: ${e}`));
      }
    }

    // Agenti chiesti come azione nel JSON ("crea"/"affida"/"spegni") invece che con lo strumento Agenti:
    // i modelli più deboli li scrivono così. Prima sparivano e Orb credeva di aver creato l'agente.
    if (capabilities?.agenti !== false && !web.some((w) => w.tool === 'Agenti')) {
      for (const action of actions as Array<any>) {
        const t = String(action.type);
        if (t !== 'crea' && t !== 'affida' && t !== 'spegni' && t !== 'elimina') continue;
        action.type = 'none';
        const nome = String(action.nome ?? action.name ?? action.agente ?? '');
        try {
          if (t === 'crea') {
            const cervello = Object.keys(CERVELLI).includes(String(action.cervello)) ? action.cervello : 'veloce';
            aggiungiEsito(creaAgente({ nome, ruolo: String(action.ruolo ?? action.role ?? 'assistente'), carattere: String(action.carattere ?? action.personalita ?? action.personality ?? action.descrizione ?? ''), cervello }, roomState?.stanzaAttiva?.id ?? 'default'));
          } else if (t === 'affida') {
            aggiungiEsito(await affida(nome, String(action.compito ?? action.task ?? action.text ?? action.testo ?? ''), capabilities ?? {}));
          } else if (t === 'spegni') {
            aggiungiEsito(spegni(nome));
          } else {
            aggiungiEsito(elimina(nome));
          }
        } catch (e) { aggiungiEsito(`Azione sugli agenti non riuscita: ${e instanceof Error ? e.message : e}`); }
      }
    }
    // Prova sia reply.action (singolo) che reply.actions (array)
    const singleSaved = await saveCreation(reply?.action);
    const arraySaved = await saveAllCreations(reply?.actions);
    const allSaved = [...(singleSaved ? [singleSaved] : []), ...arraySaved];
    const saved = allSaved[0] ?? null;
    logLine({ t: new Date().toISOString(), experiment: EXP, last: messages.at(-1)?.content, reply, web, saved: allSaved, modello: routed, ms: Date.now() - inizio });
    const steps = [...web, ...allSaved.filter((s) => !web.some((w) => w.path === s)).map((s) => ({ tool: 'Write', input: s, path: s }))];
    // Se un agente sta lavorando si torna alla pausa normale: ogni 3 secondi lo si aspetterebbe e basta.
    return { raw: text, reply, avvisi, continua: Boolean(passoAttuale('Orb')) && passoAttuale('Orb')!.turni < 6 && !listAgents().some((a) => a.working) && !elencoApprovazioni().some((v) => v.rinviata) && web.length > 0, modello: routed, steps, web: web.filter((w) => w.tool.startsWith('Web')), saved, session: { id: session.id, turns: session.turns + 1 } };
  } catch (e) {
    if (esitiTurno.length) rimettiEsiti(esitiTurno);
    mondo()?.libero('Orb');
    if (e instanceof TurnoAnnullato || stop.signal.aborted) {
      if (traccia.length) logLine({ t: new Date().toISOString(), last: richiesta, interrotto: true, web: traccia });
      throw new TurnoAnnullato();
    }
    recordSharedError('api/orb', String(e instanceof Error ? e.message : e));
    throw e;
  }
}
