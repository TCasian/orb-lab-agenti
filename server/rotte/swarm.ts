import { DAVANTI_A_TUTTI, IN_PRIVATO } from '../../src/mondo/regole.ts';
import { vita } from '../vita.ts';
import { ErroreHttp, get, post, type Rotta } from '../router.ts';
import { adottaOrfani, architectSays, getMessages, listAgents, moveAgent, removeAgent, runAgent, runSwarmRound, spawnAgent, SUGGESTED_BRAINS, updateAgent } from '../../agentSwarm.ts';
import { mondo } from '../mondo.ts';
import { chiedeAzione } from '../risveglio.ts';
import { affida, fermaLavoro, fermaTutti } from '../agenti.ts';

/** Cosa può chiedere il pannello Agenti: un'azione per voce. */
const AZIONI: Record<string, (b: any) => unknown | Promise<unknown>> = {
  spawn: ({ name, role, brain, personality, roomId, color }) => ({ agent: spawnAgent({ name, role, brain, personality, roomId, color }) }),
  remove: ({ agentId }) => { fermaLavoro(String(agentId)); return { ok: removeAgent(agentId) }; },
  move: ({ agentId, roomId }) => ({ ok: moveAgent(agentId, roomId) }),
  ferma: () => { fermaTutti(); return { ok: true }; },
  update: ({ agentId, updates }) => {
    if (updates?.active === false) fermaLavoro(String(agentId));
    return { agent: updateAgent(agentId, updates || {}) };
  },
  // L'Architetto dà o rilancia una missione: parte il ciclo autonomo dell'agente.
  affida: async ({ chat, agentId, text, updates, capabilities }) => {
    const a = listAgents().find((x) => x.id === agentId);
    if (a && chat) mondo()?.chatDi.set(a.name, String(chat).slice(0, 80)); return a ? { risultato: await affida(a.name, String(text ?? updates?.mission ?? ''), capabilities ?? {}, 'Architetto') } : { error: 'agente non trovato' };
  },
  // Ferma la missione ma lascia l'agente acceso, pronto a riceverne un'altra.
  ferma_agente: ({ agentId }) => { fermaLavoro(String(agentId)); return { ok: true }; },
  run: ({ agentId, text }) => runAgent(agentId, text),
  /** Dalla chat: risponde a voce e, se gli si chiede di fare qualcosa, comincia a farlo davvero. */
  chat: async ({ agentId, text, capabilities, chat, privato }) => {
    const a = listAgents().find((x) => x.id === agentId), testo = String(text ?? '').trim();
    if (!a || !testo) throw new ErroreHttp(400, 'agente o messaggio mancante');
    const lavoro = chiedeAzione(testo) && capabilities?.agenti !== false ? await affida(a.name, testo, capabilities ?? {}, 'Architetto') : '', parte = /ha ricevuto la missione/.test(lavoro);
    const { message } = await runAgent(agentId, `${testo}${vita()?.altriIn(String(chat ?? ''), a.name, testo) ?? ''}${privato === true ? `\n${IN_PRIVATO}` : privato === false ? `\n${DAVANTI_A_TUTTI}` : ''}${parte ? '\n(Hai appena cominciato a farlo: di\' in una frase da dove parti.)' : lavoro ? `\n(Non puoi cominciare adesso: ${lavoro} Dillo a parole tue.)` : ''}`, 'Architetto', /^[\p{L}\p{N}:_ -]{1,80}$/u.test(String(chat ?? '')) ? String(chat) : undefined, privato === true);
    mondo()?.dici(a.name, message.content);
    return { message, lavora: parte };
  },
  round: async ({ roomId }) => ({ messages: await runSwarmRound(roomId) }),
  say: async ({ roomId, text }) => ({ messages: await architectSays(roomId, text) }),
};

export const rotteSwarm: Rotta[] = [
  get('/api/swarm', ({ query }) => { const stanza = query.get('room') ?? ''; adottaOrfani(stanza); return { agents: listAgents(stanza || undefined) }; }),
  get('/api/swarm/messages', ({ query }) => ({ messages: getMessages(query.get('room') || '', 100) })),
  get('/api/swarm/brains', () => ({ brains: SUGGESTED_BRAINS })),
  post('/api/swarm', async ({ corpo }) => {
    const b = await corpo();
    if (!Object.hasOwn(AZIONI, String(b?.action))) throw new ErroreHttp(400, `Azione sconosciuta: ${b?.action}`);
    return AZIONI[b.action](b);
  }),
];
