import fs from 'fs';
import { percorso } from './server/config.ts';
import { REGOLE_AGENTI } from './server/agenti.ts';
import { ricordiInBreve } from './server/sharedMemory.ts';
import { leggiBoard } from './server/board.ts';

/**
 * Agent Swarm: sistema multi-agente per Orb Lab.
 * Ogni agente ha un cervello (locale/cloud:modello), personalità e memoria propria.
 * Gli agenti possono comunicare tra loro via messaggi nella stanza.
 */

// I test puntano ORB_SWARM_FILE a un file usa e getta, così non toccano gli agenti veri di Orb.
// Letto a ogni accesso: in ESM gli import girano prima che un test imposti l'env.
const swarmFile = () => percorso('swarm', 'ORB_SWARM_FILE');

export interface AgentDef {
  id: string;
  name: string;
  role: string;
  brain: string;           // 'locale' | 'cloud' | 'cloud:gemini-3.8-flash' | 'cloud:qwen3.8-27b' etc
  personality: string;     // prompt di personalità
  roomId: string;          // stanza in cui si trova
  color: string;           // colore hex per la UI
  active: boolean;
  createdAt: string;
  working?: boolean;        // sta portando avanti una missione adesso
  mission?: string;         // la missione affidata da Orb
  ospite?: string;          // la missione l'ha chiesta un ospite della diretta: strumenti ridotti
  stato?: string;           // etichetta leggibile: al lavoro, missione compiuta, bloccato…
}

export interface SwarmMessage {
  id: string;
  from: string;            // agent id o 'architetto'
  to: string;              // agent id o 'tutti' (broadcast)
  content: string;
  roomId: string;
  timestamp: string;
  replyTo?: string;        // id del messaggio a cui risponde
}

interface SwarmState {
  agents: AgentDef[];
  messages: SwarmMessage[];
  conversations: Record<string, Array<{ role: 'system' | 'user' | 'assistant'; content: string }>>;
}

function loadState(): SwarmState {
  try {
    return JSON.parse(fs.readFileSync(swarmFile(), 'utf8'));
  } catch {
    return { agents: [], messages: [], conversations: {} };
  }
}

function saveState(state: SwarmState) {
  try { fs.writeFileSync(swarmFile(), JSON.stringify(state, null, 2)); } catch { /* ok */ }
}

// ── Gestione agenti ──

export function listAgents(roomId?: string): AgentDef[] {
  const s = loadState();
  return roomId ? s.agents.filter(a => a.roomId === roomId) : s.agents;
}

