import { mkdirSync } from 'node:fs';
import pathMod from 'path';
import { Agent } from '@mastra/core/agent';
import { StreamErrorRetryProcessor, ToolCallFilter } from '@mastra/core/processors';
import { Memory } from '@mastra/memory';
import { LibSQLStore } from '@mastra/libsql';
import { makeOrbTools, type ToolEvent } from './tools.ts';
import type { Fatte } from './ripetizioni.ts';
import type { ResolvedModel } from './models.ts';
import type { CapabilitySet } from '../permissions.ts';

/**
 * L'agente Orb.
 *
 * Qui vive SOLO la cronologia letterale dei turni, che sostituisce
 * .orb-cloud-memoria.json e .orb-locale-memoria.json: un archivio unico,
 * condiviso da tutti i provider. Prima ogni cervello teneva la sua cronologia
 * in un file diverso, quindi cambiare modello faceva perdere il filo.
 *
 * NON c'è ricerca semantica qui, ed è una scelta. Per un po' ne ha avuta una
 * propria, con indice vettoriale e embedder suoi: il risultato erano due
 * memorie che non si parlavano, entrambe con gli stessi embedding calcolati
 * due volte. L'indice semantico è uno solo e sta in server/sharedMemory.ts
 * (`orb-memory.db`), che è la fonte autorevole dichiarata dal progetto — con
 * provenienza, conflitti e stato di verifica, cose che un archivio di
 * conversazioni non ha.
 *
 * Orb lo interroga con lo strumento CercaMemoria. Il richiamo diventa così
 * un'azione visibile nel diario invece di un'iniezione silenziosa nel prompt:
 * si vede cosa ha cercato e cosa ha trovato.
 */
const MEMORY_DB = pathMod.join(pathMod.resolve(process.env.ORB_MEMORIA_DIR || 'libreria'), 'mastra-memoria.db'); mkdirSync(pathMod.dirname(MEMORY_DB), { recursive: true });

/** Una sola istanza: il file SQLite va aperto una volta per processo. */
let memory: Memory | null = null;

function getMemory(): Memory {
  if (!memory) {
    memory = new Memory({
      storage: new LibSQLStore({ id: 'orb-memoria', url: `file:${MEMORY_DB}` }),
      // Nessun indice vettoriale: quello è in orb-memory.db, vedi sopra.
      vector: false,
      options: {
        // Era MAX_HISTORY = 4 in cloudBrain, per non sforare i 100k token.
        // Mastra tronca da sé, quindi possiamo tenerne di più.
        // Vale solo per i messaggi brevi: lo stato della stanza NON va salvato qui (vedi runOrb).
        lastMessages: 8,
        semanticRecall: false,
      },
    });
  }
  return memory;
}

/**
 * Costruisce l'agente per un singolo turno.
 * Si ricrea a ogni richiesta perché instructions, modello e permessi
 * cambiano turno per turno: l'oggetto Agent è leggero, la memoria no
 * (quella è condivisa).
 */
export function createOrbAgent(opts: {
  system: string;
  resolved: ResolvedModel;
  capabilities?: CapabilitySet;
  /** Raccoglie i tool eseguiti: vedi ToolEvent in tools.ts. */
  sink?: ToolEvent[];
  /** Chi sta usando gli strumenti, se non è Orb; dove si trova; l'unica cartella in cui può scrivere. */
  chi?: string;
  stanzaId?: string;
  scriviSolo?: string;
  /** Chiamata appena parte uno strumento che ha effetti. */
  suAzione?: () => void;
  /** Il turno non riguarda l'isola: il suo strumento non occupa contesto. */
  senzaMondo?: boolean;
  /** Strumenti già usati nel turno, se è cominciato con un altro modello. */
  fatte?: Fatte;
  /** Le parole dell'Architetto, da conservare nel piano. */
  richiesta?: string;
  /** Solo parole: per due chiacchiere gli strumenti pesano e basta, e il modello più rapido con quelli rifiuta la richiesta. */
  soloParole?: boolean;
  /** Lo stop dell'Architetto: ferma anche gli strumenti. */
  signal?: AbortSignal;
  /** C'è un altro modello pronto: a un rifiuto si passa a quello, senza ritentare tre volte lo stesso. */
  senzaRiprove?: boolean;
  /** Sub-agenti a cui delegare (usato dal percorso planner/executor). */
  agents?: Record<string, Agent>;
}): Agent {
  return new Agent({
    id: 'orb',
    name: 'Orb',
    instructions: opts.system,
    model: opts.resolved.model,
    tools: opts.soloParole ? {} : makeOrbTools(opts.capabilities ?? {}, opts.sink ?? [], opts.signal, { chi: opts.chi, stanzaId: opts.stanzaId, scriviSolo: opts.scriviSolo, suAzione: opts.suAzione, fatte: opts.fatte, richiesta: opts.richiesta, senzaMondo: opts.senzaMondo }),
    ...(opts.agents ? { agents: opts.agents } : {}),
    memory: getMemory(),
    /**
     * Dalla cronologia si tolgono le vecchie chiamate agli strumenti.
     * Tagliando agli ultimi N messaggi restavano chiamate orfane, che Gemini
     * rifiuta con un 400: FreeLLM ripiegava allora ogni volta sul modello più
     * debole. In più erano la parte più pesante della storia.
     */
    inputProcessors: [new ToolCallFilter()],
    ...(opts.senzaRiprove ? { errorProcessors: [new StreamErrorRetryProcessor({ maxRetries: 0 })] } : {}),
  });
}
