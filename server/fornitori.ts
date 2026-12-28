/**
 * I servizi che danno modelli gratis, e che cosa si può chiedere a ognuno.
 * Solo servizi con un accesso gratuito dichiarato da loro, e una chiave sola per ciascuno: la tua.
 * OVH non c'è apposta: senza account accetta mille caratteri, e un turno di Orb ne usa più di ottomila.
 * Limiti presi dal catalogo di FreeLLMAPI, dicembre 2026. Cambiano spesso: quando un servizio dice "basta", conta ciò che dice lui.
 */
export type Modello = {
  /** Il nome con cui Orb lo chiama: lo stesso modello può stare da più servizi. */ nome: string;
  /** Come lo chiama il servizio. */ id: string;
  /** Da 1 a 100: quanto è bravo a lavorare con gli strumenti. */ forza: number;
  /** Richieste al minuto e al giorno, token al minuto. */ rpm?: number; rpg?: number; tpm?: number;
  contesto?: number; vede?: boolean; /** Non sa usare gli strumenti. */ soloParole?: boolean;
};
export type Fornitore = {
  id: string; nome: string; url: string;
  /** 'no': risponde anche senza account. */ chiave: 'serve' | 'no';
  /** La variabile d'ambiente da cui la chiave si legge, se c'è. */ env?: string;
  /** Dove si prende la chiave. */ dove?: string;
  nota: string; /** Acceso solo se lo accendi tu. */ spento?: boolean;
  /** Limiti di tutto l'account, sommando i modelli. */ rpm?: number; rpg?: number;
  /** Dove si prova una chiave. Se manca, si prova con una richiesta da una parola. */ prova?: string;
  modelli: Modello[];
};

const SUPER = 'nvidia/nemotron-3.5-super-vl-120b-a12b', ULTRA = 'nvidia/nemotron-3-ultra-550b-a55b', LIGHTNING = 'nvidia/nemotron-3.5-lightning-30b-a3b', G = { rpm: 10, rpg: 20, tpm: 250_000, contesto: 1_000_000, vede: true };
export const FORNITORI: Fornitore[] = [
  { id: 'nvidia', nome: 'NVIDIA', url: 'https://integrate.api.nvidia.com/v1', chiave: 'serve', env: 'NVIDIA_API_KEY', dove: 'https://build.nvidia.com/settings/api-keys', rpm: 40, nota: 'Il più adatto a lavorare a lungo. Per loro è un accesso di prova, non per prodotti.',
    modelli: [{ nome: SUPER, id: SUPER, forza: 92, contesto: 1_000_000 }, { nome: ULTRA, id: ULTRA, forza: 84, contesto: 1_000_000 }, { nome: 'glm-5.3-flash', id: 'z-ai/glm-5.3-flash', forza: 80, contesto: 1_000_000 }, { nome: LIGHTNING, id: LIGHTNING, forza: 60, contesto: 1_000_000 }] },
  { id: 'groq', nome: 'Groq', url: 'https://api.groq.com/openai/v1', chiave: 'serve', env: 'GROQ_API_KEY', dove: 'https://console.groq.com/keys', prova: '/models', nota: 'Il più veloce: ideale per chiacchierare. Richieste corte.',
    modelli: [{ nome: 'qwen3.8-27b', id: 'qwen/qwen3.8-27b', forza: 76, rpm: 30, rpg: 250, tpm: 7000, contesto: 262_144, vede: true }, { nome: 'gpt-oss-120b', id: 'openai/gpt-oss-120b', forza: 66, rpm: 30, rpg: 1000, tpm: 8000, contesto: 131_072 }] },
  { id: 'google', nome: 'Google Gemini', url: 'https://generativelanguage.googleapis.com/v1beta/openai', chiave: 'serve', env: 'GEMINI_API_KEY', dove: 'https://aistudio.google.com/apikey', prova: '/models', nota: 'Scrive bene e vede le immagini. Venti richieste al giorno per modello.',
    modelli: [{ nome: 'gemini-3.7-flash', id: 'gemini-3.7-flash', forza: 90, ...G }, { nome: 'gemini-3.6-flash', id: 'gemini-3.6-flash', forza: 86, ...G }, { nome: 'gemini-3-flash-preview', id: 'gemini-3-flash-preview', forza: 78, ...G }, { nome: 'gemini-3.5-flash-lite', id: 'gemini-3.5-flash-lite', forza: 64, ...G, rpm: 15 }, { nome: 'gemini-3.1-flash-lite', id: 'gemini-3.1-flash-lite', forza: 58, ...G, rpm: 15 }] },
  { id: 'openrouter', nome: 'OpenRouter', url: 'https://openrouter.ai/api/v1', chiave: 'serve', env: 'OPENROUTER_API_KEY', dove: 'https://openrouter.ai/settings/keys', prova: '/key', rpm: 20, rpg: 50, nota: 'Solo i suoi modelli gratuiti: cinquanta richieste al giorno in tutto.',
    modelli: [{ nome: ULTRA, id: 'nvidia/nemotron-3-ultra-550b-a55b:free', forza: 82, contesto: 1_000_000 }, { nome: LIGHTNING, id: 'nvidia/nemotron-3.5-lightning:free', forza: 58, contesto: 1_000_000 }] },
  { id: 'mistral', nome: 'Mistral', url: 'https://api.mistral.ai/v1', chiave: 'serve', env: 'MISTRAL_API_KEY', dove: 'https://console.mistral.ai/api-keys', prova: '/models', nota: 'Europeo. Due richieste al minuto per modello.',
    modelli: [{ nome: 'mistral-large-4', id: 'mistral-large-4', forza: 78, rpm: 2, contesto: 1_000_000, vede: true }, { nome: 'ministral-14b', id: 'ministral-14b-2512', forza: 50, rpm: 2, tpm: 500_000, contesto: 262_144, vede: true }] },
  { id: 'kilo', nome: 'Kilo', url: 'https://api.kilo.ai/api/gateway/v1', chiave: 'no', spento: true, nota: 'Senza account, duecento richieste all\'ora. In cambio conserva ciò che scrivi per addestrare modelli: niente cose private.',
    modelli: [{ nome: SUPER, id: 'nvidia/nemotron-3.5-super-vl:free', forza: 88, contesto: 1_000_000, soloParole: true }, { nome: ULTRA, id: 'nvidia/nemotron-3-ultra-550b-a55b:free', forza: 82, contesto: 1_000_000 }, { nome: LIGHTNING, id: 'nvidia/nemotron-3.5-lightning:free', forza: 58, contesto: 1_000_000 }] },
];