export function spawnAgent(opts: {
  name: string; role: string; brain: string;
  personality: string; roomId: string; color?: string;
}): AgentDef {
  const s = loadState();
  const agent: AgentDef = {
    id: `agent-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: opts.name,
    role: opts.role,
    brain: opts.brain,
    personality: opts.personality,
    roomId: opts.roomId,
    color: opts.color || AGENT_COLORS[s.agents.length % AGENT_COLORS.length],
    active: true,
    createdAt: new Date().toISOString(),
  };
  s.agents.push(agent);
  s.conversations[agent.id] = [];
  saveState(s);
  return agent;
}

const AGENT_COLORS = ['#f97316', '#3b82f6', '#10b981', '#a855f7', '#ef4444', '#eab308', '#ec4899', '#06b6d4'];

export function removeAgent(agentId: string): boolean {
  const s = loadState();
  const idx = s.agents.findIndex(a => a.id === agentId);
  if (idx === -1) return false;
  s.agents.splice(idx, 1);
  for (const k of Object.keys(s.conversations)) if (k === agentId || k.startsWith(`${agentId}@`)) delete s.conversations[k];
  s.messages = s.messages.filter(m => m.from !== agentId && m.to !== agentId);
  saveState(s);
  return true;
}

export function moveAgent(agentId: string, roomId: string): boolean {
  const s = loadState();
  const a = s.agents.find(x => x.id === agentId);
  if (!a) return false;
  a.roomId = roomId;
  saveState(s);
  return true;
}

export function updateAgent(agentId: string, updates: Partial<Pick<AgentDef, 'name' | 'role' | 'brain' | 'personality' | 'active' | 'color' | 'working' | 'mission' | 'ospite' | 'stato'>>): AgentDef | null {
  const s = loadState();
  const a = s.agents.find(x => x.id === agentId);
  if (!a) return null;
  Object.assign(a, updates);
  saveState(s);
  return a;
}

/** Gli agenti nati quando la pagina non diceva la stanza erano finiti in "default", dove nessuno li vedeva. */
export function adottaOrfani(roomId: string) {
  if (!roomId || roomId === 'default') return;
  const s = loadState();
  const orfani = [...s.agents, ...s.messages].filter((x) => x.roomId === 'default');
  if (!orfani.length) return;
  for (const x of orfani) x.roomId = roomId;
  saveState(s);
}

// ── Comunicazione ──

export function getMessages(roomId: string, limit = 50): SwarmMessage[] {
  const s = loadState();
  return s.messages.filter(m => !roomId || m.roomId === roomId).slice(-limit);
}

/** Lascia un messaggio nella stanza senza far rispondere nessuno. */
export const annota = (from: string, to: string, content: string, roomId: string) => postMessage(from, to, content, roomId);

function postMessage(from: string, to: string, content: string, roomId: string, replyTo?: string): SwarmMessage {
  const s = loadState();
  const msg: SwarmMessage = {
    id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    from, to, content, roomId,
    timestamp: new Date().toISOString(),
    replyTo,
  };
  s.messages.push(msg);
  // Tieni solo ultimi 200 messaggi per stanza
  const byRoom: Record<string, SwarmMessage[]> = {};
  for (const m of s.messages) {
    (byRoom[m.roomId] ??= []).push(m);
  }
  s.messages = Object.values(byRoom).flatMap(arr => arr.slice(-200));
  saveState(s);
  return msg;
}

// ── Esecuzione agente ──

/** Fa pensare un agente e rispondere nella stanza */
export async function runAgent(
  agentId: string,
  stimulus?: string,
  stimulusFrom?: string,
  /** La chat da cui gli si parla: in ognuna ricorda solo ciò che si è detto lì. */
  chat?: string,
  /** Risponde solo all'Architetto: gli altri agenti non lo leggono. */
  privato = false,
): Promise<{ reply: string; message: SwarmMessage }> {
  const s = loadState(), filo = chat && chat !== 'prima' ? `${agentId}@${chat}` : agentId;
  const agent = s.agents.find(a => a.id === agentId);
  if (!agent || !agent.active) throw new Error(`Agente ${agentId} non trovato o disattivato`);

  // Costruisci contesto: messaggi recenti nella stanza + chi c'è
  const roomAgents = s.agents.filter(a => a.roomId === agent.roomId && a.active);
  const recentMsgs = s.messages.filter(m => m.roomId === agent.roomId && m.to !== 'architetto').slice(-20);

  const othersDesc = roomAgents
    .filter(a => a.id !== agentId)
    .map(a => `- ${a.name} (${a.role}, cervello: ${a.brain})`)
    .join('\n');

  const chatLog = recentMsgs
    .map(m => {
      const sender = m.from === 'architetto' ? 'Architetto' : s.agents.find(a => a.id === m.from)?.name ?? m.from;
      return `[${sender}]: ${m.content}`;
    })
    .join('\n');

  // Gli agenti li creano solo Orb e l'Architetto: vedi server/agenti.ts.
  const system = `Sei ${agent.name}. ${agent.personality}
Ruolo: ${agent.role}
Cervello: ${agent.brain}

Sei in una stanza con altri agenti AI. Comunica naturalmente.
${othersDesc ? `\nAltri agenti nella stanza:\n${othersDesc}` : '\nSei solo nella stanza.'}

Rispondi in modo conciso (1-3 frasi). Puoi rivolgere messaggi specifici ad altri agenti nominandoli.

RICORDI CONDIVISI con Orb
${ricordiInBreve() || '(nessuno ancora)'}

${REGOLE_AGENTI}

Resta sempre nel personaggio di ${agent.name} (${agent.role}): ${agent.personality} Rispondi come ${agent.name}, con il suo carattere e il suo tono — ma dentro le REGOLE qui sopra. Non uscire dal personaggio e non iniziare con "Ciao".`;

  const bacheca = leggiBoard(16);
  const basePrompt = stimulus
    ? `${stimulusFrom ? `[Messaggio da ${stimulusFrom}]: ` : ''}${stimulus}`
    : `Conversazione recente nella stanza:\n${chatLog}\n\nRispondi o aggiungi alla conversazione.`;
  const prompt = bacheca ? `[Bacheca condivisa — messaggi recenti tra te, Orb e l'Architetto. Rispondi a loro.]\n${bacheca}\n\n${basePrompt}` : basePrompt;

  // Importato qui: Mastra è pesante e chi legge solo l'elenco degli agenti non ne ha bisogno.
  const { parla } = await import('./server/mastra/parla.ts');
  const reply = await parla({ system, brain: agent.brain, storia: (s.conversations[filo] ?? []).slice(-10), prompt });
  // Si rilegge il file: mentre il modello pensava, qualcun altro può averlo cambiato.
  const ora = loadState();
  ora.conversations[filo] = [...(ora.conversations[filo] ?? []), { role: 'user' as const, content: prompt }, { role: 'assistant' as const, content: reply }].slice(-20);
  saveState(ora);

  // Pubblica il messaggio nella stanza (la bacheca la scrive solo la vita autonoma, non la chat)
  const msg = postMessage(agentId, privato ? 'architetto' : 'tutti', reply, agent.roomId);

  return { reply, message: msg };
}

/** Fa conversare gli agenti di una stanza tra loro (un round) */
export async function runSwarmRound(roomId: string): Promise<SwarmMessage[]> {
  const agents = listAgents(roomId).filter(a => a.active);
  if (agents.length < 2) return [];

  const results: SwarmMessage[] = [];
  for (const agent of agents) {
    try {
      const { message } = await runAgent(agent.id);
      results.push(message);
      // Breve pausa per non sovraccaricare le API
      await new Promise(r => setTimeout(r, 500));
    } catch (e: any) {
      results.push(postMessage(agent.id, 'tutti', `[errore: ${e.message}]`, roomId));
    }
  }
  return results;
}

/** Invia un messaggio dall'Architetto nella stanza e fa rispondere tutti gli agenti */
export async function architectSays(roomId: string, text: string): Promise<SwarmMessage[]> {
  postMessage('architetto', 'tutti', text, roomId);
  const agents = listAgents(roomId).filter(a => a.active);
  const results: SwarmMessage[] = [];
  for (const agent of agents) {
    try {
      const { message } = await runAgent(agent.id, text, 'Architetto');
      results.push(message);
      await new Promise(r => setTimeout(r, 300));
    } catch (e: any) {
      results.push(postMessage(agent.id, 'tutti', `[errore: ${e.message}]`, roomId));
    }
  }
  return results;
}

/** Modelli suggeriti per gli agenti (veloci e gratis) */
export const SUGGESTED_BRAINS = [
  { id: 'locale', label: 'Locale (Ollama)', hint: 'Sul tuo PC, privato e lento', free: true },
  { id: 'cloud', label: 'Cloud Auto', hint: 'FreeLLMAPI sceglie il migliore', free: true },
  { id: 'cloud:gemini-3.8-flash', label: 'Gemini 3.8 Flash', hint: 'Google, velocissimo', free: true },
  { id: 'cloud:gemini-flash', label: 'Gemini Flash', hint: 'Google, bilanciato', free: true },
  { id: 'cloud:qwen3.8-27b', label: 'Qwen 3.8 27B', hint: 'Alibaba, ragionamento', free: true },
  { id: 'cloud:llama-3.3-70b', label: 'Llama 3.3 70B', hint: 'Meta via Groq, veloce', free: true },
  { id: 'cloud:llama-3.1-8b-instant', label: 'Llama 3.1 8B', hint: 'Groq, velocissimo', free: true },
  { id: 'cloud:mixtral-8x7b-32768', label: 'Mixtral 8x7B', hint: 'Groq, MoE potente', free: true },
  { id: 'cloud:gemma2-9b-it', label: 'Gemma 2 9B', hint: 'Groq, Google open', free: true },
  { id: 'cloud:gemma-4-31b-it', label: 'Gemma 4 31B', hint: 'Google open, istruzioni', free: true },
  { id: 'cloud:gpt-oss-120b', label: 'GPT-OSS 120B', hint: 'Modello grande open', free: true },
  { id: 'cloud:fusion', label: 'Fusion (multi-model)', hint: 'Combina più modelli, lento', free: true },
];
