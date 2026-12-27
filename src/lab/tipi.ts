import type { ChatMessage } from '../types';
import type { BuildDraftPayload } from '../components/BuildStudioPanel';
import type { OrbResponse } from '../types';

/** I tipi condivisi fra gli hook del laboratorio e i pannelli. */
export type Step = { tool: string; input: string; path?: string };
export type LabEvent = { t: string; run: string; condition: string; kind: 'architetto' | 'tick' | 'orb' | 'errore'; text?: string; say?: string; thought?: string; mood?: string; action?: string; web?: string[]; steps?: Step[]; saved?: unknown; wake?: number; wakeReason?: string };
export type CapRequest = { id: string; name: string; reason: string; svg: string; status: 'attesa' | 'concessa' | 'rifiutata'; t: string; buildDraft?: BuildDraftPayload };
export type CustomObj = { id: string; name: string; svg: string; x: number; z: number };
export type Caps = { files: boolean; web: boolean; python: boolean; build: boolean; approvaPython?: boolean; oggettiLiberi?: boolean; navigatore?: boolean; agenti?: boolean };
export type CoachTask = { id: string; text: string; priority: 'alta' | 'media' | 'bassa'; category: string; done: boolean; t: string };
export type BrowserVivo = { attivo: boolean; chi?: string; url?: string; titolo?: string; img?: string; captcha?: boolean; manuale?: boolean; azioni: Array<{ t: string; azione: string; dettaglio?: string; punto?: { x: number; y: number } }> };
export type Modello = 'auto' | 'haiku' | 'sonnet' | 'opus' | 'locale' | 'cloud' | 'openrouter';
export type Accesso = { id: string; servizio: string; indirizzo: string; tipo: 'account' | 'chiave'; motivo: string; stato: 'chiesto' | 'concesso' | 'rifiutato'; t: string };
export type Ricordo = { id: number; argomento: string; contenuto: string; fonte: string; creato: string };

/** Un'azione scritta da Orb: arriva da un modello, quindi ogni campo va controllato prima di usarlo. */
export type AzioneOrb = { type?: string; name?: string; content?: string; [altro: string]: any };
export type Consegna = { id: number; t: string; utente: string | null; chat?: string; risposta?: OrbResponse; errore?: string; annullata?: boolean; novitaLette: string[]; pausa: number; ripete?: boolean; amico?: boolean };
export type StatoVita = {
  /** Il progetto aperto sul server. */ progetto?: string;
  capo: 'io' | 'altra' | null; versione: number; autonoma: boolean; lavoro: boolean; prossimo: number | null; motivo: string; pausaMassima: number; maxRisvegli: number; inCoda: number;
  occupata: { da: number; utente: string | null; chat?: string; passi: Array<{ tool: string; cosa: string }> } | null; consegne: Consegna[]; istantanea?: any;
};
/** Una conversazione: la sua storia, con chi si parla, e se è arrivato qualcosa mentre era chiusa. */
export type Chat = { id: string; titolo: string; conChi: string; messaggi: ChatMessage[]; t: string; nuovi: number };
/** La pagina aperta, e la sezione se è Impostazioni. */
export type Vista = 'progetti' | 'obiettivo' | 'workflow' | 'registra' | 'abilita' | 'chat' | 'stanza' | 'file' | 'agenti' | 'memoria' | 'accessi' | 'compiti' | 'diario' | 'richieste' | 'impostazioni';
export type SezioneImpostazioni = 'aspetto' | 'cervello' | 'autonomia' | 'permessi' | 'carattere' | 'esperimento' | 'codice' | 'sistema';
