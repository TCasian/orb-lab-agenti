export type ChatRole = 'user' | 'assistant';

export type ChatMessage = {
  role: ChatRole;
  content: string;
  shown?: string;
  thought?: string;
  agentName?: string;
  agentColor?: string;
  /** A chi era diretto, se non a Orb. */
  a?: string;
  /** Nella chat Gruppo: che cos'è, e a quale compagno è detto. */
  tipo?: 'passo' | 'fatto' | 'rimandato' | 'piano' | 'chiede';
  verso?: string;
  /** Ciò che consegna questo messaggio. */
  file?: string[];
  /** L'ha scritto un amico durante la diretta: gli agenti non l'hanno letto, finché non glielo passi. */
  amico?: boolean;
  passato?: boolean;
  modello?: string;
  /** Gli strumenti usati per arrivare a questa risposta. */
  passi?: Array<{ tool: string; cosa: string; path?: string }>;
};

export type ApiError = { error?: string };

export type OrbRequest = {
  messages?: Array<Pick<ChatMessage, 'role' | 'content'>>;
  roomState: unknown;
  experiment: string;
  capabilities: unknown;
  model: string;
  cloudModel?: string;
  openRouterModel?: string;
};

export type OrbResponse = {
  reply?: { say?: string; thought?: string; mood?: string; mouth?: string; handPose?: string; actions?: unknown[]; action?: unknown; wake_in_sec?: number; wake_reason?: string };
  raw?: string;
  /** Azioni che il server non ha eseguito, e perché. */
  continua?: boolean; avvisi?: string[];
  /** Il modello che ha risposto davvero. */
  modello?: string;
  steps?: unknown[];
  session?: Record<string, unknown>;
  saved?: unknown;
};

export type SwarmAgent = {
  id: string;
  name: string;
  role: string;
  brain: string;
  personality: string;
  roomId: string;
  color: string;
  active: boolean;
  createdAt: string;
  working?: boolean;
  mission?: string;
  stato?: string;
};

export type SwarmMessage = {
  id: string;
  from: string;
  to: string;
  content: string;
  roomId: string;
  timestamp: string;
};

export type DiaryStep = { tool: string; input: string; path?: string };
export type DiaryItem = { t: string; kind: string; mood?: string; say?: string; thought?: string; action?: string; wake?: number; wakeReason?: string; web?: string[]; steps?: DiaryStep[] };
